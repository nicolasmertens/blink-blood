import {Chrome} from './chrome.mjs';
import assert from 'node:assert/strict';
import {batch, compare} from './common.mjs';

// Compare structure as well as output. A flattened-text check would miss
// a bad parent link, discarded duplicate, extra template child or fake tag.
const samples = [
  '<!doctype html><!doctype foo><p>A<table>', '<!doctype foo><!doctype html><p>A<table>',
  '', '   ', '<!DOCTYPE html>', 'Hello', '\r\nhello\n', '1 < 2 & 3 > 2',
  '<html lang=EN><head><title> Pic &amp; text </title></head><body id=main>Hi',
  '<meta name="color" content=#abcdef><link rel=canonical href="about:blank"><h1>Title',
  '<title>R&amp;D <i>literally</i></title><p>one<p>two',
  '<p><b>open</b>&copy 2018</p>', '<div a=1 A=2 b c=3>ok</div>',
  '<a HREF="/?a=1&amp;b=2" href=other download>One <b>two</b>.</a>',
  '<a href="/hi"/>word<span title=">">!</span>', '<input value=foo/>',
  '<p a="x\r\nz" b="a\rb">か😃</p>', '<p id="a\0b">c\0d</p>',
  '<!doctype html><a href="x&notit;" aria-label="&#x41;">&notit;</a>',
  '<!-- <a>ghost</a> --><a href=x>live</a>', '<!--><p>ok', '<!----><b/>x',
  '<!--bad--!><p>x</p>', '<!unknown><p>x</p>', '<p>before<!-bad>after',
  '<p>\n<em>left</em>💡<br>right</p>', '<p>kept<a href="unfinished',
  '<p>one<div>two</div>three', '<p>a</p></p><p>b', '<p>1<xxx>2</xxx></p>',
  '<pre>\r\nHello\n</pre><listing>\rhi', '<textarea>\n&amp;<x>here</textarea>',
  '<script>if (a < 2) "<a>";</script><div>after</div>',
  '<body><script><!--<script></script>--></script><p>end',
  '<style>.a { content:"<&amp;"; }</style><p>text',
  '<iframe>no <a>child</a>&amp;</iframe><br></br>',
  '<xmp>raw &amp; </XMP><plaintext>plain</plaintext>',
  '<template><p>x</p><template><a>inside</a></template></template><p>outside',
  '<p><template><style></template></style><b>x</b></template>good</p>',
  '<body><noscript><a href="/plain">plain</a></noscript></body>',
  '<ul><li>a<li>b<ul><li>c</ul><li>d</ul>',
  '<dl><dt>word<dd>meaning<dt>more<dd>rest</dl>',
  '<select><optgroup label="A"><option value=a>A<option>B<optgroup label=B><option>C</select>',
  '<h1>one<h2>two</h3><section>text',
  '<form><label for=q>City</label><input id=q disabled><button>Pick</button></form>',
  '<table><tr><th>A<th>B<tr><td>a<td>b</table>',
  '<table><td>red<td>white<tr><td>blue</table>',
  '<table><col><col><thead><tr><th>Title<tbody><tr><td>1<tfoot><tr><td>End</table>',
  '<table><caption>One</caption><tbody><tr><td><table><tr><td>A</table></table>',
  '<select><selectedcontent>x</selectedcontent><option>a<option>b',
  '<select><selectedcontent>old</selectedcontent><selectedcontent>old</selectedcontent><option>a<option selected><b>B</b>!',
  '<select multiple><selectedcontent>left</selectedcontent><option selected>a<option selected>b',
  '<select size=2><selectedcontent>left</selectedcontent><option>a<option>b',
  '<select><button><selectedcontent></button><option disabled>a<option>b',
  '<select><selectedcontent></selectedcontent><optgroup disabled><option>a<optgroup><option>b',
  '<select><selectedcontent></selectedcontent><option selected>a<option selected>b',
  '<select><selectedcontent></selectedcontent><option><i>abc</i>def</select><p>tail',
  '<select><option>X<selectedcontent>inside</selectedcontent><option>Y',
  '<template><svg><template></template></svg></template><p>end',
  '<template><svg><foreignObject><template></template></foreignObject></svg></template><p>end',
  '<template><svg><![CDATA[</template>]]></svg></template><p>end',
  '<body><table><tr><th><svg><th><foreignObject><i></th>After',
  '<table>a<tr><td><svg><![CDATA[&amp;]]></svg></table>',
  '<video><source src="clip"><track>Caption</video>', '<picture><source srcset="a 1x"><img src="b"></picture>',
  '<html><body data-key="1"><a disabled="" lang=fr>Bonjour</a></body></html>',
  '<div>two < 3 and </', '<p>one</3>two', '<p>hello</p><!-- unclosed',
  '<input type=checkbox checked><input selected><hr>', '<div><input><wbr><span></span></div>',
  '<!DOCTYPE html>\n<html>\n<head>\n<title>Test</title>\n</head>\n<body>\nPage\n</body>\n</html>\n'
];
let seed = 123456;
function pick(list) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return list[seed % list.length];
}
const text = ['A', 'Ångström', '&notit;', '&fjlig;', '&#x1F680;', '⛰', ' a\r\nb ', '1 < 2', '<!-- note -->', '', 'café'];
function fragment(depth) {
  if (depth === 0) return pick(text);
  const tag = pick(['span','i','b','code','em','small','strong','sup','sub','custom-tag']);
  const attrs = pick(['', ' ID=X id=y', ' title="1 > 0"', ' a b c=', ' data-k="&not=2"', ' data-k=x/y', ' lang=nl', " title='😀'"]);
  return '<'+tag+attrs+'>'+pick(text)+fragment(depth - 1)+pick(text)+'</'+tag+'>';
}
for (let i=0; i<250; i++) {
  samples.push('<!doctype html><article><h2>'+pick(text)+'</h2><p>'+fragment(1+i%8)+'</p><p>'+fragment(i%5)+'</p></article>');
}
const chrome = new Chrome();
try {
  await chrome.start();
  const expected = await chrome.evaluate(inputs => inputs.map(input => {
    const doc = new DOMParser().parseFromString(input, 'text/html');
    const nodes = [...doc.querySelectorAll('*')];
    const ids = new Map(nodes.map((el, i) => [el, i+1]));
    return nodes.map((el, i) => ({
      id:i+1, parent:ids.get(el.parentElement) ?? 0, tag:el.localName,
      attributes:[...el.attributes].map(a => ({name:a.name, value:a.value})),
      text:el.textContent
    }));
  }), samples);
  compare('Chromium HTML tree', samples.map(input => ({op:'tree', input})), expected);

  // The fragment fast path uses text rather than attribute semantics in
  // ScanHTMLCharacterReference. This port always uses the normal tokenizer.
  const short = '<a href="x&notit;" aria-label="&#x41;">&notit;</a>';
  const full = '<!doctype html>' + short;
  const [fragmentHref, documentHref] = await chrome.evaluate(inputs => inputs.map(s =>
    new DOMParser().parseFromString(s, 'text/html').querySelector('a').getAttribute('href')
  ), [short, full]);
  assert.equal(fragmentHref, 'x¬it;');
  assert.equal(documentHref, 'x&notit;');
  const [fragment, doc] = batch([short, full].map(input => ({op:'tree', input})));
  assert.deepEqual(fragment, doc);
  assert.equal(fragment.at(-1).attributes[0].value, documentHref);
  console.log('Known difference confirmed: ambiguous reference in fragment fast path');
} finally { await chrome.close(); }
