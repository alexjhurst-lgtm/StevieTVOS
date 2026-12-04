"""Owner-operated Samsung Art API workflow. Never enters Art Mode or schedules TV writes."""
import argparse
import fcntl
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
from importlib.metadata import version as installed_version
import signal

from local_config import ROOT

API_VERSION = '5.0.1.0'
LIBRARY_VERSION = '3.0.7'
IDENTIFIER = re.compile(r'[A-Za-z0-9_-]{1,64}\Z')
JPEG_LIMIT = 12 * 1024 * 1024


class ArtError(ValueError):
    pass


def operation_timeout(_signal, _frame):
    raise TimeoutError()


def identifier(value):
    if not isinstance(value, str) or not IDENTIFIER.fullmatch(value):
        raise ArtError('The TV did not supply a recognized artwork or matte identifier.')
    return value


def current_id(transport):
    return identifier(transport.get_current().get('content_id'))


def catalogue(transport):
    items = transport.available()
    if not isinstance(items, list):
        raise ArtError('Could not validate the Art Mode catalogue.')
    return [item for item in items if isinstance(item, dict) and IDENTIFIER.fullmatch(str(item.get('content_id', '')))]


def matte_ids(payload):
    values = set()
    for entry in payload.get('matte_types', []):
        if isinstance(entry, str) and IDENTIFIER.fullmatch(entry):
            values.add(entry)
        if isinstance(entry, dict):
            name = entry.get('matte_id') or entry.get('matte_type') or entry.get('id')
            if isinstance(name, str) and IDENTIFIER.fullmatch(name):
                values.add(name)
    return sorted(values)


def require_foreground(transport, confirmation):
    if confirmation != 'ART MODE' or transport.get_artmode() != 'on':
        raise ArtError('Artwork changes require positive foreground Art Mode status and physical confirmation.')


def select(transport, artwork, confirmation):
    artwork = identifier(artwork)
    if not any(item['content_id'] == artwork for item in catalogue(transport)):
        raise ArtError('Select an existing artwork from the current TV catalogue.')
    require_foreground(transport, confirmation)
    transport.select_image(artwork, show=True)
    if transport.get_artmode() != 'on' or current_id(transport) != artwork:
        raise ArtError('The selected artwork could not be verified. Reconcile on the TV before retrying.')
    return artwork


def apply_matte(transport, artwork, matte, confirmation):
    artwork, matte = identifier(artwork), identifier(matte)
    reported = matte_ids(transport.get_matte_list())
    if matte not in reported and matte != 'none':
        raise ArtError('The matte was not recognized in the TV matte catalogue.')
    if current_id(transport) != artwork:
        raise ArtError('Apply a matte only to the current artwork after a verified selection.')
    require_foreground(transport, confirmation)
    transport.change_matte(artwork, matte_id=matte)
    result = transport.get_current()
    return transport.get_artmode() == 'on' and result.get('content_id') == artwork and result.get('matte_id') == matte


def dimensions(data, complete=True):
    if not data.startswith(b'\xff\xd8') or complete and not data.endswith(b'\xff\xd9'):
        raise ArtError('Choose a complete JPEG from a trusted source.')
    markers = {192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207}
    position = 2
    while position + 4 < len(data):
        if data[position] != 255:
            break
        position += 1
        while position < len(data) and data[position] == 255:
            position += 1
        if position + 3 >= len(data):
            break
        marker = data[position]
        if marker in (218, 217):
            break
        size = int.from_bytes(data[position + 1:position + 3], 'big')
        if size < 2 or position + size >= len(data):
            break
        if marker in markers and size >= 8:
            return (int.from_bytes(data[position + 6:position + 8], 'big'),
                    int.from_bytes(data[position + 4:position + 6], 'big'))
        position += 1 + size
    raise ArtError('Could not validate JPEG dimensions.')


def upload(transport, data, records, persist, confirmation):
    if not 0 < len(data) <= JPEG_LIMIT:
        raise ArtError('Artwork uploads are limited to 12 MiB.')
    width, height = dimensions(data)
    if not 0 < width <= 4096 or not 0 < height <= 4096:
        raise ArtError('Use a JPEG at most 4096 pixels on either edge.')
    digest = hashlib.sha256(data).hexdigest()
    record = records.get(digest)
    if record:
        if record['status'] == 'verified':
            if any(item['content_id'] == record['artwork'] for item in catalogue(transport)):
                return record['artwork']
        raise ArtError('An earlier upload has an uncertain state. Reconcile the local journal with the TV before another upload.')
    if any(entry.get('status') == 'pending' for entry in records.values()):
        raise ArtError('An earlier upload is unresolved. Reconcile the local journal with the TV first.')
    if len(records) >= 128:
        raise ArtError('Upload journal is full. Reconcile its records before additional uploads.')
    existing = {item['content_id'] for item in catalogue(transport)}
    require_foreground(transport, confirmation)
    if len(existing) > 2048:
        raise ArtError('The catalogue exceeds the bounded reconciliation journal.')
    records[digest] = {'status': 'pending', 'before': sorted(existing)}
    persist(records)
    artwork = identifier(transport.upload(data, file_type='jpg'))
    if artwork in existing or not any(item['content_id'] == artwork for item in catalogue(transport)):
        raise ArtError('Upload receipt could not be reconciled with a new catalogue entry.')
    records[digest] = {'status': 'verified', 'artwork': artwork}
    persist(records)
    return artwork


def reconcile(transport, records, observed, persist, confirmation):
    if confirmation != 'RECONCILE':
        raise ArtError('Reconciliation requires the owner’s review of the TV catalogue.')
    pending = [(digest, item) for digest, item in records.items() if item.get('status') == 'pending']
    if len(pending) != 1 or not isinstance(pending[0][1].get('before'), list):
        raise ArtError('The local journal does not provide one reconcilable upload baseline.')
    digest, previous = pending[0]
    observed = identifier(observed)
    current = {item['content_id'] for item in catalogue(transport)}
    if current - set(previous['before']) != {observed}:
        raise ArtError('The catalogue change is ambiguous. Do not retry or delete artwork automatically.')
    records[digest] = {'status': 'verified', 'artwork': observed, 'reconciled': True}
    persist(records)
    return observed


def journal(path):
    def persist(data):
        temp = path.with_suffix('.tmp')
        descriptor = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | os.O_NOFOLLOW, 0o600)
        with os.fdopen(descriptor, 'w') as stream:
            json.dump(data, stream, indent=2)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp, path)
    return persist


def client():
    from samsungtvws import SamsungTVWS
    if installed_version('samsungtvws') != LIBRARY_VERSION:
        raise ArtError(f'Install and audit samsungtvws=={LIBRARY_VERSION} in a local virtual environment.')
    host = ipaddress.IPv4Address(os.environ.get('STEVIE_ART_HOST', ''))
    if not any(host in ipaddress.IPv4Network(network) for network in ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16')):
        raise ArtError('Configure a private local TV address in STEVIE_ART_HOST.')
    token = os.environ.get('STEVIE_ART_TOKEN', '')
    if not re.fullmatch(r'[0-9A-Za-z_-]{1,100}', token):
        raise ArtError('Provide the existing owner-approved Art API token through the local environment.')
    return SamsungTVWS(host=str(host), token=token, port=8002, timeout=5, name='StevieTVOS').art()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('operation', choices=['status', 'catalogue', 'mattes', 'select', 'matte', 'upload', 'reconcile'])
    parser.add_argument('argument', nargs='?')
    parser.add_argument('--matte-id')
    args = parser.parse_args()
    changing = args.operation in {'select', 'matte', 'upload'}
    if not os.isatty(0):
        raise ArtError('Run this tool interactively on the owner’s local computer.')
    answer = input('Confirm the TV is visibly in Art Mode with no playback. Type ART MODE: ') if changing else ''
    if changing and answer != 'ART MODE':
        raise ArtError('No artwork change was attempted.')
    directory = ROOT / '.local'
    directory.mkdir(mode=0o700, exist_ok=True)
    lock = os.open(directory / 'art-upload.lock', os.O_CREAT | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    with os.fdopen(lock, 'w') as handle:
        fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        transport = client()
        signal.signal(signal.SIGALRM, operation_timeout)
        signal.alarm(35)
        try:
            if transport.get_api_version() != API_VERSION:
                raise ArtError('This release has an Art API gate for 5.0.1.0.')
            if args.operation == 'status':
                status = transport.get_artmode()
                print(json.dumps({'artMode': status == 'on', 'artwork': current_id(transport) if status == 'on' else None}))
            elif args.operation == 'catalogue':
                print(json.dumps([item['content_id'] for item in catalogue(transport)]))
            elif args.operation == 'mattes':
                print(json.dumps(matte_ids(transport.get_matte_list())))
            elif args.operation == 'select':
                print('Selection readback matched:', select(transport, args.argument, answer))
            elif args.operation == 'matte':
                if not apply_matte(transport, args.argument, args.matte_id, answer):
                    raise ArtError('The TV did not confirm this matte in readback. Inspect the screen before retrying.')
                print('Matte readback matched.')
            else:
                path = directory / 'art-upload-journal.json'
                if path.is_symlink():
                    raise ArtError('Upload journal must be a regular local file.')
                records = json.loads(path.read_text()) if path.exists() else {}
                if args.operation == 'reconcile':
                    approval = input('Verify the one new artwork visually and type RECONCILE: ')
                    print('Local upload journal reconciled:', reconcile(transport, records, args.argument, journal(path), approval))
                else:
                    if not args.argument:
                        raise ArtError('Supply an authorised local JPEG file.')
                    with Path(args.argument).open('rb') as source:
                        data = source.read(JPEG_LIMIT + 1)
                    print('Upload confirmed in catalogue:', upload(transport, data, records, journal(path), answer))
        finally:
            signal.alarm(0)
            transport.close()


if __name__ == '__main__':
    try:
        main()
    except (ValueError, ImportError, OSError) as error:
        message = str(error) if isinstance(error, ArtError) else (
            'Local Art API setup or connection failed. Review local configuration and any pending upload journal before retrying.')
        raise SystemExit(message) from None
    except Exception:
        raise SystemExit('Art API operation unavailable or unconfirmed. Inspect the TV and reconcile any pending journal before retrying.') from None
