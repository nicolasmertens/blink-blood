// Common optional end tags, editorial repairs, and embedded fragments.
// The generator crosses the same content with different insertion contexts.
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {batch} from './common.mjs';
import {Chrome} from './chrome.mjs';
import {contentProjection} from './projection.mjs';

const examples = [];
const chunks = [
  'Text &amp; more', ' A <em>word</em> B ', '<p>One<p>Two', '<p>a<div>b</div>c',
  '<h2>A<h3>B</h3>', '<p><b><i>x</b>y</i>z',
  '<b><p>one</b>two', '<a href=a>One<a href=b>Two</a>',
  '<button>One<button>Two</button>', '<b>bold<br>line<hr>end',
  '<p><img alt=x> tail<br />', '<ul><li>one<li><p>two<li>three</ul>',
  '<dl><dt>site<dd><a href=x>link</a><dt>year<dd>now</dl>',
  '<table><caption>List<tbody><tr><th>A<th>B<tr><td>red<td>white</table>',
  '<table>first<tr><td><i>text</i><td>second</table>',
  '<select><optgroup label=A><option>one<option>two<optgroup label=B><option>three</select>',
  '<select><option>One<hr><option>two</select>', '<textarea>\nA&amp;B</textarea>',
  '<form><input><label>T<input></label></form>',
  '<script type=application/json>{"name":"<tag>"}</script><span>After</span>',
  '<style>.x { content: "<tag>" }</style>x',
  '<svg><title>Title</title><path/><foreignObject><p>inside</p></foreignObject></svg>',
  '<math><mtext><i>Hi</i></mtext></math>',
  '<template><i>sample</i></template>Text', '<ruby>X<rt>say<rt>that</ruby>',
  '<!--comment-->word <small>hint</small>', '<details><summary>More</summary><p>text</details>',
  '<a href="/abc">Link <span>here</span></a>', '</p>After', '<p>Before</div>After',
  '<strong><em>X</strong>Y</em>', '<pre>\n  first\r\nsecond</pre>'
];
for (const chunk of chunks) {
  for (const [prefix,suffix] of [
    ['',''], ['<main>','</main>'], ['<article><p>Start',' End</p></article>'],
    ['<nav><a href=page>','</a></nav>'], ['<main><b>Lead',' Tail</b></main>'],
    ['<section><button>','</button></section>'], ['<form><fieldset>','</fieldset></form>'],
    ['<ul><li>A<li>','<li>B</ul>'], ['<dl><dt>A<dd>','<dt>B</dl>'],
    ['<table><tr><td>','<td>B</table>'], ['<table><caption>','</caption><tr><td>Y</table>'],
    ['<table>','<tr><td>Y</table>'], ['<table><tbody><tr>','<td>Y</table>'],
    ['<svg><foreignObject>','</foreignObject></svg>'],
    ['<template>','</template>after'], ['<select><option>','<option>next</select>']
  ]) {
    for (const mode of ['<!doctype html>','']) examples.push({input:mode+prefix+chunk+suffix,context:''});
  }
  for (const context of ['div','table','tbody','tr','td','select','option','template',
                          'svg svg','svg foreignObject','math mtext','head','body']) {
    examples.push({input:chunk,context});
  }
}
assert.equal(examples.length,1440);
const chrome = new Chrome();
const reference = [];
try {
  await chrome.start();
  for(let i=0;i<examples.length;i+=75) {
    reference.push(...await chrome.evaluate(contentProjection,examples.slice(i,i+75)));
  }
} finally { await chrome.close(); }
const results=batch(examples.map(x=>({...x,op:'dom'})));
const differences=[];
for(const [i,got] of results.entries()) {
  const want=reference[i];
  if(isDeepStrictEqual(got,want)) continue;
  const slim = d=> d.elements ? d.elements.map(el=>[el.tag,el.children.map(x=>x.id||x.text)]) : d;
  if(process.argv.includes('--details')) console.log(JSON.stringify({i,...examples[i],got:slim(got),want:slim(want)}));
  differences.push(i);
}
console.error('Mixed author markup:',examples.length-differences.length,'/',examples.length,'matched');
assert.deepEqual(differences,[]);
