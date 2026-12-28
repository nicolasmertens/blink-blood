import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {batch, compare} from './common.mjs';
import {Chrome} from './chrome.mjs';

const cases = JSON.parse(execFileSync('python3',
  ['tests/sizes_cases.py',process.argv[2]], {encoding:'utf8'}));
assert.equal(cases.filter(([q])=>q.op==='sizes').length,157);
assert.equal(cases.filter(([q])=>q.op==='length').length,94);
const values = batch(cases.map(([req])=>req));
for (const [i,[q,want]] of cases.entries()) {
  const x = values[i];
  if (q.op==='sizes') {
    assert.equal(typeof x.width,'number');
    assert.deepEqual([Math.fround(x.width),x.height,x.fit],[Math.fround(want[0]),want[1],want[2]],q.input);
  } else if (want===null) assert.equal(x,null,q.input);
  else assert.ok(typeof x==='number' && Math.abs(x-want)<=want*1e-6,q.input+' resulted in '+x);
}
console.log('Blink sizes and math vectors matched '+cases.length);

const media = ['screen','print','print, screen','all and (min-width:40em)','not screen',
  '(min-width: 500px)','(max-height: 600px)','not (max-width: 100px)',
  '(width >= 400px)', '(300px < width <= 900px)', '(1100px > width >= 480px)',
  '(width: 500px)','(height)','(orientation: portrait)','(orientation: landscape)',
  '(max-aspect-ratio: 1/1)','(min-aspect-ratio: 4/3)','(resolution: 192dpi)',
  '(min-resolution: 1.5dppx)', '(prefers-color-scheme: dark)','(prefers-color-scheme: light)',
  '(width < 400px) or (height >= 600px)','((min-width: 800px) or (min-height: 500px)) and (orientation: portrait)',
  '(unsupported-feature)', 'not (unsupported-feature)', '(width: calc(250px + 250px))'];
const candidates = [
  '<img src="fallback" srcset="a 1x, b 2x, c 3x">',
  '<img src="a" srcset="b 2x, c 3x">',
  '<img src="a" srcset="b 1.01x, c 3x">',
  '<img src="a" srcset="bad 2e, b 1.25x, c 2.5x">',
  '<img src="a" srcset="b 1x, c 1x, d 2x">',
  '<img src="fallback" srcset="sm 200w, md 400w, lg 800w, xl 1600w" sizes="(max-width: 500px) 50vw, 75vw">',
  '<img src="fallback" srcset="s 160w, m 640w, l 1024w" sizes="min(50vw, 400px)">',
  '<picture><source media="(min-width: 600px)" srcset="w 1x, ww 2x"><img src="n" srcset="nn 2x"></picture>',
  '<picture><source type="text/plain" srcset="bad"><source type="image/webp" srcset="first"><img src="last"></picture>',
  '<picture><source media="(orientation: portrait)" srcset="p 300w, pp 600w" sizes="50vw"><img src="l"></picture>'
];

// Resolve only generated object URLs in a fresh page. The candidates are
// deliberately distinct to avoid the browser's loaded-resource preference.
async function actualImages(list) {
  const results = [];
  for (const html of list) {
    const template = document.createElement('template');
    template.innerHTML = html;
    const root = template.content;
    const names = new Map();
    function url(key) {
      const data = '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"/>';
      const value = URL.createObjectURL(new Blob([data],{type:'image/svg+xml'}));
      names.set(value,key);
      return value;
    }
    const img = root.querySelector('img');
    for (const el of root.querySelectorAll('img,source')) {
      if (el.hasAttribute('src')) el.setAttribute('src',url(el.getAttribute('src')));
      if (el.hasAttribute('srcset')) el.setAttribute('srcset',el.getAttribute('srcset')
        .replace(/(^|,\s*)([a-z]+)/g,(_,sep,key)=>sep+url(key)));
    }
    const tree = root.firstElementChild;
    document.body.append(tree);
    try {
      await img.decode();
      const key = names.get(img.currentSrc);
      if (!key) throw new Error('no matching object URL for '+html);
      results.push(key);
    } finally {
      tree.remove();
      for (const u of names.keys()) URL.revokeObjectURL(u);
    }
  }
  return results;
}
const chrome = new Chrome();
try {
  await chrome.start();
  for (const [width,height,dpr] of [[320,600,1],[500,500,2],[800,480,1.5],[1200,900,3]]) {
    await chrome.send('Emulation.setDeviceMetricsOverride',
      {width,height,deviceScaleFactor:dpr,mobile:false},chrome.session);
    const metrics = await chrome.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio]);
    assert.deepEqual(metrics,[width,height,dpr]);
    const env = {width,height,dpr};
    const expected = await chrome.evaluate(list=>list.map(q=>matchMedia(q).matches),media);
    compare('Chromium screen queries '+width,media.map(input=>({op:'media',input,...env})),expected);
    const selected = await chrome.evaluate(actualImages,candidates);
    const result = batch(candidates.map(input=>({op:'images',input,...env})));
    for (const [i,answer] of result.entries()) {
      assert.equal(answer.length,1);
      assert.equal(answer[0].url,selected[i],JSON.stringify({input:candidates[i],env,answer,want:selected[i]}));
    }
    console.log('Chromium image choice matched at '+width+'x'+height+' DPR '+dpr);
  }
} finally { await chrome.close(); }
