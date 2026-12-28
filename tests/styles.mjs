import {Chrome} from './chrome.mjs';
import {batch} from './common.mjs';
import assert from 'node:assert/strict';

// Only these generated, local style and text examples enter the live page.
// No resource references, scripts or input from the corpus are used here.
const samples = [];
const make = (rules,body,more='')=> '<!doctype html><head><style>'+rules+
  '</style>'+more+'</head><body><main>'+body+'</main></body>';
function add(rules,body,more) { samples.push(make(rules,body,more)); }
const items = '<p id=x class="live a">One</p><p class="a">Two<span>!</span></p><p>Three</p>';
for (const css of [
  '.a{display:none}#x{display:block}',
  '#none, p { display:none } .live { display:block }',
  'p {display:none} :where(#x) {display:block}',
  'p {display:none} :is(.a, #missing) {display:block} p.a {display:none}',
  'p:not(#missing){display:none} .a.live {display:block}',
  'p:has(> span) {display:none} p.a {display:block}',
  'main:has(p + p) > p:nth-child(odd of .a, #irrelevant) {visibility:hidden}',
  'p:nth-last-child(2) {display:none} p:nth-child(even) {display:block}',
  'main {visibility:hidden} p span {visibility:visible}',
  'main {visibility:hidden} p {visibility:unset} span {visibility:initial}',
  'p {display:none ! /*inside*/ IMPORTANT;} #x {display:block}',
  'p {display:none!important;display:block; display: inline !important}',
  'p {display:none; display:no-such-value;}',
  'p {display: none; all:initial} #x {display:none}',
  'p {display:none} p.a {display:revert}',
  'p {display:flow-root} span {display:block flex}',
  '@media print {p {display:none}} @media (width <= 450px) { .a {display:none}}',
  '@media screen and (min-width:40em) { @media (orientation:landscape) {p {display:none}} }',
  '@layer x, y; @layer y {p {display:block}} @layer x {#x {display:none}}',
  '@layer x, y; @layer y {#x{display:block!important}} @layer x {.a{display:none!important}}',
  '@layer {#x {display:none}} p {display:block}',
  '@layer {#x {display:none!important}} p {display:block!important}',
  '@layer a {p {display:none}} @layer b {p {display:block}} @layer a {#x {display:none}}',
  '@layer a { @media (min-width:500px) {p {display:none}} }',
  '.a { content-visibility:hidden } #x { content-visibility:visible }',
  'p {d\\69 splay: n\\6f ne} #x {display:inline}',
  'p { color:rgb(10 20 30); --label:"; { }"; border:0; display:none; }'
]) add(css,items);
add('p {display:none!important}', '<p style="display:block">A<p style="display:block!important">B');
add('p {display:none}', '<p style="display:block">A<p style="display:inline!important">B');
add('p {visibility:hidden}', '<p>C<b style="visibility:visible">A</b>D</p><p style="display:none"><b>B</b></p>');
add('','<p hidden>Skip</p><p hidden style="display:block">Keep</p>');
add('','<p>A</p><p>B</p>', '<style media="(width > 500px)">p:first-child {display:none}</style>');
add('','<p>A</p><p>B</p>', '<style type="text/plain">p {display:none}</style>');
add('','<p>A</p><p>B</p>', '<style>p {display:none}</style><style>p+p {display:block}</style>');
const selectors = ['p','#x','.a',':is(#none,.a)','p:nth-child(odd)',':where(#x)',
  'main > p', 'p:has(span)', 'main .a', 'p:not(.live)','p + p','p:first-child, .a'];
for (const left of selectors) for (const right of selectors) {
  add(left+' { display:none } '+right+' { display:block }',items);
}
function inspect(pages) {
  document.open();
  document.write('<!doctype html><html><head></head><body></body></html>');
  document.close();
  if (document.compatMode !== 'CSS1Compat') throw new Error('need standards mode');
  return pages.map(html=>{
    const d = new DOMParser().parseFromString(html, 'text/html');
    document.documentElement.replaceChildren(document.importNode(d.head,true),document.importNode(d.body,true));
    const elements = [...document.querySelectorAll('*')];
    const off = new Set(), own = new Set();
    const flags = elements.map((el,i)=>{
      const css = getComputedStyle(el);
      const display_none = css.display==='none', visibility_hidden = css.visibility!=='visible';
      const content_hidden = css.contentVisibility==='hidden';
      if (display_none || off.has(el.parentNode) || own.has(el.parentNode)) off.add(el);
      if (content_hidden) own.add(el);
      return {id:i+1,display_none,visibility_hidden,content_hidden,suppressed:off.has(el),
        block:['block','flow-root','flex','grid','list-item','table'].includes(css.display)};
    });
    function visible(n) {
      if (n.nodeType===Node.TEXT_NODE) return getComputedStyle(n.parentNode).visibility==='visible' ? n.data : '';
      if (off.has(n)||own.has(n)) return '';
      const content = [...n.childNodes].map(visible).join('');
      return flags[elements.indexOf(n)].block ? ' '+content+' ' : content;
    }
    const text = visible(document.body).replace(/[ \n\f\r\t]+/g,' ').trim();
    return {flags,text};
  });
}
const chrome = new Chrome();
try {
  await chrome.start();
  for (const [width,height] of [[360,600],[900,500]]) {
    await chrome.send('Emulation.setDeviceMetricsOverride',
      {width,height,deviceScaleFactor:1,mobile:false},chrome.session);
    const expected = await chrome.evaluate(inspect,samples);
    const answers = batch(samples.flatMap(input=>['styles','styled'].map(op=>({op,input,width,height}))));
    for (const [i,{flags,text}] of expected.entries()) {
      assert.deepStrictEqual(answers[i*2].elements,flags,samples[i]);
      assert.equal(answers[i*2+1].text,text,samples[i]);
    }
    console.log('Computed styles and reading order match Chromium at width '+width+' for '+samples.length+' pages');
  }
} finally { await chrome.close(); }
const [closed,open,info] = batch([
  {op:'styled',input:'<details><summary>Facts</summary>private<button>Do</button></details>'},
  {op:'styled',input:'<details open><summary>Facts</summary>more<button>Do</button></details>'},
  {op:'styles',input:'<link rel=stylesheet href=page.css><style>@import "secondary"; p:future {display:none} div {display:var(--d)}</style>'}
]);
assert.equal(closed.text,'Facts');
assert.equal(closed.items.length,1);
assert.deepEqual(open.items.map(el=>el.name),['Facts','Do']);
assert.deepEqual([info.external,info.skipped,info.unresolved],[2,1,1]);
