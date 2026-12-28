# Adapted examples from css_tokenizer_test.cc. Copyright 2014 The Chromium Authors.
# See licenses/Chromium.txt.
"""Read the pinned Blink CSS test vectors as data, without executing C++."""
import ast
import hashlib
import json
from pathlib import Path
import re
import sys

DIGEST = '9d8e489f3925d033d141b139e3d8c56fb9e63d819290101bdde881e538debac2'
KINDS = dict(zip(
    'Whitespace Colon Semicolon Comma IncludeMatch DashMatch PrefixMatch '
    'SuffixMatch SubstringMatch Column Cdo Cdc LeftParenthesis RightParenthesis '
    'LeftBracket RightBracket LeftBrace RightBrace BadString BadUrl Ident '
    'AtKeyword GetString Func Url Delim'.split(),
    'space : ; , ~= |= ^= $= *= || cdo cdc ( ) [ ] { } bad-string bad-url '
    'ident at string function url delim'.split(), strict=True))
STRINGS = {'replacement': '\ufffd',
           'long_escaped': 'segment\\:' * 400, 'long_expected': 'segment:' * 400,
           'huge_escaped': 'abcdefghijklmnop\\.' * 2000, 'huge_expected': 'abcdefghijklmnop.' * 2000}


def string(x):
    if isinstance(x, ast.Constant) and isinstance(x.value, str):
        return x.value
    if isinstance(x, ast.BinOp) and isinstance(x.op, ast.Add):
        return string(x.left) + string(x.right)
    if isinstance(x, ast.Name):
        return STRINGS[x.id]
    if isinstance(x, ast.Call) and isinstance(x.func, ast.Name):
        if x.func.id == 'FromUChar32':
            return chr(ast.literal_eval(x.args[0]))
        if x.func.id in ('String', 'String_FromUtf8', 'base_span_from_cstring'):
            return string(x.args[0])
    if isinstance(x, ast.Call) and isinstance(x.func, ast.Attribute) and x.func.attr == 'ToString':
        return string(x.func.value)
    raise ValueError(ast.dump(x))


def token(x):
    f = x.func.id
    a = x.args
    if f == 'GetHash':
        return ['hash-id' if a[1].id == 'kHashTokenId' else 'hash', string(a[0])]
    if f == 'UnicodeRng':
        return ['unicode-range', ast.literal_eval(a[0]), ast.literal_eval(a[1])]
    if f in ('Number', 'Percentage', 'Dimension'):
        t = [f.lower(), a[0].id == 'kIntegerValueType', ast.literal_eval(a[1])]
        if f == 'Number':
            t.append({'kPlusSign': '+', 'kMinusSign': '-', 'kNoSign': ''}[a[2].id])
        if f == 'Dimension':
            t.append(string(a[2]))
        return t
    return [KINDS[f], string(a[0])] if a else [KINDS[f]]


def cases(path):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError('css_tokenizer_test.cc is not the pinned revision')
    text = data.decode().split('TEST(CSSTokenizerTest, SingleCharacterTokens)', 1)[1]
    result = []
    skipped = 0
    for m in re.finditer(r'^  (TEST_TOKENS|TestUnicodeRangeTokens)\((.*?)\);', text, re.S | re.M):
        args = ast.parse('(' + m[2].replace('::', '_').replace(r"'\x1'", r"'\x01'") + ')', mode='eval').body.elts
        value = string(args[0])
        if any(0xd800 <= ord(c) <= 0xdfff for c in value):
            skipped += 1  # Lone UTF-16 surrogates cannot be UTF-8 input.
            continue
        result.append({'input': value, 'ranges': m[1] == 'TestUnicodeRangeTokens',
                       'expected': [token(x) for x in args[1:]]})
    return {'cases': result, 'skipped': skipped}


if __name__ == '__main__':
    print(json.dumps(cases(Path(sys.argv[1]))))
