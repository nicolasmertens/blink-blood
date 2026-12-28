import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {batch,reader} from './common.mjs';

function run(args,input,success=true){
  const res = spawnSync(reader,args,{input, timeout:30000,maxBuffer:32*1024*1024});
  assert.equal(res.status===0,success,'status '+res.status+' on '+JSON.stringify(args)
    + ': '+res.stderr.toString().slice(0,200));
  return res.stdout.toString();
}
const line = obj=>JSON.stringify(obj);
const hello = {op:'decode',input:'Hello &amp; Hi'};
const good = line(hello);
const invalid = ['', '{','{}','null','{"op":"text"}','{"op":"text","input":null}','"str"','{"op":[],"input":""}'];
const stream = [good,...invalid,good].join('\n');
assert.deepEqual(run(['batch'],stream).trimEnd().split('\n').map(s=>JSON.parse(s)),
  ['Hello & Hi',...invalid.map(()=>({error:'request'})),'Hello & Hi']);
assert.equal(run(['batch'],''),'');
assert.equal(run(['ids','a[href]'],'<a href="x">Hi</a>'),'[4]\n');
assert.equal(JSON.parse(run(['query','li:unknown'],'<li>',false)).error,'selector');
assert.equal(JSON.parse(run(['query'],'',false)).error,'arguments');
assert.equal(JSON.parse(run(['unknown'],'',false)).error,'operation');
assert.equal(JSON.parse(run(['decode'],'&#x1F331;')),'🌱');
const sample = '<main><a href=x>Read</a></main>';
assert.equal(JSON.parse(run(['first','4',':scope > a'],sample)),5);
assert.equal(JSON.parse(run(['matches','5','a'],sample)),true);
assert.equal(JSON.parse(run(['closest','5','main'],sample)),4);
assert.equal(JSON.parse(run(['inner','4'],sample)),'<a href="x">Read</a>');
assert.equal(JSON.parse(run(['outer','999'],sample)),'');
assert.equal(JSON.parse(run(['inner','oops'],sample,false)).error,'arguments');
assert.equal(JSON.parse(run(['matches','a'],sample,false)).error,'arguments');
const mixed = 'a&Ł😀ñ'.repeat(10000)+' &copy;';
assert.deepEqual(batch([hello,{op:'decode',input:mixed},hello]),
  ['Hello & Hi',mixed.slice(0,-6)+'©','Hello & Hi']);
const limited = batch([
  {op:'tree',input:'<i>'.repeat(520)},
  {op:'tree',input:'<p '+Array.from({length:257},(_,i)=>'z'+i).join(' ')+'>'},
  {op:'tree',input:'<br>'.repeat(32768)},
  {op:'css',input:'+'.repeat(65537)},
  {op:'srcset',input:'x 1x',dpr:0},
  {op:'tree',context:'not an element',input:'x'},
  {op:'ids',selector:'*'.repeat(8200),input:''},
  hello
]);
assert.deepEqual(limited.slice(0,-1).map(r=>r.error),
  ['limit','limit','output','limit','limit','limit','selector']);
assert.equal(limited.at(-1),'Hello & Hi');
run(['batch'],Buffer.from([0xff,10]),false);
run(['batch'],'x'.repeat(16777217),false);
run(['decode'],'x'.repeat(8388609),false);
console.log('Reader arguments, framing, UTF-8, recovery and limits verified');
