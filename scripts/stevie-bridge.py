"""Optional localhost bridge. Pairing codes and bearer sessions are memory-only."""
import argparse
import collections
import datetime
import hmac
import json
import os
import re
import secrets
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from preview import Preview, PreviewServer

PAIR_TTL = 600
SESSION_TTL = 1800
IMAGE_LIMIT = 12 * 1024 * 1024
JSON_LIMIT = 4096
MUSEUM_IMAGE = re.compile(
    r'https://openaccess-cdn\.clevelandart\.org/([A-Za-z0-9.-]{1,50})/\1_(?:web|print)\.jpg\Z'
)
ENTITY = re.compile(r'(light|climate|camera)\.[a-z0-9_]{1,80}\Z')


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def retrieve(url, maximum, expected, headers=None):
    opener = urllib.request.build_opener(NoRedirect())
    request_headers = {'User-Agent': 'StevieTVOS/0.7.0 (household viewer)'}
    request_headers.update(headers or {})
    request = urllib.request.Request(url, headers=request_headers)
    with opener.open(request, timeout=6) as response:
        if response.headers.get_content_type() != expected:
            raise ValueError('unexpected upstream content type')
        content = response.read(maximum + 1)
        if len(content) > maximum:
            raise ValueError('response too large')
        return content


class Sessions:
    def __init__(self, clock=time.time):
        self.clock = clock
        self.lock = threading.Lock()
        self.codes = {role: f'{secrets.randbelow(100000000):08d}' for role in ('screen', 'companion')}
        self.code_expiry = clock() + PAIR_TTL
        self.tokens = {}
        self.prefs = {}
        self.limits = collections.defaultdict(collections.deque)

    def permitted(self, key, count, seconds):
        with self.lock:
            timestamps = self.limits[key]
            now = self.clock()
            while timestamps and timestamps[0] <= now - seconds:
                timestamps.popleft()
            if len(timestamps) >= count:
                return False
            timestamps.append(now)
            return True

    def pair(self, role, code):
        if role not in ('screen', 'companion') or not isinstance(code, str) or not re.fullmatch(r'[0-9]{8}', code):
            return None
        with self.lock:
            expected = self.codes.get(role)
            if not expected or self.clock() >= self.code_expiry or not hmac.compare_digest(code, expected):
                return None
            self.codes.pop(role)
            token = secrets.token_urlsafe(32)
            expires = self.clock() + SESSION_TTL
            self.tokens[token] = (role, expires)
            return {'token': token, 'expires': int(expires * 1000)}

    def role(self, token):
        with self.lock:
            role, expires = self.tokens.get(token, (None, 0))
            if expires <= self.clock():
                self.tokens.pop(token, None)
                return None
            return role

    def disconnect(self, token):
        with self.lock:
            role, _ = self.tokens.pop(token, (None, 0))
            if role == 'companion':
                self.prefs = {}

    def preferences(self, value=None):
        with self.lock:
            if value is not None:
                self.prefs = value.copy()
            return self.prefs.copy()


def screen_preferences(payload):
    fields = {'layout': ('compact', 'gallery'), 'motion': ('system', 'reduced')}
    if set(payload) - {'layout', 'motion', 'matte', 'clock', 'contrast'}:
        raise ValueError('unknown preference')
    for key, value in payload.items():
        if key in fields:
            if value not in fields[key]:
                raise ValueError('invalid preference')
        elif type(value) is not bool:
            raise ValueError('invalid preference')
    return payload


class HomeDiscovery:
    def __init__(self, origin='', token='', allowlist=''):
        url = urllib.parse.urlsplit(origin)
        if origin:
            local = url.hostname in ('127.0.0.1', 'localhost')
            if (not url.hostname or url.username or url.password or url.path not in ('', '/') or
                    url.query or url.fragment or url.scheme not in (('https', 'http') if local else ('https',))):
                raise ValueError('Use a Home Assistant HTTPS origin, or a localhost origin')
        self.origin = origin.rstrip('/')
        self.token = token
        self.entities = sorted({item.strip() for item in allowlist.split(',') if ENTITY.fullmatch(item.strip())})[:12]

    def states(self):
        if not (self.origin and self.token and self.entities):
            return {'configured': False, 'entities': []}
        states = []
        for entity in self.entities:
            kind = entity.split('.')[0]
            try:
                payload = json.loads(retrieve(self.origin + '/api/states/' + entity, 65536, 'application/json',
                                               {'Authorization': 'Bearer ' + self.token}))
                state = str(payload.get('state', 'unavailable'))[:40]
                name = str(payload.get('attributes', {}).get('friendly_name') or entity)[:80]
            except (OSError, ValueError, AttributeError):
                name, state = entity, 'unavailable'
            states.append({'kind': kind, 'name': name, 'state': state if kind != 'camera' else 'discovered'})
        return {'configured': True, 'entities': states,
                'updatedAt': datetime.datetime.now(datetime.timezone.utc).isoformat()}


class Bridge(Preview):
    def log_message(self, _fmt, *_args):
        # Pairing inputs, bearer headers and requested image URLs stay out of logs.
        return

    def guard(self, write=False):
        hosts = {f'127.0.0.1:{self.server.server_port}', f'localhost:{self.server.server_port}'}
        host = self.headers.get('Host')
        origin = self.headers.get('Origin')
        if host not in hosts or (write or origin is not None) and origin != 'http://' + host:
            self.output(403, {'error': 'origin rejected'})
            return False
        return True

    def output(self, status, payload):
        self.binary(status, json.dumps(payload, ensure_ascii=True).encode(), 'application/json')

    def binary(self, status, payload, content_type):
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(payload)))
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.end_headers()
        self.wfile.write(payload)

    def body(self):
        if self.headers.get_content_type() != 'application/json' or self.headers.get('Transfer-Encoding'):
            raise ValueError('JSON required')
        size = int(self.headers.get('Content-Length', '-1'))
        if not 0 < size <= JSON_LIMIT:
            raise ValueError('body limit')
        body = json.loads(self.rfile.read(size))
        if not isinstance(body, dict):
            raise ValueError('object required')
        return body

    def auth(self, roles):
        header = self.headers.get('Authorization', '')
        token = header[7:] if header.startswith('Bearer ') and len(header) <= 108 else ''
        if self.server.sessions.role(token) not in roles:
            self.output(401, {'error': 'pairing required'})
            return None
        return token

    def do_GET(self):
        if not self.guard():
            return
        parsed = urllib.parse.urlsplit(self.path)
        if not parsed.path.startswith('/api/stevie/'):
            super().do_GET()
            return
        if not self.auth(('screen',)):
            return
        if not self.server.sessions.permitted('reads', 180, 60):
            self.output(429, {'error': 'rate limit'})
            return
        if parsed.path == '/api/stevie/preferences':
            self.output(200, {'preferences': self.server.sessions.preferences()})
        elif parsed.path == '/api/stevie/home':
            self.output(200, self.server.home.states())
        elif parsed.path == '/api/stevie/image':
            source = urllib.parse.parse_qs(parsed.query).get('source', [''])[0]
            match = MUSEUM_IMAGE.fullmatch(source)
            if not match or match[1] in ('.', '..') or '--' in match[1]:
                self.output(400, {'error': 'unsupported artwork source'})
                return
            if not self.server.sessions.permitted('images', 60, 60):
                self.output(429, {'error': 'image rate limit'})
                return
            try:
                content = retrieve(source, IMAGE_LIMIT, 'image/jpeg')
            except (OSError, ValueError):
                self.output(502, {'error': 'artwork unavailable'})
                return
            self.binary(200, content, 'image/jpeg')
        else:
            self.output(404, {'error': 'unknown resource'})

    def do_POST(self):
        if not self.guard(write=True):
            return
        try:
            if self.path == '/api/stevie/pair':
                if not self.server.sessions.permitted('pair', 8, 60):
                    self.output(429, {'error': 'pairing rate limit'})
                    return
                body = self.body()
                role = body.get('role')
                session = self.server.sessions.pair(role, body.get('code')) if isinstance(role, str) else None
                self.output(200 if session else 401, session or {'error': 'invalid or expired code'})
            elif self.path == '/api/stevie/preferences':
                if not self.auth(('companion',)):
                    return
                if not self.server.sessions.permitted('writes', 12, 60):
                    self.output(429, {'error': 'rate limit'})
                    return
                self.server.sessions.preferences(screen_preferences(self.body()))
                self.output(200, {'saved': True})
            elif self.path == '/api/stevie/disconnect':
                token = self.auth(('screen', 'companion'))
                if token:
                    self.server.sessions.disconnect(token)
                    self.output(200, {'disconnected': True})
            else:
                self.output(404, {'error': 'unknown resource'})
        except (ValueError, UnicodeError):
            self.output(400, {'error': 'invalid request'})

    def setup(self):
        super().setup()
        self.connection.settimeout(12)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=4797)
    args = parser.parse_args()
    home = HomeDiscovery(os.environ.get('STEVIE_HA_ORIGIN', ''), os.environ.get('STEVIE_HA_TOKEN', ''),
                         os.environ.get('STEVIE_HA_ALLOWLIST', ''))
    with PreviewServer(('127.0.0.1', args.port), Bridge) as server:
        server.sessions = Sessions()
        server.home = home
        server.include_private_fonts = False
        print(f'Local bridge: http://127.0.0.1:{server.server_port}/', flush=True)
        for role, code in server.sessions.codes.items():
            print(f'{role.capitalize()} pairing code (10 minutes, one use): {code}', file=sys.stderr, flush=True)
        server.serve_forever()


if __name__ == '__main__':
    main()
