import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {batch} from './common.mjs';

const {cases, skipped} = JSON.parse(execFileSync('python3',
  ['tests/token_cases.py',process.argv[2]], {encoding:'utf8',maxBuffer:12*1024*1024}));
assert.equal(cases.length,7028);
assert.equal(skipped,4);
function normalize(t) {
  switch (t.kind) {
    case 'doctype': return ['DOCTYPE',t.data || null,t.public_id,t.system_id,!t.force_quirks];
    case 'text': return ['Character',t.data];
    case 'comment': return ['Comment',t.data];
    case 'end': return ['EndTag',t.data];
    case 'start': return ['StartTag',t.data,Object.fromEntries(t.attributes.map(a=>[a.name,a.value])),
      ...(t.self_closing ? [true] : [])];
    default: throw new Error(t.kind);
  }
}
const actual = batch(cases.map(({input,last,state})=>({op:'tokens',input,last,state})));
const failures = [];
for (const [i,row] of cases.entries()) {
  const got = actual[i].map(normalize);
  if (!isDeepStrictEqual(got,row.expected)) {
    if (process.argv.includes('--details')) console.log(JSON.stringify({...row,got}));
    failures.push(row.id+' '+row.state);
  }
}
console.error('html5lib token streams:',cases.length-failures.length,'/',cases.length,
  'matched,',failures.length,'differences,',skipped,'lone-surrogate inputs excluded');
assert.deepEqual(failures,[]);
