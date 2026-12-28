import {Chrome} from './chrome.mjs';
import {batch, compare} from './common.mjs';
import assert from 'node:assert/strict';

const pages = [
  '<!doctype html><html lang="en-US"><title>Index</title><body><main>'
    + '<h1 id="Hello">Birds</h1><article id="3-4" class="A\tb   c">'
    + '<h2>Title</h2><p class="lead">One <a href="/abc?name=X" rel="NEXT">Next</a>'
    + '<p data-area="NY-C" class="b">Two <a href="" id="a:b">Again</a></p>'
    + '<aside><p data-area="aBc">Side<ul><li>A<li class=b>B<li>C<li class=b>D<li>E</ul></aside>'
    + '</article><article hidden><h2></h2><p> </p><p><!-- empty --></p></article>'
    + '<input disabled type="TEXT"><form method="POST"><button type="submit">Continue</button></form></main>',
  '<!doctype html><svg viewBox="1 2 3 4"><linearGradient/><circle/><circle id="C"/><a href="#C"/>'
    + '<foreignObject><p lang=nl>Hi</p></foreignObject></svg><math><mi>A</mi></math>'
    + '<table><tr><th>One<th>Two<tr><td>a<td>b<tr><td>c<td>d</table>',
  '<body><main class="a b"><h1 id="hello">One</h1><p class="A b"><a href>1</a></p>'
    + '<p class="B"><a>2</a><a href="#three">3</a></p><p id="a:b">Text</p></main>',
  '<!doctype html><div class="🌱" id="Å"><span data-key="AbC a Z">A</span><em>é</em>'
    + '<span data-key="x-y" class="a:b">C</span><b data-key="">z</b><span>hey</span></div>'
];
const selectors = [
  '*','html','HTML > body',':root',':scope > head', ':root > :last-child', 'body *',
  'article, a[href], h1', 'article, article, article p', '#Hello', '#hello', '#\\33 -4',
  '#a\\:b', '.a\\:b','.🌱','#Å', '.a.b', 'main/**/.a', 'article#\\33 -4.A.b.c',
  'P.lead', 'a:link', 'a:any-link', '[hidden]', '[TYPE=text]', '[type="text" i]',
   '[data-area^="ny" i]','[data-area$="C"]','[data-area*="b" i]',
  '[lang|=en]', '[href=""]', '[href^=""]', '[href*=""]', '[href$=""]',
  '[href*="name="]', '[class~=b]', '[class~=A]', '[class="A b" i]', '[class~="A b"]',
  '[rel~=next]', '[method=post]', '[data-key=""]', '[data-key|=x]', '[data-key~=a]',
  'svg [id]', 'svg linearGradient','svg lineargradient','svg[viewBox]', 'svg[viewbox]',
  'p:empty', ':only-child', ':only-of-type', 'p:first-child', 'p:last-child', 'p:first-of-type',
  'article :last-of-type','article :nth-last-of-type(2)', ':nth-child(1)', ':nth-child(n)',
  'li:nth-child(odd)', 'li:nth-child(2n + 1)', 'li:nth-child(+n-2)',
  'li:nth-child(-n + 2)', 'li:nth-child(3n- 2)', 'li:nth-child(0n+2)',
  'li:nth-last-child(odd)', 'li:nth-of-type(even)', 'li:nth-last-of-type(-n+2)',
  ':nth-child(2 of .b)', ':nth-last-child(1 of :is(p, li))', 'tr:nth-child(n + 2) td:first-child',
  'body :is(a, area)[href]', ':where(article, main) :not(h1,h2)', 'a:not([href])',
  'a:not(main > a)', 'li:not(:first-child,:last-child)', 'li:nth-child(even of :not(:empty))',
  'article:has(> p > a[href])', 'article:has(h2, h3)', 'h1:has(+ article.A)',
  'p:has(~ aside > ul)', 'li:has(+ li.b)', 'li:has(~ li.b)', 'p:has(a:not([href]))',
  'body:not(:has(> h2))','article + article h2', 'main:has(> article + article[hidden])',
  'article:has(> aside li.b) > p:has(a)', ':is(main > article, table) :is(td, a)',
  ':not(:is(:root, head, body))', 'div > :nth-child(odd of span,b)', 'a, a, :link, *'
];
for (const a of ['main','article','li','.b','*',':not(.b)']) {
  for (const axis of [' ', ' > ', ' + ', ' ~ ']) {
    for (const b of ['p','a','li','.b','*',':nth-child(2n)']) selectors.push(a+axis+b);
  }
}
const chrome = new Chrome();
try {
  await chrome.start();
  for (const input of pages) {
    const expected = await chrome.evaluate((html, selectors) => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const ids = new Map([...doc.querySelectorAll('*')].map((el,i)=>[el,i+1]));
      return selectors.map(s=>[...doc.querySelectorAll(s)].map(el=>ids.get(el)));
    }, input, selectors);
    compare('Chromium selectors on page ' + pages.indexOf(input),
       selectors.map(selector=>({op:'ids',selector,input})), expected);
  }
  const invalid = ['', ' ', '#42', 'a,', ',li', 'a >', 'div > > p', 'a..b', '::', 'a[',
    '[a=]','[type="text" s]', '[a===b]', 'a[x="a" q]', 'li:nth-child()', ':nth-child(n 1)', ':nth-child(1 2)',
    ':nth-child(2n + -2)', ':nth-child(2.1n)', ':nth-of-type(2 of a)', ':not()', ':has(:has(a))',
    'div)','.a > + p','a#', '* p#x.', 'span + > div'];
  const rejected = await chrome.evaluate(list => list.map(s=>{
    try { document.querySelectorAll(s); return false; }
    catch (e) { return e.name === 'SyntaxError'; }
  }), invalid);
  const responses = batch(invalid.map(selector=>({op:'ids',input:'',selector})));
  for (const [i,s] of invalid.entries()) {
    assert.equal(rejected[i], true, 'reference accepted ' + s);
    assert.equal(responses[i].error,'selector','port accepted ' + s);
  }
  console.log('Malformed selectors rejected consistently');
} finally { await chrome.close(); }
