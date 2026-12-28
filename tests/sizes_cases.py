"""Extract literal sizing vectors from two pinned Blink source files."""
import ast
import hashlib
import json
from pathlib import Path
import re
import sys

DIGESTS = {
    'sizes_attribute_parser_test.cc': '6c1c7283a0fbad82274cb93f9f8b7f236f7d05542e51b3d021500a74cd121fae',
    'sizes_math_function_parser_test.cc': '69ee31d0e7b8c403de812473ceffad66fc53fac1596becdde0a8d860b14b2cf9'
}


def read(root, name):
    buf = (root / name).read_bytes()
    if hashlib.sha256(buf).hexdigest() != DIGESTS[name]:
        raise ValueError(f'not the pinned {name}')
    return re.sub(r'//[^\n]*', '', buf.decode())


def vectors(root):
    attributes = read(root, 'sizes_attribute_parser_test.cc')
    math = read(root, 'sizes_math_function_parser_test.cc')
    all_rows = attributes.split('test_cases[] = {')[1:]
    result = []
    for group, section in enumerate(all_rows):
        body = section.split('\n  };',1)[0]
        # Adjacent C++ string literals are also valid Python literals.
        row_re = r'\{((?:"[^"]*"\s*)+),\s*(\{[^}]+\}|[\d.]+)\}'
        for raw, target in re.findall(row_re, body):
            value = ast.literal_eval('(' + raw + ')')
            params = dict(input=value, op='sizes', width=500.5 if group == 1 else 500,
                          height=600, dpr=2, two_dimensional=group == 2)
            fields = target.strip('{}').split(', ')
            expected = [float(fields[0]), -1, 'fill']
            if len(fields) == 3:
                expected[1:] = [float(fields[1]), fields[2].split('::k')[1].lower()]
            result.append((params, expected))
    disabled = attributes.split('const char* inputs[] = {')[1].split('};',1)[0]
    for value in re.findall(r'"([^"]+)"',disabled):
        result.append((dict(op='sizes',input=value,width=500,height=600,dpr=2),[200,-1,'fill']))
    body = math.split('test_cases[] = {')[1].split('\n  };',1)[0]
    for value, n, valid in re.findall(r'\{"([^"]*)",\s*([\d.]+),\s*(true|false),\s*(?:true|false)\}', body):
        result.append((dict(op='length',input=value,width=500,height=643,dpr=2),
                       float(n) if valid == 'true' else None))
    return result


if __name__ == '__main__':
    print(json.dumps(vectors(Path(sys.argv[1]))))
