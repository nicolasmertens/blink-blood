import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {compare} from './common.mjs';
import {Chrome} from './chrome.mjs';

// Independent enumeration. Never take the input names from the port's own table.
const names = JSON.parse(execFileSync('python3', ['-c',
  'import html.entities as h,json; print(json.dumps(sorted(h.html5)))'
], {encoding:'utf8'}));
assert.equal(names.length, 2231);
const inputs = names.flatMap(k => k.endsWith(';') ? ['&'+k] :
  ['&'+k, '&'+k+'x', '&'+k+'9', '&'+k+'=', '&'+k+'!']);
inputs.push('&am', '&&', '&notit;', '&a;', '&zz;', '&#x;', '&#;', '&#X', '&#xDFFF;',
  '&#1114111;', '&#1114112;', '&#' + '9'.repeat(1000), 'Ω&#x1f603z', 'a&#X20AC;b');
for (let i=0; i<256; i++) inputs.push('&#'+i+';', '&#x'+i.toString(16)+'!');
const chrome = new Chrome();
try {
  await chrome.start();
  for (const op of ['decode', 'attribute']) {
    const expected = await chrome.evaluate((op, inputs) => inputs.map(s => {
      const t = document.createElement('template');
      t.innerHTML = op === 'decode' ? '<i>'+s+'</i>' : '<i data-k="'+s+'"></i>';
      const node = t.content.firstChild;
      return op === 'decode' ? node.textContent : node.getAttribute('data-k');
    }), op, inputs);
    compare('Chromium ' + op, inputs.map(input => ({op, input})), expected);
  }
} finally { await chrome.close(); }
