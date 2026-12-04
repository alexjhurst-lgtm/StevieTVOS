"""Normalize the pinned Cleveland Museum of Art CC0 bulk export for StevieTVOS."""
import argparse
import csv
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REVISION = '53fcc39b0abb24920e605a323209c7249fe1de2e'
DIGEST = '9bd1a3cc2d627e5e0592a2aae18a058c8c8a4997e1de39459f5aa3c96eff60e1'
CDN = 'https://openaccess-cdn.clevelandart.org/'
CAP = 12000
GROUPS = {'Painting': 'Paintings', 'Drawing': 'Drawings', 'Print': 'Prints',
          'Photograph': 'Photography', 'Textile': 'Textiles'}


def clean(value, length):
    return ' '.join(value.split())[:length]


def normalize(path):
    with path.open('rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    if digest != DIGEST:
        raise ValueError('Input differs from the pinned public Git LFS object')
    csv.field_size_limit(8 * 1024 * 1024)
    counts = Counter()
    seen = set()
    rows = []
    with path.open(encoding='utf-8-sig', newline='') as stream:
        for row in csv.DictReader(stream):
            counts['examined'] += 1
            if row['share_license_status'] != 'CC0':
                continue
            counts['cc0'] += 1
            accession = row['accession_number']
            identifier = row['id']
            if not re.fullmatch(r'[A-Za-z0-9.-]{1,50}', accession) or not re.fullmatch(r'[0-9]{1,12}', identifier):
                continue
            web = accession + '/' + accession + '_web.jpg'
            if row['image_web'] != CDN + web or not row['title'].strip():
                continue
            if identifier in seen or accession in seen:
                counts['duplicates'] += 1
                continue
            seen.update([identifier, accession])
            counts['eligible_unique'] += 1
            if len(rows) >= CAP:
                continue
            category = GROUPS.get(row['type'], 'Objects')
            available_print = row['image_print'] == CDN + accession + '/' + accession + '_print.jpg'
            counts['with_print'] += int(available_print)
            rows.append([int(identifier), accession, clean(row['title'], 140), clean(row['creators'], 140),
                         clean(row['creation_date'], 45), category, int(available_print)])
    return rows, dict(counts)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    args = parser.parse_args()
    rows, counts = normalize(args.source)
    target = ROOT / 'app/assets/collections'
    target.mkdir(exist_ok=True)
    payload = ',\n'.join(json.dumps(row, ensure_ascii=True, separators=(',', ':')) for row in rows)
    (target / 'cleveland.js').write_text('/* Generated CC0 metadata by scripts/ingest-cma.py. */\n'
                                         'window.StevieCleveland = [\n' + payload + '\n];\n')
    print(json.dumps({'revision': REVISION, 'sha256': DIGEST, 'included': len(rows),
                      'licence': 'CC0-1.0', **counts,
                      'categories': dict(Counter(row[5] for row in rows))}, indent=2))


if __name__ == '__main__':
    main()
