"""Build the RC catalogue from pinned CC0 and image-level open-access exports."""
import argparse
import collections
import csv
import hashlib
import json
from pathlib import Path
import re
import unicodedata

ROOT = Path(__file__).resolve().parents[1]
SOURCES = {
    'cleveland': '9bd1a3cc2d627e5e0592a2aae18a058c8c8a4997e1de39459f5aa3c96eff60e1',
    'objects': 'dacb83b935f02fdd6a4dbd5beaadb1cbc3ab9acd3ec3d38c66dce83f57f94215',
    'images': '0b4ab66bd6a568a46ae641dd366ed3f4a9f4921ab7dc14cfa3d9928806e7827e',
}
TYPES = {'Painting': 'Paintings', 'Drawing': 'Drawings', 'Print': 'Prints', 'Photograph': 'Photography'}
THEMES = {
    'Landscapes': r'landscape|mountain|forest|lake|river|coast|sea\b|valley|sunset|waterfall|meadow|seascape|harbour|harbor',
    'Abstract': r'abstract|abstraction|cubis[tm]|color field|colour field|geometric|non.objective',
    'Architecture': r'architecture|cathedral|bridge|church|palace|street|city|building|tower|interior',
    'Botanical': r'botanical|flowers?|orchid|tulip|garden|popp(?:y|ies)|rose\b|water lil|chrysanthemum|iris\b',
}
LOW_VALUE = re.compile(r'\b(?:title page|cover sheet|blank page|colophon|printer.s mark|binding|detail only|fragment|proof before letters|frontispiece|verso|unidentified object)\b', re.I)
GOOD_URL = re.compile(r'https://api\.nga\.gov/iiif/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\Z')


def rows(path):
    with path.open('rb') as source:
        digest = hashlib.file_digest(source, 'sha256').hexdigest()
    key = 'objects' if path.name == 'objects.csv' else 'images' if path.name == 'published_images.csv' else 'cleveland'
    if digest != SOURCES[key]:
        raise ValueError(f'Invalid source digest for {key}')
    with path.open(encoding='utf-8-sig', newline='') as source:
        yield from csv.DictReader(source)


def plain(value, limit):
    return ' '.join(value.split())[:limit]


def normalize(text):
    return ''.join(c for c in unicodedata.normalize('NFKD', text.lower()) if c.isalnum())


def themed(title, name, subtype, year, kind):
    text = title + ' ' + subtype
    for theme, words in THEMES.items():
        if re.search(words, text, re.I):
            return theme
    if year >= 1945:
        return 'Modern & contemporary'
    if 1880 <= year < 1945 and re.match(r'^composition(?:\b|\s)', title, re.I):
        return 'Abstract'
    if kind == 'Painting' and year and year < 1900 and name:
        return 'Classical painting'
    return TYPES[kind]


def eligible(title, kind):
    return bool(title and kind in TYPES and not LOW_VALUE.search(title))


def number(value):
    return int(value) if re.fullmatch(r'[0-9]{1,6}', value or '') else 0


def cleveland(path):
    for entry in rows(path):
        title = plain(entry['title'], 140)
        kind = entry['type']
        accession = entry['accession_number']
        if not eligible(title, kind) or entry['share_license_status'] != 'CC0':
            continue
        if not re.fullmatch(r'[A-Za-z0-9.-]{1,45}', accession) or not entry['id'].isdigit():
            continue
        prefix = f'https://openaccess-cdn.clevelandart.org/{accession}/{accession}'
        if entry['image_web'] != prefix + '_web.jpg' or entry['image_print'] != prefix + '_print.jpg':
            continue
        artist = plain(entry['creators'], 130)
        year = number(entry['creation_date_earliest'])
        theme = themed(title, artist, entry['collection'], year, kind)
        yield [int(entry['id']), accession, title, artist, plain(entry['creation_date'], 40), TYPES[kind], 1, theme]


def nga(object_path, image_path):
    images = {}
    for image in rows(image_path):
        if image['openaccess'] != '1' or image['viewtype'] != 'primary' or not GOOD_URL.fullmatch(image['iiifurl']):
            continue
        w, h = number(image['width']), number(image['height'])
        maximum = number(image['maxpixels'])
        if min(w, h) < 1080 or max(w, h) < 1920:
            continue
        if maximum and maximum < max(w, h):
            w, h = w * maximum // max(w, h), h * maximum // max(w, h)
        if min(w, h) < 1080 or max(w, h) < 1920:
            continue
        key = image['depictstmsobjectid']
        if key not in images or images[key][1] * images[key][2] < w * h:
            images[key] = (image['iiifurl'].split('/')[-1], w, h)
    for entry in rows(object_path):
        title, kind = plain(entry['title'], 140), entry['classification']
        key = entry['objectid']
        if key not in images or not key.isdigit() or entry['accessioned'] != '1' or not eligible(title, kind):
            continue
        artist = plain(entry['attribution'], 130)
        date = entry['displaydate']
        explicit = [int(part) for part in re.findall(r'\b(?:1[3-9]|20)\d{2}\b', date)]
        year = max(explicit) if explicit else (1910 if 'early 20th century' in date else number(entry['endyear']))
        theme = themed(title, artist, entry['subclassification'], year, kind)
        asset, w, h = images[key]
        yield [int(key), asset, title, artist, plain(entry['displaydate'], 40), TYPES[kind], w, h, theme]


def ranked(records, source, limit, used):
    def score(row):
        group = row[5]
        theme = row[-1]
        quality = source == 'NGA' and min(row[6:8]) >= 2160 and max(row[6:8]) >= 3840
        return (row[0] == 74228 if source == 'CMA' else False,
                theme in ('Modern & contemporary', 'Abstract'), group == 'Paintings', theme in THEMES, quality, group == 'Photography', bool(row[3]))
    ranked_rows = sorted(records, key=score, reverse=True)
    accepted = []
    ids, assets = set(), set()
    for row in ranked_rows:
        title, creator = normalize(row[2]), normalize(row[3].split('(')[0].split(', artist')[0])
        # Shared generic titles such as “Untitled” still identify distinct works.
        identity = (title, creator, normalize(row[4])) if len(title) >= 12 and creator else None
        if row[0] in ids or row[1] in assets or identity and identity in used:
            continue
        ids.add(row[0])
        assets.add(row[1])
        if identity:
            used.add(identity)
        accepted.append(row)
        if len(accepted) >= limit:
            break
    return accepted


def write(path, global_name, records):
    text = ',\n'.join(json.dumps(row, ensure_ascii=True, separators=(',', ':')) for row in records)
    path.write_text(f'/* Curated public metadata. Regenerate with scripts/curate-release.py. */\nwindow.{global_name} = [\n{text}\n];\n')


def main():
    csv.field_size_limit(8 * 1024 * 1024)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cleveland', type=Path)
    parser.add_argument('nga_objects', type=Path)
    parser.add_argument('nga_images', type=Path)
    args = parser.parse_args()
    used = set()
    us = ranked(nga(args.nga_objects, args.nga_images), 'NGA', 7500, used)
    oh = ranked(cleveland(args.cleveland), 'CMA', 4500, used)
    directory = ROOT / 'app/assets/collections'
    write(directory / 'national-gallery.js', 'StevieNationalGallery', us)
    write(directory / 'cleveland.js', 'StevieCleveland', oh)
    source = {'NGA': len(us), 'CMA': len(oh)}
    composition = collections.Counter(row[5] for row in us + oh)
    dimensions = sum(min(row[6:8]) >= 2160 and max(row[6:8]) >= 3840 for row in us)
    print(json.dumps({'sources': source, 'composition': composition, 'minimum_4k_source_dimensions': dimensions,
                      'known_source_dimensions': len(us), 'width_or_height_unknown': len(oh),
                      'themes': collections.Counter(row[-1] for row in us + oh)}, indent=2))


if __name__ == '__main__':
    main()
