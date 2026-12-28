// Compare repeated queries against independently parsed requests, then
// check that replacement, failure and EOF never expose an old page.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {batch,reader} from './common.mjs';

function run(requests) {
  const input = requests.map(row=>typeof row==='string' ? row : JSON.stringify(row)).join('\n');
  const output = execFileSync(reader,['session'],{input,encoding:'utf8',timeout:60000,maxBuffer:16000000});
  const lines = output.split('\n');
  assert.equal(lines.pop(),'');
  assert.equal(lines.length,requests.length);
  return lines.map(line=>JSON.parse(line));
}
const input = readFileSync('example/page.html','utf8');
const steps = [
  {op:'snapshot'}, {op:'styled',width:320}, {op:'styles',width:500}, {op:'links'},
  {op:'text'}, {op:'innertext'}, {op:'controls'}, {op:'images',width:500,dpr:2},
  {op:'query',selector:'main :is(h1,a[href])'}, {op:'ids',selector:'a'},
  {op:'first',id:14,selector:':scope > a'}, {op:'matches',id:15,selector:'[href]'},
  {op:'closest',id:15,selector:'main'}, {op:'inner',id:14}, {op:'outer',id:15},
  {op:'dom'}, {op:'tree'}, {op:'tables'}, {op:'ids',selector:'a:unknown'},
  {op:'innertext',id:15}
];
const fresh = batch(steps.map(step=>({...step,input})));
const [loaded,...answers] = run([{op:'load',input},...steps]);
assert.deepEqual(loaded,{elements:fresh[16].length});
assert.deepEqual(answers,fresh);
assert.equal(answers.at(-1),'View map');
const load = {op:'load',input:'<p>New'};
const get = {op:'text'};
const empty = {error:'empty'}, error = {error:'request'};
assert.deepEqual(run([get,load,get,{op:'clear'},get,load,{op:'load'},get,load,'{',get,
  load,{op:'text',input:'accidental'},get,{op:'tokens'},get,{op:'load',input:'<i>'.repeat(520)},get,
  {op:'load',context:'tr',input:'<td>A<td>B'}, {op:'ids',selector:'td'}, {op:'text'}]),[
  empty,{elements:4},'New',{cleared:true},empty,{elements:4},error,empty,{elements:4},error,empty,
  {elements:4},error,'New',{error:'operation'},'New',{error:'limit',kind:'depth'},empty,
  {elements:2},[1,2],'A B'
]);
const swaps = [];
for (let i=0;i<512;i++) swaps.push({op:'load',input:'<p>Item '+i+'</p>'},get);
const seen = run(swaps);
for (let i=0;i<512;i++) {
  assert.deepEqual(seen[i*2],{elements:4});
  assert.equal(seen[i*2+1],'Item '+i);
}
console.log('Retained document matches fresh parsing, including repeated loads, errors and clear');
