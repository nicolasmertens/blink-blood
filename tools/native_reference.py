#!/usr/bin/env python3
"""Stage two pinned Blink C++ files with a small, test-only platform adapter."""
import argparse
import csv
from pathlib import Path
from upstream import CORE, ROOT, verify


def table(csv_path):
    entries = []
    offsets = [0] * 124
    names = ''
    for name, codes in sorted(csv.reader(csv_path.read_text().splitlines())):
        one, *other = [int(x[2:], 16) for x in codes.split()]
        entries.append('    {%d, %d, %d, %d},' % (one, other[0] if other else 0, len(names), len(name)))
        offsets[ord(name[0]) + 1] += 1
        names += name
    for i in range(1, len(offsets)):
        offsets[i] += offsets[i-1]
    return '\n'.join(['namespace blink {',
        'constexpr LChar kNames[] = "' + names + '";',
        'constexpr HTMLEntityTableEntry kTable[] = {', *entries, '};',
        'constexpr uint16_t kFirst[] = {' + ','.join(map(str, offsets)) + '};',
        '}  // namespace blink', ''])


def stage(sources, target):
    verify(sources)
    src = sources / CORE / 'html/parser'
    target.mkdir(parents=True, exist_ok=True)
    for output, files in [('declarations', ['html_entity_table.h', 'html_entity_search.h', 'html_entity_parser.h']),
                          ('definitions', ['html_entity_search.cc', 'html_entity_parser.cc'])]:
        pieces = []
        for f in files:
            text = (src / f).read_text()
            # Preserve the original license and the complete blink namespace.
            # Remove only dependency includes and surrounding header guards.
            start = text.index('namespace blink {')
            end = text.index('}  // namespace blink', start) + len('}  // namespace blink')
            pieces.append(text[:text.index('*/')+2] + '\n' + text[start:end] + '\n')
        (target / (output + '.inc')).write_text('\n'.join(pieces))
    (target / 'table.inc').write_text(table(src / 'html_entity_names.csv'))


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--sources', type=Path, default=ROOT / 'build/upstream')
    stage(p.parse_args().sources, ROOT / 'build/native')
