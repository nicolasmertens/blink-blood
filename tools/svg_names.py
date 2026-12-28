#!/usr/bin/env python3
"""Generate Blink's HTML-to-SVG name adjustments from its name lists."""
import argparse
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]


def generate(svg):
    out = ['// Generated from Blink SVG names by tools/svg_names.py. See docs/UPSTREAM.md.',
           'namespace blink', '']
    for group, extras in [('tag', ['altGlyph', 'altGlyphDef', 'altGlyphItem', 'glyphRef']),
                          ('attribute', ['viewTarget'])]:
        content = (svg / f'svg_{group}_names.json5').read_text().split('data: [', 1)[1]
        names = re.findall(r'^\s+(?:name: )?"([a-zA-Z0-9-]+)"', content, re.M)
        names = sorted({n for n in names + extras if n.lower() != n})
        out += [f'priv fn svg_{group}(lower: str) -> str {{', '    match lower {']
        out.extend(f'        "{n.lower()}" => "{n}"' for n in names)
        out += ['        _ => lower.clone()', '    }', '}', '']
    return '\n'.join(out)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('svg', type=Path)
    p.add_argument('--check', action='store_true')
    args = p.parse_args()
    file = ROOT / 'lib/svg_names.blood'
    code = generate(args.svg)
    if args.check:
        if code != file.read_text():
            raise SystemExit('generated name maps differ')
    else:
        file.write_text(code)
