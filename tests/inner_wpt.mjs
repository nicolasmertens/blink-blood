// Read literal HTML arguments as data. Never load the upstream JavaScript.
// This compares with the pinned browser rather than its test expectations.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Chrome} from './chrome.mjs';
import {batch} from './common.mjs';

const [source,harness] = readFileSync('docs/text.sha256','utf8').trim().split('\n').map(line=>{
  const [sha,file] = line.split('  ');
  const data = readFileSync('build/upstream/'+file);
  assert.equal(createHash('sha256').update(data).digest('hex'),sha);
  return data.toString('utf8');
});
const css = harness.match(/<style>([^<]+)<\/style>/)[1];
assert.ok(!/url\s*\(|@import/i.test(css));
const literals = [...source.matchAll(/testText\(\s*("(?:[^"\\]|\\.)*")/g)];
assert.equal(literals.length,273);
const samples = [];
for (const [i,m] of literals.entries()) {
  const html = JSON.parse(m[1].replace(/\\x([a-f\d]{2})/ig,'\\u00$1'));
  // Exclude dynamic and shadow tests, script contexts and resource references.
  if (/poke|shadow|<(?:no)?script|<iframe|\ssrc=/i.test(html)) continue;
  if (/^<(?:svg|math)\b/i.test(html) && !/\bid=['"]?target/i.test(html)) continue;
  assert.ok(!/\son\w+\s*=|url\s*\(|@import|\s(?:href|data|srcset)\s*=/i.test(html));
  samples.push({ordinal:i+1,input:'<!doctype html><style>'+css+'</style><body><div id="container">'+html});
}
function measure(pages) {
  document.open();
  document.write('<!doctype html><html><head></head><body></body></html>');
  document.close();
  return pages.map(({input})=>{
    const d = new DOMParser().parseFromString(input, 'text/html');
    document.documentElement.replaceChildren(document.importNode(d.head,true),document.importNode(d.body,true));
    const el = document.getElementById('target') || document.getElementById('container').firstElementChild;
    if (!(el instanceof HTMLElement)) throw new Error('test needs a live HTML target '+input.slice(-135));
    return {id:[...document.querySelectorAll('*')].indexOf(el)+1, text:el.innerText};
  });
}
const chrome = new Chrome();
try {
  await chrome.start();
  const expected = await chrome.evaluate(measure,samples);
  const values = batch(samples.map(({input},i)=>({input,op:'innertext',id:expected[i].id})));
  const errors = expected.flatMap(({text},i)=>text===values[i] ? [] : [
    {ordinal:samples[i].ordinal,html:samples[i].input.split('<div id="container">')[1],expected:text,actual:values[i]}]);
  console.log('Static WPT text inputs vs Chrome:',samples.length-errors.length,'of',samples.length,'matched,',
    literals.length-samples.length,'dynamic, script, resource or non-HTML targets omitted');
  assert.equal(samples.length,251);
  // Known layout-dependent pseudo-element differences. Fail on any new
  // difference, disappearance of a gap, or change in the scope of the gap.
  assert.deepEqual(errors.map(x=>x.ordinal),[75,76,77],JSON.stringify(errors.slice(0,8)));
  for (const gap of errors) {
    assert.match(gap.html,/first-(line|letter)-uppercase/);
    assert.equal(gap.actual,gap.expected.toLowerCase());
  }
  console.log('Known differences confirmed for ::first-line and ::first-letter');
} finally { await chrome.close(); }
