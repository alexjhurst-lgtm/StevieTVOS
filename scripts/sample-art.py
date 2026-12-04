"""Sample source availability and delivered JPEG dimensions without storing images."""
import argparse
import collections
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import json
from pathlib import Path
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('native_art', Path(__file__).with_name('native-art.py'))
NATIVE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(NATIVE)


def sample(entry):
    source, row = entry
    accession = row[1]
    if source == 'NGA':
        base = f'https://api.nga.gov/iiif/{accession}/full/'
        URLs = [base + '!640,420/0/default.jpg', base + '!3840,3840/0/default.jpg']
    else:
        base = f'https://openaccess-cdn.clevelandart.org/{accession}/{accession}'
        URLs = [base + '_web.jpg', base + '_print.jpg']
    result = {'source': source, 'id': row[0]}
    for kind, url in zip(('preview', 'large'), URLs):
        request = urllib.request.Request(url, headers={
            'User-Agent': 'StevieTVOS/1.0 (public image metadata sample)',
            'Origin': 'null', 'Range': 'bytes=0-262143'})
        try:
            with urllib.request.urlopen(request, timeout=12) as response:
                data = response.read(262144)
                size = NATIVE.dimensions(data, complete=False)
                result[kind] = {'status': response.status, 'width': size[0], 'height': size[1],
                                'cors': response.headers.get('Access-Control-Allow-Origin')}
        except urllib.error.HTTPError as error:
            result[kind] = {'status': error.code}
        except (OSError, ValueError):
            result[kind] = {'status': 'unverified'}
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--per-source', type=int, default=12, choices=range(1, 25))
    parser.add_argument('--json', type=Path)
    args = parser.parse_args()
    entries = []
    for source, name in [('CMA', 'cleveland'), ('NGA', 'national-gallery')]:
        path = ROOT / f'app/assets/collections/{name}.js'
        rows = json.loads(path.read_text().split('=', 1)[1].strip().rstrip(';'))
        entries.extend((source, rows[index * len(rows) // args.per_source]) for index in range(args.per_source))
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(sample, entries))
    for source in ('CMA', 'NGA'):
        group = [row for row in results if row['source'] == source]
        counts = collections.Counter()
        for row in group:
            counts['sample'] += 1
            for kind in ('preview', 'large'):
                image = row[kind]
                if 'width' in image:
                    counts[kind + '_decoded_header'] += 1
                    counts[kind + '_cors'] += int(image['cors'] == '*')
                    counts[kind + '_4k_dimensions'] += int(min(image['width'], image['height']) >= 2160 and
                                                           max(image['width'], image['height']) >= 3840)
                else:
                    counts[kind + '_' + str(image['status'])] += 1
        print(source, dict(counts))
    if args.json:
        args.json.write_text(json.dumps(results, indent=2) + '\n')


if __name__ == '__main__':
    main()
