// Compare byte decoding on local data URLs. Only fixed, script-free
// synthetic inputs from this file are used for page navigation.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {Chrome} from './chrome.mjs';
import {reader} from './common.mjs';

const records = [];
const wide = s => Buffer.from(s,'utf16le');
const western = prefix => Buffer.concat([Buffer.from(prefix+'<p>'),Buffer.from([0x93,0x63,0x61,0x66,0xe9,0x94])]);
const add = (input,source='meta',charset='')=>records.push({input,source,charset});
add(Buffer.from('<meta charset=utf8><p>café 🌱'));
add(Buffer.from('<meta charset=" UTF-8 "><p>𠮷'));
add(Buffer.from('<meta charset="utf-16"><p>hello 🐦'));
add(Buffer.from('<meta charset="iso-8859-1"><p>café'),'transport','UTF-8');
add(Buffer.from('\ufeff<meta charset=windows-1252><p>Asian lily 🪷'),'bom','windows-1252');
add(wide('\ufeff<meta charset=ascii><p>Tea 🌱'),'bom');
add(wide('\ufeff<meta charset=utf8><p>河川').swap16(),'bom','UTF-8');
add(wide('<p>Evening 🌆'),'transport','UTF-16LE');
add(wide('<p>L’île').swap16(),'transport','UTF-16BE');
add(western('<meta charset=windows-1252>'));
add(western('<meta http-equiv=content-type content="text/html; charset=ISO-8859-1">'));
add(western('<meta content="text/html;charset = \'us-ascii\'" http-equiv=Content-Type>'));
add(western('<meta charset=x-user-defined>'));
add(western('<!-- <meta charset=utf8> --><meta charset=latin1>'));
add(western('<style>/* <meta charset=utf8> */</style><meta charset=cp1252>'));
add(western('<title>literal <meta charset=utf8></title><meta charset=windows-1252>'));
add(western('<meta content="text/html;charset=UTF-8"><meta charset=windows-1252>'));
add(western('<body><meta charset=windows-1252>'));
add(western('<head>'+' '.repeat(1240)+'<meta charset=windows-1252>'));
add(western(''),'transport','ISO-8859-1');

async function loadFiles(chrome, files) {
  const values = [];
  for (const {input,charset} of files) {
    const type = 'text/html'+(charset?';charset='+charset:'');
    const url = 'data:'+type+';base64,'+input.toString('base64');
    const nav = await chrome.send('Page.navigate',{url},chrome.session);
    assert.ok(nav.loaderId && !nav.errorText);
    const result = await chrome.evaluate(async expected=>{
      if (document.readyState!=='complete') {
        await new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
      }
      if (location.href!==expected) throw new Error('unexpected document');
      return [document.characterSet,document.querySelector('p').textContent];
    },url);
    values.push(result);
  }
  return values;
}
function saved(input,charset='',success=true) {
  const proc=spawnSync(reader,charset?['saved',charset]:['saved'],{input,encoding:'utf8',timeout:30000});
  assert.equal(proc.status,success?0:2,proc.stderr+' '+proc.stdout.slice(0,200));
  return JSON.parse(proc.stdout);
}
const chrome = new Chrome();
let expected;
try {
  await chrome.start();
  expected = await loadFiles(chrome,records);
} finally { await chrome.close(); }
for(const [i,{input,source,charset}] of records.entries()) {
  const got = saved(input,charset);
  assert.equal(got.source,source,'byte source #'+i);
  assert.deepEqual([got.encoding,got.page.text],expected[i],'byte case #'+i);
}
assert.equal(saved(Buffer.from('<p>café')).source,'fallback');
assert.equal(saved(Buffer.from('<body>'+' '.repeat(1100)+'<meta charset=ascii>')).source,'fallback');
assert.equal(saved(Buffer.from('<meta charset=shift_jis>'),'',false).kind,'encoding');
assert.equal(saved(Buffer.of(0xff),'UTF-8',false).kind,'utf-8');
console.log('Saved byte inputs matched Chromium for '+records.length+' files. Fallback and unsupported encodings verified.');
