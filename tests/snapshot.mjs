import {readFileSync} from 'node:fs';
import {Chrome} from './chrome.mjs';
import {batch, compare} from './common.mjs';
import {extractLinks, extractSnapshot} from './reference.mjs';
import assert from 'node:assert/strict';

const samples = [
  '', '<!doctype html>', readFileSync('example/page.html','utf8'),
  '<body><main hidden><a href="/hidden">Hidden</a></main><p>visible</p>',
  '<html lang=nl><title> One &amp; two </title><title>Later</title><p>A<b>B</b>C<span> D </span>E',
  '<script>ignored()</script><style>body{color:green}</style><noscript>Fallback</noscript><p>Body',
  '<div>gone <script>1</script> on<template><p>never</p></template>ly</div>',
  '<header><h1>Welcome</h1></header><main><p>Hi<br>there<img alt="!"></p><footer>End',
  '<p><a href="/hello?a=1&amp;b=2"><img alt="Hi there" src="b.svg"></a><a href>more</a>',
  '<p><a href="/x">This <i aria-hidden=true>never</i>works</a><a href="x" aria-label=" Test "></a></p>',
  '<aside aria-hidden=TRUE><button>skip</button></aside><button title="Button label"></button>',
  '<div role=button aria-labelledby="first second missing"><span id=first>Click</span><i id=second>Here</i></div>',
  '<form><label for=query>Search</label><input id=query type=search placeholder=q><button>Go</button></form>',
  '<label>Check <input type=checkbox></label><label>Choose <input type=radio></label><input type=hidden>',
  '<label for=city>City</label><select id=city><option>Rome<option>Tokyo</select><textarea placeholder=notes></textarea>',
  '<img src="a.png" alt=" A  tree "><p><area href="/map" alt="Trail"><em>Été&nbsp;!🌳</em></p>',
  '<ul><li>one<li><a href="?q=two">two</a><li>three</ul><table><td>red<td>white</table>',
  '<svg><title>Diagram</title><a href="dest"><text>Click</text></a></svg><p>end',
  '<iframe srcdoc="&lt;a&gt;ignored">ignored</iframe>kept<iframe>ignored</iframe>',
  '<meta name=DESCRIPTION content="This &amp; that"><base href="/one"><base href="/two">'
    + '<link rel="alternate canonical" href="page"><link rel="stylesheet" href="none"><p>Body',
  '<p>co<span>mp</span>act<span hidden>not here</span>!</p><p>  </p><p>word',
  '<main><a href=x>before<p>after</a>tail</p></main>',
  '<div><input type=number placeholder="Count"><button aria-label=Next>></button></div>',
  '<p>A&#x9; B&nbsp;C <span> </span><b>word</b> <span>next</span>.',
  '<table>a<tr><td><a href="a">b</a><td>c</table>d',
  '<frameset><frame></frameset>'
];
const chrome = new Chrome();
try {
  await chrome.start();
  for (const [op, fn] of [['links',extractLinks], ['snapshot',extractSnapshot]]) {
    const expected = [];
    for (const input of samples) expected.push(await chrome.evaluate(fn,input));
    compare('Chromium ' + op,samples.map(input=>({op,input})),expected);
    if (op === 'snapshot') compare('Chromium reading text',
      samples.map(input=>({op:'text',input})),expected.map(x=>x.text));
  }
  const selector = 'main a[href]';
  const [picked] = batch([{op:'query',selector,input:samples[2]}]);
  assert.deepEqual(picked,[{id:15,parent:14,tag:'a',
    attributes:[{name:'href',value:'heron?tab=map&unit=km'}],text:'View map'}]);
} finally { await chrome.close(); }
