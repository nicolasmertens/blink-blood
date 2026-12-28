"""Extract the tokenizer inputs and expected tokens, expanding initial states."""
import hashlib
import json
from pathlib import Path
import re
import sys
import tarfile
from corpus import SHA256

STATES = {'Data state': 'data', 'RCDATA state': 'rcdata', 'RAWTEXT state': 'rawtext',
          'PLAINTEXT state': 'plaintext', 'CDATA section state': 'cdata', 'Script data state': 'script'}


def unescape(value):
    if isinstance(value, str):
        return re.sub(r'\\u([a-fA-F0-9]{4})', lambda m: chr(int(m[1], 16)), value)
    if isinstance(value, list):
        return [unescape(x) for x in value]
    if isinstance(value, dict):
        return {unescape(k): unescape(v) for k, v in value.items()}
    return value


def cases(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA256:
        raise ValueError('wrong html5lib-tests archive')
    rows = []
    skipped = 0
    with tarfile.open(path, 'r:gz') as archive:
        for member in archive:
            parts = member.name.split('/')
            if len(parts) != 3 or parts[1] != 'tokenizer' or not parts[2].endswith('.test'):
                continue
            data = json.load(archive.extractfile(member))
            for n, case in enumerate(data.get('tests', []), 1):
                if case.get('doubleEscaped'):
                    case = unescape(case)
                for state in case.get('initialStates', ['Data state']):
                    if any(0xd800 <= ord(c) <= 0xdfff for c in case['input']):
                        skipped += 1
                        continue
                    rows.append({'id': f'{parts[2]}:{n}', 'input': case['input'],
                                 'last': case.get('lastStartTag', ''), 'state': STATES[state],
                                 'expected': case['output']})
    return dict(cases=rows, skipped=skipped)


if __name__ == '__main__':
    print(json.dumps(cases(Path(sys.argv[1]))))
