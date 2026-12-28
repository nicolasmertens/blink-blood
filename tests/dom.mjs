import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {Chrome} from './chrome.mjs';
import {batch} from './common.mjs';

import {contentProjection} from './projection.mjs';

const web = process.argv.includes('--wpt');
const {cases,skipped} = JSON.parse(execFileSync('python3',
  ['tests/corpus.py', process.argv[2], web?'--wpt':'--fragments'],{encoding:'utf8'}));
assert.equal(cases.length,web?1945:1784);
assert.equal(cases.filter(c=>c.context).length,web?206:192);
assert.equal(skipped,8);
const chrome = new Chrome();
const expected = [];
try {
  await chrome.start();
  for (let i=0; i<cases.length; i+=100) {
    expected.push(...await chrome.evaluate(contentProjection,cases.slice(i,i+100)));
  }
} finally { await chrome.close(); }
const actual = batch(cases.map(({input,context})=>({op:'dom',input,context})));
const gaps = [];
for (const [i,got] of actual.entries()) {
  const want = expected[i];
  if (isDeepStrictEqual(got,want)) continue;
  const slim = obj => ({c:obj.children.map(x=>x.id||x.text),e:obj.elements.map(el=>
    [el.tag,el.ns.split('/').at(-1),el.children.map(x=>x.id||x.text)])});
  gaps.push(cases[i].id);
  if (process.argv.includes('--details')) console.log(JSON.stringify({...cases[i],got:slim(got),want:slim(want)}));
}
console.error('Mixed content with namespaces:', cases.length-gaps.length,'/',cases.length,
  'matched,',gaps.length,'differences,',skipped,'scripting-on excluded');
assert.deepEqual(gaps,[]);
