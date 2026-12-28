// Adapted escaped-stream example. Copyright 2014 The Chromium Authors.
// See licenses/Chromium.txt.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {batch} from './common.mjs';

// Compare the same fields as Blink's CompareTokens. Preserve token count
// when upstream asks for fewer than its maximum three lookahead tokens.
function normalize({kind, value, unit, range_start, range_end}) {
  if (kind === 'unicode-range') return [kind, range_start, range_end];
  if (['dimension','percentage','number'].includes(kind)) {
    const n = [kind, !/[.eE]/.test(value), Number(value)];
    if (kind === 'number') n.push(value.match(/^[+-]/)?.[0] ?? '');
    if (kind === 'dimension') n.push(unit);
    return n;
  }
  return ['ident','hash-id','hash','function','url','string','delim','at'].includes(kind)
    ? [kind, value] : [kind];
}

const {cases, skipped} = JSON.parse(execFileSync('python3',
  ['tests/css_cases.py', process.argv[2]], {encoding:'utf8'}));
assert.equal(cases.length, 253);
assert.equal(skipped, 10);
const responses = batch(cases.map(({input,ranges}) => ({op:'css',input,ranges})));
for (const [i,row] of cases.entries()) {
  const tokens = responses[i].map(normalize);
  const taken = row.expected.length === 3 ? tokens.slice(0,3) : tokens;
  assert.deepEqual(taken, row.expected, 'case ' + i + ': ' + JSON.stringify(row.input).slice(0,150)
    + '\nactual ' + JSON.stringify(taken).slice(0, 200) + '\nexpected ' + JSON.stringify(row.expected).slice(0,200));
}
const [many] = batch([{op:'css',input:'.w-\\[24px\\] '.repeat(3000)}]);
assert.equal(many.length, 9000);
for (let i=0; i<many.length; i+=3) {
  assert.deepEqual(many.slice(i,i+3).map(normalize), [['delim','.'],['ident','w-[24px]'],['space']]);
}
console.log('Blink CSS vectors matched ' + cases.length + ', excluded ' + skipped
  + ' lone-surrogate inputs, plus a long escaped stream');
