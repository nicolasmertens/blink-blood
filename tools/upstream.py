#!/usr/bin/env python3
"""Verify the exact public inputs, optionally fetching missing files."""
import argparse
import hashlib
from pathlib import Path, PurePosixPath
import re
from urllib.request import urlopen

from entities import generate as generate_entities
from svg_names import generate as generate_svg

ROOT = Path(__file__).resolve().parents[1]
REVISION = '0cefb18236a23db1ebb6b2bc040fbbaf8cbe759e'
BASE = 'https://raw.githubusercontent.com/chromium/chromium/' + REVISION + '/'
CORE = 'third_party/blink/renderer/core'
CORPUS = 'https://codeload.github.com/html5lib/html5lib-tests/tar.gz/9329e64694e7835d0dcff9811e22856ef6ad16f9'
CORPUS_DIGEST = '37d2a0619856234e0631cfb08cf77f32420cba07ad4f3b3871ea991126cc5b57'


def verify_file(path, digest, url, fetch):
    existing = path.is_file()
    if not existing and not fetch:
        raise FileNotFoundError(f'{path} is missing, pass --fetch to retrieve it')
    if existing:
        data = path.read_bytes()
    else:
        with urlopen(url, timeout=45) as response:
            data = response.read(4 * 1024 * 1024)
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f'unexpected content for {path.name}')
    if not existing:
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open('xb') as f:
            f.write(data)
    return data


def inputs(manifest='docs/chromium.sha256'):
    for line in (ROOT / manifest).read_text().splitlines():
        digest, name = line.split('  ')
        path = PurePosixPath(name)
        if path.is_absolute() or '..' in path.parts or not re.fullmatch(r'[A-Za-z0-9._/-]+', name):
            raise ValueError('invalid manifest path')
        yield name, digest


def verify(sources, fetch=False):
    notices = (ROOT / 'licenses/Blink.txt').read_text()
    n = 0
    for name, digest in inputs():
        data = verify_file(sources / name, digest, BASE + name, fetch)
        if name == 'LICENSE' and data != (ROOT / 'licenses/Chromium.txt').read_bytes():
            raise ValueError('Chromium license differs')
        if data.startswith(b'/*'):
            header = data.split(b'*/', 1)[0].decode() + '*/'
            if header not in notices or Path(name).name not in notices:
                raise ValueError('missing notice for ' + name)
        n += 1
    core = sources / CORE
    if generate_entities(core / 'html/parser/html_entity_names.csv') != (ROOT / 'lib/entity_table.blood').read_text():
        raise ValueError('stale entity table')
    if generate_svg(core / 'svg') != (ROOT / 'lib/svg_names.blood').read_text():
        raise ValueError('stale SVG mappings')
    return n


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sources', type=Path, default=ROOT / 'build/upstream')
    parser.add_argument('--fetch', action='store_true', help='download missing pinned public inputs')
    parser.add_argument('--corpus', type=Path, help='also verify the public tree-construction archive')
    parser.add_argument('--wpt', action='store_true', help='include the Chromium tree-construction data')
    args = parser.parse_args()
    print('Verified', verify(args.sources, args.fetch), 'Chromium sources and generated tables')
    if args.corpus:
        verify_file(args.corpus, CORPUS_DIGEST, CORPUS, args.fetch)
        print('Verified the html5lib-tests archive')

    if args.wpt:
        for manifest in ['docs/wpt.sha256', 'docs/text.sha256']:
            for name, sha in inputs(manifest):
                verify_file(args.sources / name, sha, BASE + name, args.fetch)
        print('Verified the WPT inputs')
