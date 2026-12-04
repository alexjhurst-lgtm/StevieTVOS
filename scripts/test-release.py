"""Offline RC tests. All Art API, deployment and provider activity is simulated."""
import importlib.util
import json
from pathlib import Path
import unittest
from unittest.mock import patch
import types
import tempfile
import zipfile

from font_assets import write_widget_archive
from release_providers import Feeds

ROOT = Path(__file__).resolve().parents[1]


def module(filename):
    spec = importlib.util.spec_from_file_location(filename.replace('-', '_'), ROOT / 'scripts' / (filename + '.py'))
    target = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(target)
    return target


art = module('native-art')
bridge = module('stevie-bridge')
release = module('deploy-release')


class Art:
    def __init__(self, mode='on'):
        self.mode = mode
        self.selected = 'MY_001'
        self.matte = None
        self.items = ['MY_001', 'MY_002']
        self.writes = []
        self.upload_error = False

    def get_artmode(self):
        return self.mode

    def get_current(self):
        return {'content_id': self.selected, 'matte_id': self.matte}

    def available(self):
        return [{'content_id': content_id} for content_id in self.items]

    def select_image(self, artwork, show):
        self.writes.append(('select', artwork, show))
        self.selected = artwork

    def get_matte_list(self):
        return {'matte_types': [{'matte_id': 'warm'}]}

    def change_matte(self, artwork, matte_id):
        self.writes.append(('matte', artwork, matte_id))
        self.matte = matte_id

    def upload(self, data, file_type):
        self.writes.append(('upload', len(data), file_type))
        if self.upload_error:
            raise TimeoutError()
        self.items.append('MY_003')
        return 'MY_003'


class ReleaseTests(unittest.TestCase):
    def test_native_selection_requires_physical_and_tv_state(self):
        tv = Art('off')
        with self.assertRaises(ValueError):
            art.select(tv, 'MY_002', 'ART MODE')
        tv.mode = 'on'
        with self.assertRaises(ValueError):
            art.select(tv, 'MY_002', '')
        self.assertEqual(tv.writes, [])
        self.assertEqual(art.select(tv, 'MY_002', 'ART MODE'), 'MY_002')
        self.assertTrue(art.apply_matte(tv, 'MY_002', 'warm', 'ART MODE'))

    def test_native_readback_mismatch_is_not_success(self):
        tv = Art()
        with patch.object(tv, 'select_image'):
            with self.assertRaisesRegex(ValueError, 'could not be verified'):
                art.select(tv, 'MY_002', 'ART MODE')
        with patch.object(tv, 'change_matte'):
            self.assertFalse(art.apply_matte(tv, 'MY_001', 'warm', 'ART MODE'))

    def test_upload_journal_prevents_duplicate_and_ambiguous_retry(self):
        image = (ROOT / 'app/assets/wallpapers/forest-thumb.jpg').read_bytes()
        tv = Art()
        state = {}
        persisted = []
        persist = lambda current: persisted.append(json.loads(json.dumps(current)))
        self.assertEqual(art.upload(tv, image, state, persist, 'ART MODE'), 'MY_003')
        self.assertEqual(art.upload(tv, image, state, persist, 'ART MODE'), 'MY_003')
        self.assertEqual(len(tv.writes), 1)
        self.assertEqual([next(iter(item.values()))['status'] for item in persisted], ['pending', 'verified'])
        tv.upload_error = True
        other = (ROOT / 'app/assets/wallpapers/misty-thumb.jpg').read_bytes()
        with self.assertRaises(TimeoutError):
            art.upload(tv, other, state, persist, 'ART MODE')
        with self.assertRaisesRegex(ValueError, 'uncertain'):
            art.upload(tv, other, state, persist, 'ART MODE')
        self.assertEqual(len(tv.writes), 2)

    def test_reconcile_accepts_one_reviewed_new_id_and_never_writes_tv(self):
        tv = Art()
        state = {'digest': {'status': 'pending', 'before': list(tv.items)}}
        with self.assertRaisesRegex(ValueError, 'ambiguous'):
            art.reconcile(tv, state, 'MY_003', lambda _: None, 'RECONCILE')
        tv.items.append('MY_003')
        self.assertEqual(art.reconcile(tv, state, 'MY_003', lambda _: None, 'RECONCILE'), 'MY_003')
        self.assertTrue(state['digest']['reconciled'])
        self.assertEqual(tv.writes, [])

    def test_physical_sdk_preflight_rejects_recovery_identity(self):
        settings = {'identity': {'package_id': release.LEGACY}, 'sdk_path': ROOT}
        with self.assertRaisesRegex(ValueError, 'separate'):
            release.preflight(settings, release.LEGACY)

    def test_lan_listener_rejects_public_or_missing_tls(self):
        for host in ('0.0.0.0', '8.8.8.8', '192.168.20.6'):
            with self.assertRaises(ValueError):
                bridge.secure_binding(types.SimpleNamespace(listen=host, port=4797, origin=None, certificate=None, key=None))
        self.assertEqual(bridge.secure_binding(types.SimpleNamespace(listen=None, origin=None, certificate=None, key=None)),
                         ('127.0.0.1', None))

    def test_file_origin_requires_explicit_tv_route_and_expected_https_host(self):
        request = object.__new__(bridge.Bridge)
        request.server = types.SimpleNamespace(allow_tv_file=False, lan_origin='https://bridge.example.test:4797',
                                                server_port=4797)
        request.headers = {'Host': 'bridge.example.test:4797', 'Origin': 'null'}
        request.path = '/api/stevie/preferences'
        request.output = lambda *_: None
        self.assertFalse(request.guard())
        request.server.allow_tv_file = True
        self.assertTrue(request.guard())
        request.path = '/home/companion.html'
        self.assertFalse(request.guard())
        request.path = '/api/stevie/home'
        request.headers['Host'] = 'other.example.test:4797'
        self.assertFalse(request.guard())

    def test_local_widget_adds_only_configured_origin_to_unsigned_staging(self):
        origin = 'https://bridge.example.test:4797'
        with tempfile.TemporaryDirectory() as tmp:
            widget = Path(tmp) / 'sample.wgt'
            write_widget_archive(widget, include_private=False, bridge_origin=origin)
            with zipfile.ZipFile(widget) as archive:
                self.assertIn(('<access origin="' + origin + '"/>').encode(), archive.read('config.xml'))
                self.assertEqual(archive.read('stevie/bridge-origin.js'), ('window.StevieBridgeOrigin = "' + origin + '";\n').encode())
            write_widget_archive(widget, include_private=False)
            with zipfile.ZipFile(widget) as archive:
                self.assertNotIn(origin.encode(), archive.read('config.xml'))
                self.assertNotIn(origin.encode(), archive.read('stevie/bridge-origin.js'))

    def test_companion_scope_checks_artwork_dock_and_startup(self):
        allowed = {'artworkId': 'nga-12', 'dock': ['org.example.app'], 'artworkMode': 'automatic'}
        self.assertEqual(bridge.screen_preferences(allowed), allowed)
        for invalid in ({'artworkId': 'http://example.invalid'}, {'dock': ['../file']}, {'startup': True}):
            with self.assertRaises(ValueError):
                bridge.screen_preferences(invalid)

    def test_household_controls_require_allowlist_confirmation_and_supported_actions(self):
        hub = bridge.HomeDiscovery('https://example.invalid', 'synthetic',
                                   'light.test,climate.test,camera.test', 'light.test,climate.test,camera.test')
        self.assertNotIn('camera.test', hub.writable)
        document = {'entity': 'light.test', 'action': 'off', 'confirmed': True}
        with patch.object(hub, 'entity', side_effect=[{'state': 'on'}, {'state': 'off'}]):
            with patch.object(bridge, 'retrieve', return_value=b'[]') as send:
                self.assertTrue(hub.command(document)['confirmed'])
                self.assertEqual(send.call_args.args[0], 'https://example.invalid/api/services/light/turn_off')
        with self.assertRaises(ValueError):
            hub.command({**document, 'confirmed': False})
        with self.assertRaises(ValueError):
            hub.command({**document, 'entity': 'camera.test'})

    def test_optional_feeds_shape_and_failure_state(self):
        self.assertEqual(Feeds(None).football(), {'configured': False})

        def retrieve(url, limit, content_type, headers=None):
            if content_type == 'text/calendar':
                return b'BEGIN:VCALENDAR\nEND:VCALENDAR\n'
            self.assertTrue(url.startswith('https://api.football-data.org/v4/competitions/PL/matches?'))
            self.assertEqual(headers, {'X-Auth-Token': 'synthetic'})
            return json.dumps({'matches': [{
                'id': 120, 'utcDate': '2026-12-06T19:00:00Z',
                'homeTeam': {'name': 'Example home'}, 'awayTeam': {'name': 'Example away'},
                'score': {'fullTime': {'home': 2, 'away': 0}}, 'status': 'FINISHED'
            }]}).encode()

        feeds = Feeds(retrieve, 'https://example.invalid/calendar.ics', 'synthetic')
        self.assertEqual(feeds.football()['events'][0]['score'], '2–0')
        self.assertIn('BEGIN:VCALENDAR', feeds.calendar()['calendar'])

        def unavailable(*_args):
            raise OSError('synthetic failure')
        self.assertTrue(Feeds(unavailable, football_token='synthetic').football()['unavailable'])


if __name__ == '__main__':
    unittest.main()
