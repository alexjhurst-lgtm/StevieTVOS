"""Owner-local RC2 installer. Cloud tests exercise a fake SDK only."""
import argparse
from datetime import datetime, timezone
import fcntl
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

from font_assets import write_widget_archive
from local_config import ROOT, manifest_identity, read_password, validate_bridge_origin, validate_identity
from package import sign
from widget_signature import verify

LEGACY_APP = 'nClrkHome1.FrameHome'
APP_ID = re.compile(r'(?<![A-Za-z0-9])([A-Za-z0-9]{10}\.[A-Za-z0-9_-]{1,52})(?![A-Za-z0-9_.-])')
DEVICE_MODELS = re.compile(r'\b[A-Z]{2}\d{2}LS03D[A-Z0-9]*\b|\bLS03D\b', re.I)


class InstallError(ValueError):
    pass


def read_local(path):
    if path.is_symlink():
        raise InstallError('Local installer configuration cannot be a symlink.')
    if not path.is_file():
        return {}
    try:
        with path.open('rb') as source:
            contents = json.loads(source.read(65537))
    except (ValueError, OSError):
        raise InstallError('Local configuration is malformed. Check the ignored installer files.') from None
    if not isinstance(contents, dict):
        raise InstallError('Local configuration must contain an object.')
    return contents


def write_local(path, document):
    with tempfile.NamedTemporaryFile(mode='w', dir=path.parent, delete=False) as output:
        json.dump(document, output, indent=2)
        output.write('\n')
        output.flush()
        os.fsync(output.fileno())
    os.replace(output.name, path)


def command(argv, timeout, label):
    try:
        process = subprocess.run([str(value) for value in argv], capture_output=True, text=True,
                                 errors='replace', cwd=ROOT, timeout=timeout)
    except subprocess.TimeoutExpired:
        raise InstallError(label + ' timed out. The TV state may be unknown.') from None
    except OSError:
        raise InstallError(label + ' could not start. Check the local SDK executable.') from None
    output = process.stdout + '\n' + process.stderr
    if process.returncode or len(output) > 8 * 1024 * 1024:
        raise InstallError(label + ' failed. Inspect the owner-local SDK UI for details.')
    return output


def connected_devices(output):
    devices = []
    for line in output.splitlines():
        parts = line.split(maxsplit=2)
        if len(parts) >= 2 and parts[1] in ('device', 'offline', 'unauthorized'):
            serial = parts[0]
            if re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9.:_-]{0,90}', serial):
                devices.append((serial, parts[1]))
    return devices


def local_endpoint(value):
    try:
        host, port = value.rsplit(':', 1)
        address = ipaddress.IPv4Address(host)
        return port == '26101' and any(address in ipaddress.IPv4Network(block) for block in
                                       ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'))
    except (AttributeError, ValueError):
        return False


def sdk_root(config, root):
    configured = os.environ.get('STEVIE_TIZEN_SDK') or config.get('sdk_path')
    candidates = [Path(configured).expanduser()] if configured else [
        Path.home() / 'tizen-studio', Path.home() / 'Applications/tizen-studio', root / '.local/tizen-sdk']
    tizen = shutil.which('tizen')
    if not configured and tizen:
        executable = Path(tizen).resolve()
        if executable.parts[-4:] == ('tools', 'ide', 'bin', 'tizen'):
            candidates.insert(0, executable.parents[3])
    for path in candidates:
        path = (path if path.is_absolute() else root / path).resolve()
        if all(os.access(path / program, os.X_OK) for program in ('tools/ide/bin/tizen', 'tools/sdb')):
            return path
    raise InstallError('Existing Tizen Studio CLI and SDB were not found. Set STEVIE_TIZEN_SDK to your installed SDK.')


def target_evidence(raw, serial, known):
    fields = {}
    for line in raw.splitlines():
        match = re.match(r'\s*([A-Za-z_-]+)\s*[:=]\s*(.+)', line)
        if match:
            fields[match[1].replace('-', '_').lower()] = match[2].strip()
    model = fields.get('model_name') or fields.get('model')
    platform = fields.get('platform_version') or fields.get('tizen_version')
    # build_version can be an SDK/kernel number; use it only when it is a TV firmware string.
    firmware = fields.get('firmware_version') or fields.get('firmware')
    if not firmware and fields.get('build_version', '').startswith('T-'):
        firmware = fields['build_version']
    profile = fields.get('profile_name') or fields.get('profile')
    if profile and 'tv' not in profile.lower() and 'samsung' not in profile.lower():
        raise InstallError('SDB reported a device outside the Samsung TV profile.')
    if model and not DEVICE_MODELS.search(model) or platform and not re.match(r'^9(?:\.|$)', platform):
        raise InstallError('SDB reported an unsupported model or Tizen version.')
    if firmware and not firmware.startswith('T-PTMDDEUC-'):
        raise InstallError('SDB reported a firmware family outside the release scope.')
    if not all((model, platform, firmware)):
        approval = known.get('verified_target') or {}
        if (not isinstance(approval, dict) or approval.get('serial') != serial or
                not DEVICE_MODELS.search(str(approval.get('model', ''))) or
                not re.match(r'^9(?:\.|$)', str(approval.get('platform', ''))) or
                not str(approval.get('firmware', '')).startswith('T-PTMDDEUC-')):
            raise InstallError('SDB omitted target evidence. Record the owner-verified model, Tizen version and firmware locally before continuing.')
        return 'Owner-recorded target evidence supplemented SDB fields.'
    return 'SDB reported the expected TV family and Tizen version.'


def installed_apps(raw):
    return set(APP_ID.findall(raw))


def fallback_id(raw, configured):
    apps = installed_apps(raw)
    if configured:
        if not APP_ID.fullmatch(configured) or configured not in apps:
            raise InstallError('The locally recorded CleanFrame fallback is not in the installed-app inventory.')
        return configured
    if LEGACY_APP in apps:
        return LEGACY_APP
    names = set()
    for line in raw.splitlines():
        if re.search(r'\bCleanFrame\b', line, re.I):
            names.update(APP_ID.findall(line))
    if len(names) != 1:
        raise InstallError('Could not identify exactly one installed CleanFrame fallback. Set fallback_app_id in the ignored installer configuration.')
    return names.pop()


class Installer:
    def __init__(self, root, sdk, config, runner=command, signer=sign, verifier=verify, checker=print):
        self.root = root
        self.cli = sdk / 'tools/ide/bin/tizen'
        self.sdb = sdk / 'tools/sdb'
        self.config = config
        self.runner = runner
        self.signer = signer
        self.verifier = verifier
        self.say = checker
        self.local = root / '.local'
        self.journal = self.local / 'rc2-state.json'
        self.record = read_local(self.journal)

    def run(self, tool, options, label, timeout=30):
        return self.runner([tool, *options], timeout, label)

    def checkpoint(self, state, **fields):
        self.record.update(fields, status=state)
        write_local(self.journal, self.record)

    def target(self, reconnect=False):
        prior = self.config.get('serial') or self.record.get('serial')
        devices = connected_devices(self.run(self.sdb, ['devices'], 'SDB device discovery'))
        if prior:
            selected = [device for device in devices if device[0] == prior]
        elif len(devices) == 1:
            selected = devices
        else:
            selected = []
        if len(selected) == 1 and selected[0][1] == 'unauthorized':
            raise InstallError('SDB target is not authorised. Check the existing Device Manager permission.')
        serial = selected[0][0] if selected else prior
        if not serial or not selected and not (prior and reconnect):
            raise InstallError('No unambiguous SDB target. Connect exactly one intended TV or record its serial locally.')
        try:
            if not selected or selected[0][1] != 'device':
                raise InstallError('The SDB target is offline.')
            info = self.run(self.sdb, ['-s', serial, 'capability'], 'SDB capability query', 12)
        except InstallError:
            if not reconnect or not local_endpoint(serial):
                raise InstallError('SDB is offline or stale. Retry with --reconnect for a known private network target.') from None
            self.run(self.sdb, ['connect', serial], 'Bounded SDB reconnect', 15)
            devices = connected_devices(self.run(self.sdb, ['devices'], 'SDB device discovery'))
            if [device for device in devices if device[0] == serial] != [(serial, 'device')]:
                raise InstallError('The single reconnect did not establish a usable target.')
            info = self.run(self.sdb, ['-s', serial, 'capability'], 'SDB capability query', 12)
        self.say(target_evidence(info, serial, self.config))
        return serial

    def inventory(self, serial):
        raw = self.run(self.sdb, ['-s', serial, 'shell', '0', 'applist'], 'Read-only TV application inventory', 15)
        if not installed_apps(raw):
            raise InstallError('The SDK could not establish installed application identities. No installation was attempted.')
        return raw

    def profile(self):
        profile = os.environ.get('STEVIE_TIZEN_PROFILE') or self.config.get('profile')
        raw = self.run(self.cli, ['security-profiles', 'list'], 'Tizen signing-profile discovery')
        found = re.findall(r'(?im)^\s*(?:\*\s*)?(?:active\s+)?profile\s*(?:name)?\s*[:=]\s*(.+?)\s*$', raw)
        table = False
        for line in raw.splitlines():
            value = line.strip()
            if value == 'Name':
                table = True
            elif table and value and not set(value) <= {'=', '-'}:
                if re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9 _.()-]{0,79}', value):
                    found.append(value)
        found = list(dict.fromkeys(name.strip(' []\'"') for name in found))
        if not profile and len(found) == 1:
            profile = found[0]
        if not isinstance(profile, str) or not profile.strip() or profile.startswith('-') or any(ord(ch) < 32 for ch in profile):
            raise InstallError('No unambiguous signing profile. Set STEVIE_TIZEN_PROFILE to the existing Samsung profile name.')
        if not re.search(r'(?<![\w.-])' + re.escape(profile) + r'(?![\w.-])', raw):
            raise InstallError('The selected signing profile was not listed by the installed SDK.')
        return profile

    def sdk_syntax(self):
        for name, flags in [('install', ('-s', '-n')), ('run', ('-s', '-p')), ('package', ('-t', '-s'))]:
            try:
                help_text = self.run(self.cli, [name, '--help'], 'Local Tizen CLI help')
            except InstallError:
                help_text = self.run(self.cli, ['help', name], 'Local Tizen CLI help')
            if not all(re.search(r'(?<![\w-])' + option + r'(?![\w-])', help_text) for option in flags):
                raise InstallError('The local SDK help does not report the required syntax. No install was attempted.')

    def identity(self, workspace, fallback):
        identity = self.record.get('identity')
        if not identity and self.config.get('candidate_identity'):
            identity = self.config['candidate_identity']
        if not identity:
            listing = self.run(self.cli, ['list', 'web-project'], 'Installed TV template discovery')
            profiles = set(re.findall(r'\btv-samsung(?:-\d+(?:\.\d+)?)?\b', listing))
            candidates = sorted((value for value in profiles if value != 'tv-samsung' and
                                 int(value.split('-')[-1].split('.')[0]) <= 9),
                                key=lambda value: tuple(int(part) for part in value.split('-')[-1].split('.')), reverse=True)
            profile = self.config.get('sdk_profile') or (candidates[0] if candidates else 'tv-samsung')
            template = self.config.get('sdk_template') or 'BasicEmptyProject'
            if (not isinstance(profile, str) or profile not in profiles or not isinstance(template, str) or
                    not re.fullmatch(r'[A-Za-z0-9_-]{1,80}', template) or template not in listing):
                raise InstallError('Could not identify an installed Samsung TV Web template. Set sdk_profile and sdk_template from the local SDK listing.')
            self.run(self.cli, ['create', 'web-project', '-p', profile, '-t', template, '-n', 'StevieTVOS',
                                '--', str(workspace)], 'SDK independent identity generation')
            manifests = list(workspace.rglob('config.xml'))
            if len(manifests) != 1:
                raise InstallError('The SDK could not return one TV Web manifest. Select the installed TV template in Device Manager.')
            identity = manifest_identity(manifests[0].read_bytes())
        if not isinstance(identity, dict):
            raise InstallError('The independent identity is malformed.')
        validate_identity(identity)
        if identity['package_id'] in (LEGACY_APP.split('.')[0], fallback.split('.')[0]):
            raise InstallError('The candidate cannot use the installed CleanFrame identity.')
        return identity

    def collision(self, raw, serial, identity):
        package = identity['package_id'] + '.'
        matches = {app for app in installed_apps(raw) if app.startswith(package)}
        if matches and not (matches == {identity['app_id']} and self.record.get('identity') == identity and
                            self.record.get('serial') == serial and self.record.get('author') and self.record.get('managed')):
            raise InstallError('The candidate identity collides with an unverified installed package. No replacement was attempted.')

    def launch(self, serial, app_id):
        output = self.run(self.cli, ['run', '-s', serial, '-p', app_id], 'Tizen application launch')
        if re.search(r'\b(fail(?:ed|ure)?|error|not found)\b', output, re.I) or not re.search(
                r'\b(success\w*|launched|running|started)\b', output, re.I):
            raise InstallError('The CLI did not confirm launch. Use the installed fallback or verify visually.')

    def execute(self, action, reconnect, consent, crypto):
        serial = self.target(reconnect)
        inventory = self.inventory(serial)
        fallback = fallback_id(inventory, self.config.get('fallback_app_id'))
        self.say('The independent CleanFrame fallback is present.')
        if action == 'diagnose':
            return
        if action == 'rollback':
            if not consent('Launch installed CleanFrame without removing or replacing anything.', 'ROLLBACK'):
                return
            if self.target() != serial:
                raise InstallError('The SDB target changed while rollback approval was pending.')
            if fallback not in installed_apps(self.inventory(serial)):
                raise InstallError('CleanFrame fallback is no longer in the installed-app inventory.')
            self.launch(serial, fallback)
            self.say('SDK reported the fallback launch. Check the TV screen.')
            return
        self.sdk_syntax()
        profile = self.profile()
        if shutil.disk_usage(self.local).free < 256 * 1024 * 1024:
            raise InstallError('At least 256 MiB of local staging space is required.')
        with tempfile.TemporaryDirectory(prefix='rc2-stage-', dir=self.local) as temporary:
            work = Path(temporary)
            identity = self.identity(work, fallback)
            self.collision(inventory, serial, identity)
            if not self.record.get('identity'):
                self.checkpoint('identity-created', identity=identity, serial=serial, managed=False)
            unsigned = work / 'StevieTVOS.wgt'
            origin = self.config.get('bridge_origin')
            if origin is not None:
                validate_bridge_origin(origin)
            write_widget_archive(unsigned, root=self.root, identity=identity, include_private=False, bridge_origin=origin)
            digest = hashlib.sha256(unsigned.read_bytes()).hexdigest()
            if (identity['app_id'] in installed_apps(inventory) and self.record.get('unsigned_sha256') == digest and
                    self.record.get('status') == 'ready'):
                self.say('This candidate has already been installed and launched by this workflow.')
                return
            signed_directory = work / 'signed'
            signed_directory.mkdir()
            password_file = self.config.get('password_file')
            password = read_password(Path(password_file).expanduser(), root=self.root) if password_file else None
            if self.signer([str(self.cli), 'package', '-t', 'wgt', '-s', profile, '-o',
                            str(signed_directory), '--', str(unsigned)], password):
                raise InstallError('Samsung signing did not complete. Check the existing profile and certificate validity.')
            staged = signed_directory / unsigned.name
            author = self.verifier(staged, identity, *crypto)
            if self.record.get('identity') == identity and self.record.get('author') and self.record['author'] != author:
                raise InstallError('The installed candidate’s recorded author certificate does not match this build.')
            preserved = self.local / 'rc2-widgets'
            if preserved.is_symlink():
                raise InstallError('The owner-local widget directory cannot be a symlink.')
            preserved.mkdir(mode=0o700, exist_ok=True)
            artifact_hash = hashlib.sha256(staged.read_bytes()).hexdigest()
            artifact = preserved / ('StevieTVOS-' + artifact_hash[:20] + '.wgt')
            if artifact.is_symlink():
                raise InstallError('The preserved widget cannot be a symlink.')
            if artifact.exists():
                if hashlib.sha256(artifact.read_bytes()).hexdigest() != artifact_hash:
                    raise InstallError('The preserved widget is damaged. Move it out of the local staging directory and retry.')
            else:
                os.replace(staged, artifact)
            old_status = self.record.get('status')
            self.checkpoint('preflight', identity=identity, serial=serial, author=author,
                            unsigned_sha256=digest, widget=artifact.name, previous_status=old_status,
                            managed=bool(self.record.get('managed') and self.record.get('identity') == identity))
            self.say('Author and distributor signatures, package identity and archive digests verified locally.')
            if not consent('Confirm the TV is idle and approve installation of the independent StevieTVOS candidate.', 'INSTALL'):
                self.say('Installation cancelled. The staged package was kept locally.')
                return
            if self.target() != serial:
                raise InstallError('The SDB target changed while approval was pending.')
            raw = self.inventory(serial)
            if fallback_id(raw, fallback) != fallback:
                raise InstallError('The CleanFrame fallback changed while approval was pending.')
            self.collision(raw, serial, identity)
            if artifact.is_symlink() or hashlib.sha256(artifact.read_bytes()).hexdigest() != artifact_hash:
                raise InstallError('The signed widget changed while approval was pending.')
            if self.verifier(artifact, identity, *crypto) != author:
                raise InstallError('The signed widget author no longer matches the approved candidate.')
            self.checkpoint('install-requested')
            result = self.run(self.cli, ['install', '-s', serial, '-n', artifact.name, '--', str(artifact.parent)],
                              'Tizen package installation', 150)
            if re.search(r'\b(fail(?:ed|ure)?|error)\b', result, re.I):
                raise InstallError('The CLI reported an installation failure. The candidate state was not assumed.')
            installed = self.inventory(serial)
            if identity['app_id'] not in installed_apps(installed) or fallback not in installed_apps(installed):
                raise InstallError('Post-install inventory did not confirm both the candidate and its CleanFrame fallback.')
            self.checkpoint('installed', managed=True)
            self.launch(serial, identity['app_id'])
            self.checkpoint('ready')
            self.say('Installed application ID and SDK launch verified. Confirm the visible screen on the TV.')


def consent(prompt, word):
    return sys.stdin.isatty() and input(prompt + ' Type ' + word + ': ') == word


def log(local, action, status):
    path = local / 'rc2-audit.jsonl'
    fd = os.open(path, os.O_CREAT | os.O_APPEND | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'a') as stream:
        if os.fstat(stream.fileno()).st_size < 32768:
            print(json.dumps({'at': datetime.now(timezone.utc).isoformat(), 'step': action, 'status': status}), file=stream)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--dry-run', action='store_true', help='Offline unsigned validation; no SDK signing or TV commands')
    mode.add_argument('--diagnose', action='store_true', help='Read-only SDK and installed fallback checks')
    mode.add_argument('--rollback', action='store_true', help='Launch the existing installed CleanFrame after explicit approval')
    parser.add_argument('--reconnect', action='store_true', help='Allow one bounded reconnect to a known private SDB network endpoint')
    args = parser.parse_args()
    if sys.version_info[:2] != (3, 12):
        raise InstallError('Use the previously installed uv Python 3.12 interpreter.')
    node = shutil.which('node')
    if not node or int(command([node, '--version'], 8, 'Node version check').strip().lstrip('v').split('.')[0]) < 22:
        raise InstallError('Node.js 22 or later is required. This installer does not install prerequisites.')
    command([sys.executable, ROOT / 'scripts/check.py'], 15, 'Source and manifest checks')
    if args.dry_run:
        with tempfile.TemporaryDirectory(prefix='stevie-dry-') as work:
            archive = Path(work) / 'StevieTVOS.wgt'
            write_widget_archive(archive, include_private=False)
            print('Offline source and unsigned package validation passed. No SDK signing or device commands were run.')
        return
    local = ROOT / '.local'
    local.mkdir(mode=0o700, exist_ok=True)
    if local.is_symlink():
        raise InstallError('Use a regular owner-local configuration directory.')
    config = read_local(local / 'signing.json')
    config.update(read_local(local / 'rc2-install.json'))
    action = 'diagnose' if args.diagnose else 'rollback' if args.rollback else 'install'
    crypto = (shutil.which('xmllint'), shutil.which('openssl'))
    if action == 'install' and not all(crypto):
        raise InstallError('The system xmllint and OpenSSL commands are required for signature verification.')
    fd = os.open(local / 'rc2.lock', os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'w') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise InstallError('Another StevieTVOS installer process is already running.') from None
        try:
            Installer(ROOT, sdk_root(config, ROOT), config).execute(action, args.reconnect, consent, crypto)
        except BaseException:
            log(local, action, 'stopped')
            raise
        log(local, action, 'complete')


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        raise SystemExit('Local workflow interrupted. Run --diagnose before attempting another install.') from None
    except (ValueError, OSError, zipfile.BadZipFile, subprocess.TimeoutExpired) as error:
        from widget_signature import SignatureError
        message = str(error) if isinstance(error, (InstallError, SignatureError)) else 'Local prerequisites or package validation failed.'
        raise SystemExit(message) from None
