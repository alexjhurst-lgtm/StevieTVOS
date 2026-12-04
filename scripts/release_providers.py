"""Optional owner-authorized provider inputs for the local bridge."""
from datetime import datetime, timedelta, timezone
import json
import re
import threading
import time
import urllib.parse


class Feeds:
    def __init__(self, retrieve, calendar_url='', football_token='', competition='PL'):
        self.retrieve = retrieve
        self.calendar_url = calendar_url
        self.football_token = football_token
        self.competition = competition
        url = urllib.parse.urlsplit(calendar_url)
        if calendar_url and (url.scheme != 'https' or not url.hostname or url.username or url.password or url.fragment):
            raise ValueError('Calendar feeds require an authorised HTTPS URL.')
        if competition not in {'PL', 'PD', 'BL1', 'SA', 'FL1', 'CL', 'DED', 'PPL'}:
            raise ValueError('Choose an allowlisted football-data.org competition.')
        self.lock = threading.Lock()
        self.snapshots = {}

    def cached(self, key, policy, refresh):
        with self.lock:
            now = time.monotonic()
            old = self.snapshots.get(key)
            if old and now - old[0] < policy:
                return old[1]
            try:
                value = refresh()
            except (OSError, ValueError, AttributeError, TypeError, KeyError):
                if old and now - old[0] < 86400:
                    return {**old[1], 'stale': True}
                return {'configured': True, 'unavailable': True}
            self.snapshots[key] = (now, value)
            return value

    def calendar(self):
        if not self.calendar_url:
            return {'configured': False}

        def refresh():
            data = self.retrieve(self.calendar_url, 65536, 'text/calendar')
            text = data.decode('utf-8-sig')
            if 'BEGIN:VCALENDAR' not in text:
                raise ValueError('Invalid calendar feed')
            return {'configured': True, 'calendar': text, 'updatedAt': datetime.now(timezone.utc).isoformat()}

        return self.cached('calendar', 900, refresh)

    def football(self):
        if not self.football_token:
            return {'configured': False}

        def refresh():
            now = datetime.now(timezone.utc)
            query = urllib.parse.urlencode({'dateFrom': (now.date() - timedelta(days=4)).isoformat(),
                                            'dateTo': (now.date() + timedelta(days=8)).isoformat()})
            url = f'https://api.football-data.org/v4/competitions/{self.competition}/matches?{query}'
            raw = self.retrieve(url, 512 * 1024, 'application/json', {'X-Auth-Token': self.football_token})
            payload = json.loads(raw)
            events = []
            for item in payload.get('matches', [])[:100]:
                if not isinstance(item.get('id'), int) or not re.fullmatch(r'[0-9TZ:-]{10,24}', str(item.get('utcDate', ''))):
                    continue
                home, away = (str(item.get(team, {}).get('name') or '')[:65] for team in ('homeTeam', 'awayTeam'))
                if not home or not away:
                    continue
                score = item.get('score', {}).get('fullTime') or {}
                pair = (score.get('home'), score.get('away'))
                events.append({'id': 'football-' + str(item['id']), 'kind': 'team', 'startsAt': item['utcDate'],
                               'title': home + ' – ' + away, 'team': home + '; ' + away,
                               'status': str(item.get('status', ''))[:32],
                               'score': f'{pair[0]}–{pair[1]}' if all(type(value) is int for value in pair) else ''})
            return {'configured': True, 'version': 1, 'source': 'football-data.org', 'updatedAt': now.isoformat(timespec='seconds'),
                    'events': events}

        return self.cached('football', 120, refresh)
