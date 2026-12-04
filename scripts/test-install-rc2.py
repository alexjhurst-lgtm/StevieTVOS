"""Offline deployment assurance and synthetic signature tests."""
import base64
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from xml.dom import minidom
import zipfile

from install_stevietvos import APP_ID, InstallError, Installer, LEGACY_APP, ROOT, sdk_root, write_local
from local_config import override_identity
from widget_signature import DS, SignatureError, verify

IDENTITY = {'package_id': 'SrTest0001', 'app_id': 'SrTest0001.StevieTVOS'}
SERIAL = '192.0.2.22:26101'
CAPABILITY = 'model_name: QE43LS03DAUXXU\nplatform_version: 9.0\nfirmware_version: T-PTMDDEUC-0090-2130.0\n'
APP_LIST = f'app_id [{LEGACY_APP}] app_name [CleanFrame]'


class FakeSDK:
    def __init__(self):
        self.calls = []
        self.status = 'device'
        self.apps = APP_LIST
        self.multiple = False
        self.reconnected = False
        self.interrupt = False
        self.install_failure = False
        self.launch_failure = False
        self.invalid_signature = False
        self.staged = 0

    def run(self, argv, timeout, label):
        self.calls.append(tuple(argv[1:]))
        options = argv[1:]
        if options == ['devices']:
            return f'{SERIAL} {self.status} frame\n' + ('extra device test\n' if self.multiple else '')
        if 'connect' in options:
            self.status = 'device'
            self.reconnected = True
            return 'connected'
        if options[-1] == 'capability':
            return CAPABILITY
        if options[-1] == 'applist':
            return self.apps
        if '--help' in options:
            return 'Usage: -s --serial -n --name -p --pkgid -t --type'
        if options == ['security-profiles', 'list']:
            return '========================================\nName\n========================================\nSynthetic profile'
        if options == ['list', 'web-project']:
            return 'tv-samsung-9.0: BasicEmptyProject'
        if options[:2] == ['create', 'web-project']:
            project = Path(options[-1]) / 'out'
            project.mkdir()
            (project / 'config.xml').write_bytes(override_identity((ROOT / 'app/config.xml').read_bytes(), IDENTITY))
            return 'project created'
        if options[0] == 'install':
            if self.interrupt:
                raise KeyboardInterrupt()
            if self.install_failure:
                return 'Install failed'
            self.apps += '\napp_id [' + IDENTITY['app_id'] + ']'
            return 'install completed'
        if options[0] == 'run':
            return 'launch failed' if self.launch_failure else 'successfully launched'
        raise AssertionError(label)

    def sign(self, argv, _password):
        self.staged += 1
        path = Path(argv[argv.index('-o') + 1])
        shutil.copyfile(argv[-1], path / 'StevieTVOS.wgt')
        return 0

    def verify(self, path, identity, *_crypto):
        if self.invalid_signature:
            raise SignatureError('Invalid or expired synthetic certificate')
        assert path.exists() and identity == IDENTITY
        return 'author-fingerprint'


class InstallerTest(unittest.TestCase):
    def setUp(self):
        self.fixture = tempfile.TemporaryDirectory()
        self.addCleanup(self.fixture.cleanup)
        self.root = Path(self.fixture.name)
        (self.root / '.local').mkdir()
        (self.root / 'app').mkdir()
        shutil.copyfile(ROOT / 'app/config.xml', self.root / 'app/config.xml')
        self.sdk = FakeSDK()

    def installer(self, config=None):
        return Installer(self.root, self.root / 'sdk', config or {}, self.sdk.run, self.sdk.sign,
                         self.sdk.verify, lambda _: None)

    def execute(self, mode='install', confirm=True, reconnect=False):
        return self.installer().execute(mode, reconnect, lambda *_: confirm, ('synthetic', 'synthetic'))

    def installs(self):
        return [call for call in self.sdk.calls if call[0] == 'install' and '--help' not in call]

    def test_disconnected_and_missing_sdk(self):
        self.sdk.status = 'offline'
        with self.assertRaisesRegex(InstallError, 'offline or stale'):
            self.execute()
        with self.assertRaisesRegex(InstallError, 'not found'):
            sdk_root({'sdk_path': str(self.root / 'missing')}, self.root)
        self.assertFalse(self.installs())

    def test_requires_single_online_or_pinned_device(self):
        self.sdk.multiple = True
        with self.assertRaisesRegex(InstallError, 'unambiguous'):
            self.execute()
        self.assertFalse(self.installs())

    def test_one_reconnect_for_stale_private_endpoint(self):
        self.sdk.status = 'offline'
        with patch('install_stevietvos.local_endpoint', return_value=True):
            self.execute(reconnect=True)
        self.assertEqual([args[0] for args in self.sdk.calls].count('connect'), 1)
        self.assertTrue(self.sdk.reconnected)
        self.assertEqual(len(self.installs()), 1)

    def test_invalid_certificate_stops_before_approval(self):
        self.sdk.invalid_signature = True
        with self.assertRaisesRegex(SignatureError, 'expired'):
            self.execute()
        self.assertFalse(self.installs())

    def test_protected_fallback_and_colliding_application_package(self):
        bad = {'candidate_identity': {'app_id': LEGACY_APP, 'package_id': LEGACY_APP.split('.')[0]}}
        with self.assertRaisesRegex(InstallError, 'CleanFrame identity'):
            self.installer(bad).execute('install', False, self.fail, ('synthetic', 'synthetic'))
        self.sdk.apps += '\napp_id [' + IDENTITY['package_id'] + '.Other]'
        with self.assertRaisesRegex(InstallError, 'collides'):
            self.execute()
        self.assertFalse(self.installs())

    def test_consent_denial_keeps_signed_staging_without_install(self):
        self.execute(confirm=False)
        self.assertTrue(list((self.root / '.local/rc2-widgets').glob('*.wgt')))
        self.assertFalse(self.installs())

    def test_approval_cannot_install_a_changed_widget(self):
        def replace_widget(*_):
            widget = next((self.root / '.local/rc2-widgets').glob('*.wgt'))
            widget.write_bytes(b'changed after preflight')
            return True

        with self.assertRaisesRegex(InstallError, 'changed while approval was pending'):
            self.installer().execute('install', False, replace_widget, ('synthetic', 'synthetic'))
        self.assertFalse(self.installs())

    def test_rollback_rechecks_the_target_after_approval(self):
        def disconnect(*_):
            self.sdk.status = 'offline'
            return True

        with self.assertRaisesRegex(InstallError, 'offline or stale'):
            self.installer().execute('rollback', False, disconnect, ('synthetic', 'synthetic'))
        self.assertFalse(any(call[0] == 'run' for call in self.sdk.calls))

    def test_interrupted_install_records_unknown_outcome_and_blocks_ambiguous_retry(self):
        self.sdk.interrupt = True
        with self.assertRaises(KeyboardInterrupt):
            self.execute()
        self.assertEqual(self.installer().record['status'], 'install-requested')
        self.sdk.apps += '\napp_id [' + IDENTITY['app_id'] + ']'
        with self.assertRaisesRegex(InstallError, 'collides'):
            self.execute()
        self.assertEqual(len(self.installs()), 1)

    def test_install_failure_never_launches(self):
        self.sdk.install_failure = True
        with self.assertRaisesRegex(InstallError, 'installation failure'):
            self.execute()
        self.assertFalse(any(call[0] == 'run' and '--help' not in call for call in self.sdk.calls))

    def test_failed_launch_preserves_known_good_fallback_and_can_roll_back_only(self):
        self.sdk.launch_failure = True
        with self.assertRaisesRegex(InstallError, 'did not confirm launch'):
            self.execute()
        self.assertEqual(self.installer().record['status'], 'installed')
        self.sdk.launch_failure = False
        self.execute('rollback')
        self.assertEqual(self.sdk.calls[-1], ('run', '-s', SERIAL, '-p', LEGACY_APP))
        self.assertEqual(len(self.installs()), 1)

    def test_verified_install_is_idempotent(self):
        self.execute()
        record = self.installer().record
        self.assertEqual(record['status'], 'ready')
        self.execute()
        self.assertEqual(len(self.installs()), 1)
        self.assertEqual(self.sdk.staged, 1)


class SignatureFixtureTest(unittest.TestCase):
    def test_real_rsa_verification_rejects_tamper_and_wrong_identity(self):
        openssl = shutil.which('openssl')
        if not openssl:
            self.skipTest('OpenSSL unavailable for synthetic certificate test')
        enc = lambda value: base64.b64encode(value).decode('ascii')
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            key = path / 'fixture.key'
            cert = path / 'fixture.pem'
            subprocess.run([openssl, 'req', '-new', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
                            '-subj', '/CN=Ephemeral Test Only', '-out', str(cert), '-keyout', str(key)],
                           check=True, capture_output=True)
            der = subprocess.run([openssl, 'x509', '-in', str(cert), '-outform', 'DER'],
                                 check=True, capture_output=True).stdout
            manifest = override_identity((ROOT / 'app/config.xml').read_bytes(), IDENTITY)
            contents = {'config.xml': manifest, 'stevie.html': b'fixture only'}
            def canonical(element, _method, _cmd):
                return element.toxml(encoding='UTF-8')
            def signature(entries):
                refs = ''.join('<Reference URI="' + name + '"><DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/>'
                               '<DigestValue>' + enc(hashlib.sha256(data).digest()) + '</DigestValue></Reference>'
                               for name, data in entries.items())
                signed = '<SignedInfo><CanonicalizationMethod Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/>'
                signed += '<SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/>' + refs + '</SignedInfo>'
                canonical_bytes = minidom.parseString(signed).documentElement.toxml(encoding='UTF-8')
                value = subprocess.run([openssl, 'dgst', '-sha256', '-sign', str(key)], input=canonical_bytes,
                                       check=True, capture_output=True).stdout
                return ('<Signature xmlns="' + DS + '">' + signed + '<SignatureValue>' + enc(value) +
                        '</SignatureValue><KeyInfo><X509Data><X509Certificate>' + enc(der) +
                        '</X509Certificate></X509Data></KeyInfo></Signature>').encode()
            contents['author-signature.xml'] = signature(contents)
            contents['signature1.xml'] = signature(contents)
            widget = path / 'synthetic.wgt'
            def write():
                with zipfile.ZipFile(widget, 'w') as output:
                    for name, data in contents.items():
                        output.writestr(name, data)
            write()
            with patch('widget_signature.canonical', side_effect=canonical):
                self.assertEqual(verify(widget, IDENTITY, 'test-canonicalizer', openssl), hashlib.sha256(der).hexdigest())
                with self.assertRaisesRegex(SignatureError, 'identity'):
                    verify(widget, {'app_id': LEGACY_APP}, 'test-canonicalizer', openssl)
                contents['stevie.html'] = b'tampered'
                write()
                with self.assertRaisesRegex(SignatureError, 'digest'):
                    verify(widget, IDENTITY, 'test-canonicalizer', openssl)


if __name__ == '__main__':
    unittest.main()
