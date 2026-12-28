"""Read data fields from a fixed public snapshot, without extracting files."""
import hashlib
import json
from pathlib import Path
import re
import sys
import tarfile

SHA256 = '37d2a0619856234e0631cfb08cf77f32420cba07ad4f3b3871ea991126cc5b57'
REVISION = '9329e64694e7835d0dcff9811e22856ef6ad16f9'


def load(path, fragments=False):
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA256:
        raise ValueError(f'expected html5lib-tests {REVISION}')
    cases = []
    skipped = 0
    with tarfile.open(path, 'r:gz') as archive:
        for member in archive:
            parts = member.name.split('/')
            if not (len(parts) == 3 and parts[1] == 'tree-construction'
                    and parts[2].endswith('.dat') and member.isfile()):
                continue
            raw = archive.extractfile(member).read().decode('utf-8')
            for n, body in enumerate(re.split('(?m)^#data\n', raw)[1:], 1):
                data, marker, tail = ('\n' + body).partition('\n#errors')
                data = data[1:]
                if not marker:
                    raise ValueError(f'missing data terminator in {member.name}')
                context = tail.partition('\n#document-fragment\n')[2].split('\n', 1)[0]
                if (context and not fragments) or '\n#script-on\n' in tail:
                    skipped += 1
                    continue
                cases.append({'id': f'{parts[2]}:{n}', 'input': data, 'context': context})
    return {'skipped': skipped, 'cases': cases}


if __name__ == '__main__':
    print(json.dumps(load(Path(sys.argv[1]), '--fragments' in sys.argv)))
