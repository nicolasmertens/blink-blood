// The corpus supplies diverse inputs. Compare the exposed projection to
// this Chromium build, not the original suite's more extensive tree dump.
import {execFileSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import assert from 'node:assert/strict';
import {batch} from './common.mjs';
import {Chrome} from './chrome.mjs';

const {cases, skipped} = JSON.parse(execFileSync('python3', ['tests/corpus.py', process.argv[2]], {encoding:'utf8'}));
assert.equal(cases.length, 1592);
assert.equal(skipped, 200);
const input = cases.map(({input})=>input);
const chrome = new Chrome();
const expected = [];
try {
  await chrome.start();
  for (let i=0; i<input.length; i+=100) {
    expected.push(...await chrome.evaluate(inputs => inputs.map(data => {
      const doc = new DOMParser().parseFromString(data, 'text/html');
      const nodes = [...doc.querySelectorAll('*')];
      const ids = new Map(nodes.map((el, i) => [el, i+1]));
      return nodes.map((el, i) => ({
        id:i+1, parent:ids.get(el.parentElement) ?? 0, tag:el.localName,
        attributes:[...el.attributes].map(a => ({name:a.name, value:a.value})), text:el.textContent
      }));
    }),input.slice(i,i+100)));
  }
} finally { await chrome.close(); }
const actual = batch(input.map(input=>({op:'tree',input})));
const gaps = [];
for (const [i,v] of actual.entries()) {
  if (isDeepStrictEqual(v,expected[i])) continue;
  gaps.push(cases[i].id);
  if (process.argv.includes('--details')) {
    if (!Array.isArray(v)) throw new Error(JSON.stringify(v));
    let j=0;
    while(j<v.length && isDeepStrictEqual(v[j],expected[i][j])) j++;
    console.log(JSON.stringify({id:cases[i].id,input:input[i],idx:j,got:v[j],want:expected[i][j]}));
  }
}
console.error('html5lib inputs vs Chromium: %d / %d match, %d differences, %d inapplicable (fragment or scripting on)',
              cases.length - gaps.length,cases.length,gaps.length,skipped);
if (process.argv.includes('--measure')) {
  writeFileSync('build/differences.json', JSON.stringify(gaps,null,2)+'\n');
} else {
  assert.deepEqual(gaps,JSON.parse(readFileSync('tests/differences.json','utf8')),
                   'Corpus changed. Review additions and removals individually.');
}
