// Feed only fixed, local, script-free examples to the live layout engine.
// All sampled strings are the actual HTMLElement.innerText property.
import assert from 'node:assert/strict';
import {Chrome} from './chrome.mjs';
import {batch} from './common.mjs';

const pages = [];
function add(body, css = '') {
  pages.push('<!doctype html><head><style>'+css+'</style></head><body>'+body+'</body>');
}
for (const body of [
  '', '   ', '<li id=target> abc</li>', ' X&nbsp;  Y&#12; Z ',
  'a<br>  <br>b<br>', 'A<span> | </span> B', 'A <span> | </span> B',
  'A<img alt="description">B', 'A <img alt="description"> B',
  'A <input> B', 'A <textarea>  Y   Z </textarea> B', 'A <button>  Y   Z </button> B',
  'A <select><option label="L">  G   H<option hidden>Y</select> B',
  '<select multiple><optgroup label="A"><option> One <option> Two </optgroup><option>Three</select>',
  'A <details><summary> Yo </summary>xx</details> B',
  '<details open><summary>Facts</summary>more<button>Do</button></details>',
  'A <span hidden>H</span> B', 'A <span style="visibility:hidden">H</span> B',
  'A <span style="display:inline-block">  H  </span> B',
  '<aside> A<div></div> B</aside>', 'A <p style="display:contents"> P </p> B',
  '<p>A</p><p><br></p><p>B</p>', '<div hidden>a   <b> b</b> <br> c </div>',
  'A <span style="white-space:pre"> h </span> B',
  '<form><label> First <input> </label> Second <button> Send </button></form>',
  'A<table><thead><tr><th>One<th>Two<tbody><tr><td> A <td><p> B </p><tr><td>3<td></table>B',
  '<table><caption>T</caption><thead><tr><th>A<th>B<tbody><tr><td>1<td>2<tfoot><tr><td>Z<td>3</table>',
  '<table><tr><td>X<td><td>Z<tr><td hidden>gone<td>Y<td> </table>',
  '<div hidden data-check>a   <b> b</b> <br> c </div>',
  '<div data-check style="display:contents"> <p>A</p> <p>B</p> </div>',
  'a <span data-check> b  c </span>d',
  'start<span data-check> a <b>b</b> c </span> next',
  '<section data-check><p>A<br>B</p>  <p>C</p></section>',
  '<pre data-check>\n  x  y\n   z\t1\n</pre>',
  '<article data-check><ol><li>alpha<li>beta</ol><p>End</p></article>',
  '<table data-check><tr><th>A<th>B<tr><td>1<td>2</table>',
  '<select data-check><option label="X"> ab  cd<option>EF</select>',
  '<p aria-hidden="true">Still visible</p><p hidden>Gone</p>',
  '<div>word<br><br>tail</div> <div>again</div>',
  '<div>One <span> <b> two</b> </span> <span>three</span> </div>',
  '<h1>One</h1><p>Text <i>and</i> more.</p><hr><h2>End</h2>'
]) add(body);

for (const left of ['<aside>A</aside>', '<p>A</p>', '<br>', '<span>A</span>','<div></div>', 'A ', '']) {
  for (const right of ['<h1>B</h1>', '<p>B</p>', '<br>', '<span>B</span>', '<div></div>', ' B', '']) {
    add('X'+left+'  '+right+'Y');
  }
}
for (const mode of ['normal','pre','pre-wrap','nowrap','pre-line','break-spaces']) {
  for (const transform of ['none','uppercase','lowercase']) {
    for (const body of ['   aBc\n   DE\t\tFg  ', 'a  <b> bc </b> de\nNext', 'a  \n  b\n\n  c', 'Hi&nbsp;🌿  tree']) {
      add('<div data-check>'+body+'</div>', 'div { white-space:'+mode+';text-transform:'+transform+' }');
    }
  }
}
for (const style of [
  'p {display:none} p.end {display:block}', 'p {visibility:hidden} b {visibility:visible}',
  '.end {content-visibility:hidden}', 'p {white-space:pre} b {white-space:normal}',
  'p {display:contents}', 'p {text-transform:uppercase} b {text-transform:lowercase}',
  '@media (width < 600px) {.end {display:none}}',
  '@layer test {p {white-space:pre-wrap!important}} p {white-space:normal}',
  'p {text-transform:uppercase;white-space:pre} b {all:initial}'
]) add('<main>Top<p>A  <b>One</b> X</p><p class=end> B  <b>Two</b> Y </p>End</main>',style);

function inspect(samples) {
  document.open();
  document.write('<!doctype html><html><head></head><body></body></html>');
  document.close();
  return samples.map(html=>{
    const d = new DOMParser().parseFromString(html, 'text/html');
    document.documentElement.replaceChildren(document.importNode(d.head,true),document.importNode(d.body,true));
    const target = document.querySelector('[data-check]');
    const rows = [{id:0,expected:document.body.innerText}];
    if (target) rows.push({id:[...document.querySelectorAll('*')].indexOf(target)+1,expected:target.innerText});
    return rows;
  });
}
const chrome = new Chrome();
try {
  await chrome.start();
  for (const [width,height] of [[360,600],[900,500]]) {
    await chrome.send('Emulation.setDeviceMetricsOverride',
      {width,height,deviceScaleFactor:1,mobile:false},chrome.session);
    const expected = await chrome.evaluate(inspect,pages);
    const requests = expected.flatMap((rows,i)=>rows.map(({id})=>({op:'innertext',id,input:pages[i],width,height})));
    const answers = batch(requests);
    const errors = expected.flat().flatMap(({expected},i)=>expected===answers[i]
      ? [] : [{input:requests[i].input,id:requests[i].id,expected,actual:answers[i]}]);
    console.log('Chromium innerText at width',width,requests.length-errors.length,'of',requests.length,'matched');
    assert.deepEqual(errors.slice(0,8),[]);
  }
} finally { await chrome.close(); }
