"""Local, owner-operated StevieTVOS release preflight, signing, install and recovery."""
import argparse
import datetime
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import zipfile

from local_config import ROOT, load_settings
from private_files import check_signed_widget

CANDIDATE = ROOT / 'dist/CleanFrame.wgt'
LEGACY = 'nClrkHome1'


def preflight(settings, fallback):
    package = settings['identity']['package_id']
    if package in {LEGACY, fallback}:
        raise ValueError('Configure a separate SDK-generated StevieTVOS identity before signing or installation.')
    sdk = settings['sdk_path']
    tizen = sdk / 'tools/ide/bin/tizen'
    if not tizen.is_file() or not os.access(tizen, os.X_OK):
        raise ValueError('The configured SDK does not contain an executable Tizen CLI.')
    return tizen


def operator(message, expected):
    if not sys.stdin.isatty() or input(message + f' Type {expected}: ') != expected:
        raise ValueError('Operation cancelled before any device change.')


def evidence(step, result):
    location = ROOT / '.local'
    location.mkdir(mode=0o700, exist_ok=True)
    path = location / 'release-audit.jsonl'
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_APPEND | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'a') as stream:
        if os.fstat(stream.fileno()).st_size < 65536:
            json.dump({'at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                       'step': step, 'result': result}, stream)
            stream.write('\n')


def run(command, timeout=90):
    result = subprocess.run(command, cwd=ROOT, capture_output=True, timeout=timeout)
    if result.returncode != 0:
        raise ValueError('The local command failed. Use Device Manager to inspect the target without changing startup settings.')


def device_settings():
    document = json.loads((ROOT / '.local/release-device.json').read_text())
    target = document.get('target', '')
    fallback = document.get('fallback_package_id', '')
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,79}', target) or not re.fullmatch(r'[A-Za-z0-9]{10}', fallback):
        raise ValueError('Set target and fallback_package_id in the ignored local release-device configuration.')
    return target, fallback


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', nargs='?', default='preflight', choices=['preflight', 'sign', 'deploy', 'diagnose', 'rollback'])
    parser.add_argument('--previous-widget', type=Path, help='Optional known-good StevieTVOS package with the same identity')
    args = parser.parse_args()
    location = ROOT / '.local'
    location.mkdir(mode=0o700, exist_ok=True)
    fd = os.open(location / 'release.lock', os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        try:
            execute(args)
        except Exception:
            evidence(args.action, 'failed or cancelled')
            raise
        evidence(args.action, 'success')


def execute(args):
    settings = load_settings()
    target, fallback = device_settings() if args.action in ('deploy', 'diagnose', 'rollback') else (None, LEGACY)
    cli = preflight(settings, fallback)
    identity = settings['identity']
    print('Local SDK and independent application identity verified.')
    if args.action == 'preflight':
        run([sys.executable, str(ROOT / 'scripts/check.py')])
        return
    if args.action == 'diagnose':
        run([str(cli), 'list', 'device'])
        print('SDK device listing succeeded. Confirm the selected serial in Device Manager.')
        return
    if args.action == 'sign':
        operator('Sign the candidate using the configured local profile.', 'SIGN')
        run([sys.executable, str(ROOT / 'scripts/package.py')])
        check_signed_widget(CANDIDATE, identity)
        print('Signed package validated. No device command was invoked.')
        return
    widget = CANDIDATE if args.action == 'deploy' else args.previous_widget
    if widget:
        widget = widget.resolve()
        check_signed_widget(widget, identity)
    operator('Confirm the selected TV is idle and you are ready to ' + args.action + '.', args.action.upper())
    if widget:
        run([str(cli), 'install', '-n', widget.name, '-t', target, '--', str(widget.parent)], 180)
        print('Tizen CLI installation returned success.')
    package = identity['package_id'] if widget else fallback
    run([str(cli), 'run', '-p', package, '-t', target])
    print('Tizen CLI launch returned success. Confirm the application visually on the TV.')


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, subprocess.TimeoutExpired, zipfile.BadZipFile):
        error = sys.exc_info()[1]
        raise SystemExit(str(error) if isinstance(error, ValueError) else 'Local configuration or SDK operation failed.') from None
