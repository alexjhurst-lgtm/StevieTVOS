"""Optional localhost bridge. Pairing codes and bearer sessions are memory-only."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import collections
import datetime
import hmac
import ipaddress
import json
import os
import re
import secrets
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from preview import Preview, PreviewServer
from release_providers import Feeds

PAIR_TTL = 600
SESSION_TTL = 1800
IMAGE_LIMIT = 12 * 1024 * 1024
JSON_LIMIT = 4096
MUSEUM_IMAGE = re.compile(
    r'https://openaccess-cdn\.clevelandart\.org/([A-Za-z0-9.-]{1,50})/\1_(?:web|print)\.jpg\Z'
)
NGA_IMAGE = re.compile(
    r'https://api\.nga\.gov/iiif/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/full/!(?:640,420|3840,3840)/0/default\.jpg\Z'
)
ENTITY = re.compile(r'(light|climate|camera)\.[a-z0-9_]{1,80}\Z')


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def retrieve(url, maximum, expected, headers=None, body=None):
    opener = urllib.request.build_opener(NoRedirect())
    request_headers = {'User-Agent': 'StevieTVOS/1.0 (household viewer)'}
    request_headers.update(headers or {})
    if body is not None:
        request_headers['Content-Type'] = 'application/json'
    request = urllib.request.Request(url, headers=request_headers, data=body)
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
    enums = {'layout': ('compact', 'gallery'), 'motion': ('system', 'reduced'),
             'artworkMode': ('automatic', 'matte', 'fill'), 'crop': ('center', 'top', 'bottom', 'fit'),
             'rotationMode': ('collection', 'favourites')}
    flags = {'matte', 'clock', 'contrast', 'museum', 'dockConfigured', 'briefing', 'sportsLive', 'calendarFeeds'}
    for key, value in payload.items():
        if key in enums and isinstance(value, str) and value in enums[key]:
            continue
        if key in flags and type(value) is bool:
            continue
        if key == 'dock' and isinstance(value, list) and len(value) <= 8 and all(
                isinstance(entry, str) and re.fullmatch(r'[A-Za-z0-9_.-]{1,100}', entry) for entry in value):
            continue
        if key == 'artworkId' and isinstance(value, str) and re.fullmatch(r'(cma|nga)-[0-9]{1,12}', value):
            continue
        raise ValueError('invalid or unknown preference')
    return payload


class HomeDiscovery:
    def __init__(self, origin='', token='', allowlist='', writable=''):
        url = urllib.parse.urlsplit(origin)
        if origin:
            local = url.hostname in ('127.0.0.1', 'localhost')
            if (not url.hostname or url.username or url.password or url.path not in ('', '/') or
                    url.query or url.fragment or url.scheme not in (('https', 'http') if local else ('https',))):
                raise ValueError('Use a Home Assistant HTTPS origin, or a localhost origin')
        self.origin = origin.rstrip('/')
        self.token = token
        self.entities = sorted({item.strip() for item in allowlist.split(',') if ENTITY.fullmatch(item.strip())})[:12]

        writable_ids = {item.strip() for item in writable.split(',')}
        self.command_lock = threading.Lock()
        self.writable = {entity for entity in self.entities if entity in writable_ids and not entity.startswith('camera.')}

    def entity(self, entity):
        return json.loads(retrieve(self.origin + '/api/states/' + entity, 65536, 'application/json',
                                   {'Authorization': 'Bearer ' + self.token}))

    def actions(self, entity, payload):
        result = []
        if entity in self.writable and payload.get('state') not in ('unavailable', 'unknown'):
            if entity.startswith('light.') and payload.get('state') in ('on', 'off'):
                result = ['off'] if payload['state'] == 'on' else ['on']
            if entity.startswith('climate.') and payload.get('state') not in ('off', None):
                presets = payload.get('attributes', {}).get('preset_modes', [])
                active = payload.get('attributes', {}).get('preset_mode')
                result = [mode for mode in ('eco', 'comfort') if mode in presets and mode != active]
        return result

    def states(self):
        if not (self.origin and self.token and self.entities):
            return {'configured': False, 'entities': []}

        def state(entity):
            kind = entity.split('.')[0]
            try:
                payload = self.entity(entity)
                current = str(payload.get('state', 'unavailable'))[:40]
                name = str(payload.get('attributes', {}).get('friendly_name') or entity)[:80]
                options = self.actions(entity, payload)
            except (OSError, ValueError, AttributeError, TypeError):
                name, current, options = entity, 'unavailable', []
            result = {'kind': kind, 'name': name, 'state': current if kind != 'camera' else 'discovered'}
            if options:
                result.update({'id': entity, 'actions': options})
            return result

        with ThreadPoolExecutor(max_workers=4) as pool:
            states = list(pool.map(state, self.entities))
        return {'configured': True, 'entities': states,
                'updatedAt': datetime.datetime.now(datetime.timezone.utc).isoformat()}

    def command(self, payload):
        with self.command_lock:
            return self._command(payload)

    def _command(self, payload):
        entity = payload.get('entity')
        desired = payload.get('action')
        if payload.get('confirmed') is not True or not isinstance(entity, str) or entity not in self.writable:
            raise ValueError('command not permitted')
        fresh = self.entity(entity)
        if desired not in self.actions(entity, fresh):
            raise ValueError('action not available')
        kind = entity.split('.')[0]
        service = 'turn_' + desired if kind == 'light' else 'set_preset_mode'
        parameters = {'entity_id': entity}
        if kind == 'climate':
            parameters['preset_mode'] = desired
        retrieve(f'{self.origin}/api/services/{kind}/{service}', 65536, 'application/json',
                 {'Authorization': 'Bearer ' + self.token}, json.dumps(parameters).encode())
        result = self.entity(entity)
        actual = result.get('state') if kind == 'light' else result.get('attributes', {}).get('preset_mode')
        return {'confirmed': actual == desired}


class Bridge(Preview):
    def log_message(self, _fmt, *_args):
        # Pairing inputs, bearer headers and requested image URLs stay out of logs.
        return

    def tv_request(self):
        path = urllib.parse.urlsplit(self.path).path
        return (bool(getattr(self.server, 'allow_tv_file', False)) and self.headers.get('Origin') == 'null' and
                path in {'/api/stevie/pair', '/api/stevie/disconnect', '/api/stevie/preferences',
                         '/api/stevie/home', '/api/stevie/home-command', '/api/stevie/calendar',
                         '/api/stevie/football', '/api/stevie/image', '/api/stevie/diagnostics'})

    def end_headers(self):
        if self.tv_request():
            self.send_header('Access-Control-Allow-Origin', 'null')
            self.send_header('Vary', 'Origin')
        super().end_headers()

    def do_OPTIONS(self):
        requested = self.headers.get('Access-Control-Request-Method')
        headers = {field.strip().lower() for field in self.headers.get('Access-Control-Request-Headers', '').split(',') if field.strip()}
        if not self.tv_request() or requested not in ('GET', 'POST') or headers - {'authorization', 'content-type'}:
            self.output(403, {'error': 'preflight denied'})
            return
        if not self.guard():
            return
        self.send_response(204)
        self.send_header('Access-Control-Allow-Methods', 'GET, POST')
        self.send_header('Access-Control-Allow-Headers', 'Authorization, Content-Type')
        self.send_header('Access-Control-Max-Age', '300')
        if self.headers.get('Access-Control-Request-Private-Network') == 'true':
            self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.end_headers()

    def guard(self, write=False):
        hosts = {f'127.0.0.1:{self.server.server_port}', f'localhost:{self.server.server_port}'}
        host = self.headers.get('Host')
        origin = self.headers.get('Origin')
        allowed = getattr(self.server, 'lan_origin', None)
        host_valid = host == urllib.parse.urlsplit(allowed).netloc if allowed else host in hosts
        expected = allowed or 'http://' + (host or '')
        if not host_valid or (write or origin is not None) and origin != expected and not self.tv_request():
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
        roles = ('screen', 'companion') if parsed.path == '/api/stevie/diagnostics' else ('screen',)
        if not self.auth(roles):
            return
        if not self.server.sessions.permitted('reads', 180, 60):
            self.output(429, {'error': 'rate limit'})
            return
        if parsed.path == '/api/stevie/preferences':
            self.output(200, {'preferences': self.server.sessions.preferences()})
        elif parsed.path == '/api/stevie/home':
            self.output(200, self.server.home.states())
        elif parsed.path == '/api/stevie/diagnostics':
            self.output(200, {'paired': True, 'lan': bool(getattr(self.server, 'lan_origin', None)),
                              'home': bool(self.server.home.entities), 'calendar': bool(self.server.feeds.calendar_url),
                              'football': bool(self.server.feeds.football_token)})
        elif parsed.path == '/api/stevie/calendar':
            self.output(200, self.server.feeds.calendar())
        elif parsed.path == '/api/stevie/football':
            self.output(200, self.server.feeds.football())
        elif parsed.path == '/api/stevie/image':
            source = urllib.parse.parse_qs(parsed.query).get('source', [''])[0]
            match = MUSEUM_IMAGE.fullmatch(source)
            valid_cleveland = match and match[1] not in ('.', '..') and '--' not in match[1]
            if not valid_cleveland and not NGA_IMAGE.fullmatch(source):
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
                if self.tv_request() and role != 'screen':
                    self.output(403, {'error': 'TV clients can pair only as a screen'})
                    return
                session = self.server.sessions.pair(role, body.get('code')) if isinstance(role, str) else None
                self.output(200 if session else 401, session or {'error': 'invalid or expired code'})
            elif self.path == '/api/stevie/preferences':
                if self.tv_request():
                    self.output(403, {'error': 'TV clients are read-only for staged preferences'})
                    return
                if not self.auth(('companion',)):
                    return
                if not self.server.sessions.permitted('writes', 12, 60):
                    self.output(429, {'error': 'rate limit'})
                    return
                self.server.sessions.preferences(screen_preferences(self.body()))
                self.output(200, {'saved': True})
            elif self.path == '/api/stevie/home-command':
                if not self.auth(('screen',)):
                    return
                if not self.server.sessions.permitted('commands', 6, 60):
                    self.output(429, {'error': 'rate limit'})
                    return
                try:
                    self.output(200, self.server.home.command(self.body()))
                except OSError:
                    self.output(502, {'error': 'Home Assistant could not verify the command'})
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


def secure_binding(args):
    if not args.listen:
        if any((args.origin, args.certificate, args.key)):
            raise ValueError('Set a private listener and all TLS settings together.')
        return '127.0.0.1', None
    address = ipaddress.IPv4Address(args.listen)
    private = any(address in ipaddress.IPv4Network(network) for network in
                  ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'))
    origin = urllib.parse.urlsplit(args.origin or '')
    if not private or not args.certificate or not args.key or origin.scheme != 'https' or not origin.hostname or (
            origin.username or origin.password or origin.query or origin.fragment or origin.path or
            (origin.port or 443) != args.port):
        raise ValueError('LAN access needs a private IPv4 bind and matching HTTPS origin, port, certificate and key.')
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.minimum_version = ssl.TLSVersion.TLSv1_2
    tls.load_cert_chain(args.certificate, args.key)
    return str(address), tls


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=4797)
    parser.add_argument('--listen', help='Private LAN IPv4 address; HTTPS settings required')
    parser.add_argument('--origin', help='Exact client-visible HTTPS origin with port')
    parser.add_argument('--certificate')
    parser.add_argument('--key')
    parser.add_argument('--allow-tv-file', action='store_true', help='Allow paired Tizen file-origin requests over HTTPS')
    args = parser.parse_args()
    bind, tls = secure_binding(args)
    if args.allow_tv_file and tls is None:
        raise ValueError('TV file-origin access requires explicit private HTTPS mode.')
    home = HomeDiscovery(os.environ.get('STEVIE_HA_ORIGIN', ''), os.environ.get('STEVIE_HA_TOKEN', ''),
                         os.environ.get('STEVIE_HA_ALLOWLIST', ''), os.environ.get('STEVIE_HA_WRITES', ''))
    feeds = Feeds(retrieve, os.environ.get('STEVIE_CALENDAR_URL', ''), os.environ.get('STEVIE_FOOTBALL_TOKEN', ''),
                  os.environ.get('STEVIE_FOOTBALL_COMPETITION', 'PL'))
    with PreviewServer((bind, args.port), Bridge) as server:
        server.sessions = Sessions()
        server.home = home
        server.feeds = feeds
        server.lan_origin = args.origin if tls else None
        server.allow_tv_file = args.allow_tv_file
        if tls:
            server.socket = tls.wrap_socket(server.socket, server_side=True)
        server.include_private_fonts = False
        origin = args.origin if tls else f'http://127.0.0.1:{server.server_port}'
        print(f'Local bridge: {origin}/', flush=True)
        for role, code in server.sessions.codes.items():
            print(f'{role.capitalize()} pairing code (10 minutes, one use): {code}', file=sys.stderr, flush=True)
        server.serve_forever()


if __name__ == '__main__':
    main()
