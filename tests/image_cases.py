"""Extract vectors from the exact Chromium test source, never executing it."""
import ast
import hashlib
import json
from pathlib import Path
import re
import sys

DIGEST = '0e8dd21d0e93e85a054f8745c46aa47e0b64a1762669b7a9d214f7c63a06e56a'


def cases(path):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError('html_srcset_parser_test.cc is not the pinned revision')
    text = data.decode()
    groups = text.split('testing::ValuesIn(std::vector<SrcsetParserTestCase>{')[1:]
    if len(groups) != 2:
        raise ValueError('unexpected parameterized groups')
    results = []
    for group, body in enumerate(groups):
        body = body.split('}));', 1)[0].replace('std::numeric_limits<float>::infinity()', 'None')
        for row in re.findall(r'\{([^{}]+)\}', body):
            dpr, width, src, value, url, density, resource_width = ast.literal_eval('(' + row + ')')
            request = dict(op='srcset', input=value, src=src, dpr=dpr, width=width, legacy=bool(group))
            results.append((request, dict(url=url, density=density, width=resource_width)))

    boxes = text.split('} test_cases[] = {', 1)[1].split('};', 1)[0]
    for box, ratio, value, density in re.findall(r'\{\{([^}]+)\}, ([^,]+), "([^"]+)", ([\d.]+)\}', boxes):
        parts = box.split(', ')
        request = dict(op='srcset', input=value, width=float(parts[0]))
        if len(parts) == 3:
            request['height'] = float(parts[1])
            request['fit'] = parts[2].split('::k')[-1].lower().replace('scaledown', 'scale-down')
        if ratio != 'std::nullopt':
            request['ratio'] = float(ratio)
        results.append((request, dict(density=float(density))))
    return results


if __name__ == '__main__':
    print(json.dumps(cases(Path(sys.argv[1]))))
