"""Security contract tests for the optional localhost bridge."""
import importlib.util
import unittest
from unittest.mock import patch
from pathlib import Path

spec = importlib.util.spec_from_file_location('bridge', Path(__file__).with_name('stevie-bridge.py'))
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)


class BridgeTests(unittest.TestCase):
    def test_single_use_expiry_roles_and_disconnect(self):
        now = [500]
        registry = bridge.Sessions(lambda: now[0])
        screen = registry.codes['screen']
        companion = registry.codes['companion']
        token = registry.pair('screen', screen)['token']
        self.assertEqual(registry.role(token), 'screen')
        self.assertIsNone(registry.pair('screen', screen))
        self.assertIsNone(registry.pair('companion', screen if screen != companion else ''))
        registry.preferences({'clock': True})
        second = registry.pair('companion', companion)['token']
        self.assertEqual(registry.role(second), 'companion')
        registry.disconnect(second)
        self.assertIsNone(registry.role(second))
        self.assertEqual(registry.preferences(), {})
        now[0] += bridge.SESSION_TTL
        self.assertIsNone(registry.role(token))

    def test_rate_limit_and_pair_code_expiry(self):
        now = [500]
        registry = bridge.Sessions(lambda: now[0])
        self.assertTrue(registry.permitted('pair', 1, 20))
        self.assertFalse(registry.permitted('pair', 1, 20))
        now[0] += 20
        self.assertTrue(registry.permitted('pair', 1, 20))
        now[0] += bridge.PAIR_TTL
        self.assertIsNone(registry.pair('screen', registry.codes['screen']))

    def test_preferences_have_no_device_or_credential_fields(self):
        self.assertEqual(bridge.screen_preferences({'layout': 'compact', 'clock': True}), {'layout': 'compact', 'clock': True})
        for invalid in ({'clock': 1}, {'weatherLocation': '0,0'}, {'layout': 'bad'}, {'startup': True}):
            with self.assertRaises(ValueError):
                bridge.screen_preferences(invalid)

    def test_proxy_host_and_path_allowlist(self):
        self.assertTrue(bridge.MUSEUM_IMAGE.fullmatch('https://openaccess-cdn.clevelandart.org/2020.113/2020.113_web.jpg'))
        for denied in ('https://example.invalid/a/a_web.jpg', 'https://openaccess-cdn.clevelandart.org/a/b_web.jpg',
                       'https://openaccess-cdn.clevelandart.org/a/a_web.jpg?next=upstream'):
            self.assertIsNone(bridge.MUSEUM_IMAGE.fullmatch(denied))

    def test_home_discovery_is_allowlisted_and_read_only(self):
        discovery = bridge.HomeDiscovery('https://example.invalid', 'synthetic', 'light.kitchen,climate.hall,script.unlock,camera.patio')
        self.assertEqual(discovery.entities, ['camera.patio', 'climate.hall', 'light.kitchen'])
        with self.assertRaises(ValueError):
            bridge.HomeDiscovery('http://example.invalid')
        self.assertEqual(bridge.HomeDiscovery().states(), {'configured': False, 'entities': []})

    def test_home_discovery_redacts_camera_and_unavailable_entities(self):
        hub = bridge.HomeDiscovery('https://example.invalid', 'synthetic', 'light.kitchen,camera.patio,climate.hall')

        def reply(url, maximum, content_type, headers):
            self.assertTrue(url.startswith('https://example.invalid/api/states/'))
            self.assertEqual(content_type, 'application/json')
            self.assertEqual(headers['Authorization'], 'Bearer synthetic')
            if url.endswith('climate.hall'):
                raise OSError('simulated upstream failure')
            if url.endswith('camera.patio'):
                return b'{"state":"private recording","attributes":{"friendly_name":"Patio","entity_picture":"private-url"}}'
            return b'{"state":"on","attributes":{"friendly_name":"Kitchen"}}'

        with patch.object(bridge, 'retrieve', side_effect=reply):
            result = hub.states()
        self.assertEqual(result['entities'], [
            {'kind': 'camera', 'name': 'Patio', 'state': 'discovered'},
            {'kind': 'climate', 'name': 'climate.hall', 'state': 'unavailable'},
            {'kind': 'light', 'name': 'Kitchen', 'state': 'on'},
        ])


if __name__ == '__main__':
    unittest.main()
