import {Chrome} from './chrome.mjs';
import {compare} from './common.mjs';
import {readFileSync} from 'node:fs';

const pages = [
  readFileSync('example/page.html','utf8'),
  '<!doctype html><main><article class=x><h2>One</h2><ul><li>A<li><a href=x>Read</a></ul></article>'
    + '<article><h2>Two</h2><ul><li>B<li>C</ul></article></main>',
  '<!doctype html><svg viewBox="0 0 1 1"><path/><foreignObject><p>B</p></foreignObject></svg><math><mi>A</mi></math>',
  '<form><fieldset disabled><legend><input></legend><select><option>First<option>Next</select></fieldset></form>',
  '<table><tr><th>One<th>Two<tr><td>red<td><a href=test>here</a></table>'
];
const selectors = ['*','html','body',':root',':scope',':scope > *',':scope *',':scope + *',
  ':is(:scope, article)',':scope:has(> *)','main :scope > *','article:has(h2)','article > h2',
  'article + article li',':nth-child(2)',':not(:scope)','ul','li','a[href]','li > a','input:disabled',
  'option:checked','svg foreignObject','tr:has(a)','td:last-of-type','main a:not([hidden])'];
const serialization = [...pages,
  '<input checked disabled data-notes="a &amp; b"><img src="local">',
  '<p a=\'&quot;&amp;&lt;&gt;&nbsp;\' title="🌱\tline\nok">&quot;&amp;&lt;&gt;&nbsp;',
  '<textarea>one &amp; &lt;two&gt;</textarea><title>abc &lt; def</title>',
  '<script type=application/json>{"x":"<sup>&"}</script><style>a>b{color:red}</style>',
  '<noscript><b>Text &amp; more</b></noscript><iframe>one < two</iframe>',
  '<b><p>one</b>two</p>three','<svg><a xlink:href="#x">Hi &gt; low</a><circle/></svg>'
];
const chrome = new Chrome();
try {
  await chrome.start();
  const requests = [], expected = [];
  for (const input of pages) {
    const results = await chrome.evaluate((html,list)=>{
      const d=new DOMParser().parseFromString(html,'text/html');
      const nodes=[...d.querySelectorAll('*')];
      const ids=new Map(nodes.map((el,i)=>[el,i+1]));
      const identify=e=>ids.get(e)??0;
      return nodes.map(el=>list.map(selector=>[
        [...el.querySelectorAll(selector)].map(identify),
        identify(el.querySelector(selector)),el.matches(selector),identify(el.closest(selector))
      ]));
    },input,selectors);
    for(const [i,row] of results.entries()) {
      for (const [j,each] of row.entries()) {
        for(const [k,op] of ['ids','first','matches','closest'].entries()) {
          requests.push({op,input,id:i+1,selector:selectors[j]});
          expected.push(each[k]);
        }
      }
    }
  }
  compare('Chromium scoped queries and ancestors',requests,expected);
  const markup = await chrome.evaluate(list=>list.map(input=>{
    const d=new DOMParser().parseFromString(input,'text/html');
    return [...d.querySelectorAll('*')].map(e=>[e.innerHTML,e.outerHTML]);
  }),serialization);
  const output = [], values = [];
  for(const [i,els] of markup.entries()) {
    for(const [j,pair] of els.entries()) {
      for(const [k,op] of ['inner','outer'].entries()) {
        output.push({op,input:serialization[i],id:j+1});
        values.push(pair[k]);
      }
    }
  }
  compare('Chromium HTML serialization',output,values);
} finally { await chrome.close(); }
