// Check the index against the real DOM and compare indexed and unindexed
// paths. Quirks mode and duplicate IDs exercise both fallback conditions.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {Chrome} from './chrome.mjs';
import {batch,reader} from './common.mjs';

const pages = [
  '<main id=x><a id=y href=q>Y</a><p><a id=z>Z</a></p><a id="a:b">A</a></main><a id=X>X</a>',
  '<section id=x><a id=y></a><section id=x><a id=y></a></section></section><a id=x></a>',
  '<table id=x><tr><td id=y>A<tr><td id=y>B<p id=x></table><aside id="">Z</aside>',
  '<div id=x class=ok><svg><a id=y href=q></a></svg><a id="thé">é</a><a id="x y">Z</a></div>',
  '<main><p id=X>Upper</p><p id=x>Lower</p><p id=X>Upper</p><span id=Y>Y</span></main>',
  '<article id=x><a href=q><strong>1</strong></a><div id=y><a href=b>B</a></div></article>'
];
const keys = ['x','X','y','z','x y','thé','a:b','', 'unknown'];
const selectors = ['#x','#X','#x.ok','main#x','[id=x]','[ID=x]','[id=x i]','[id=""]','#x > a',
  '#x a','#x > *','#y > *','#z *','#x > a[href]','#x a:first-child','#x > :last-child',
  '#x :scope','#x > :scope > *',':scope#x > *','#x > a:nth-child(odd)','#x > :is(a,div)',
  '#x + a','#x ~ *','main #y','#x > #y','#x a[href] strong','#x,#y','#a\\:b','#thé','#x\\ y'];
const chrome = new Chrome();
try {
  await chrome.start();
  let total=0;
  const retained=[], independent=[], expected=[];
  for (const prefix of ['', '<!doctype html>']) for (const html of pages) {
    const input=prefix+html;
    const {elements,found,queries}=await chrome.evaluate((html,keys,sels)=>{
      const doc=new DOMParser().parseFromString(html,'text/html');
      const nodes=[doc,...doc.querySelectorAll('*')];
      const ids=new Map(nodes.map((n,i)=>[n,i]));
      const identify=el=>ids.get(el)??0;
      return {elements:nodes.length-1, found:keys.map(k=>identify(doc.getElementById(k))),
        queries:nodes.map(n=>sels.map(s=>[[...n.querySelectorAll(s)].map(identify),identify(n.querySelector(s))]))};
    }, input,keys,selectors);
    retained.push({op:'load',input});
    expected.push({elements});
    function ask(row,answer) {
      retained.push(row);
      independent.push({...row,input});
      expected.push(answer);
      total++;
    }
    for (const [j,key] of keys.entries()) ask({op:'byid',selector:key},found[j]);
    for (const [id,byScope] of queries.entries()) for (const [j,pair] of byScope.entries()) {
      ask({op:'ids',selector:selectors[j],id},pair[0]);
      ask({op:'first',selector:selectors[j],id},pair[1]);
    }
  }
  const lines=execFileSync(reader,['session'],{input:retained.map(q=>JSON.stringify(q)+'\n').join(''),
    encoding:'utf8',timeout:60000,maxBuffer:16000000}).trimEnd().split('\n').map(s=>JSON.parse(s));
  assert.equal(lines.length,retained.length);
  const fresh=batch(independent);
  let i=0;
  for (const [n,row] of retained.entries()) {
    assert.deepEqual(lines[n],expected[n],'Indexed '+JSON.stringify(row)+' at line '+n);
    if (row.op!=='load') assert.deepEqual(fresh[i++],expected[n],'Plain '+JSON.stringify(row)+' at line '+n);
  }
  console.log('ID and scoped queries matched Chromium with and without the index on',total,'requests');
} finally { await chrome.close(); }
