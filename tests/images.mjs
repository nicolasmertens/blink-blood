// Adapted two-dimensional checks from html_srcset_parser_test.cc.
// Copyright 2014 The Chromium Authors. See licenses/Chromium.txt.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {batch, compare} from './common.mjs';

const cases = JSON.parse(execFileSync('python3',
  ['tests/image_cases.py', process.argv[2]], {encoding:'utf8'}));
assert.equal(cases.length, 96);
const input = 'data:,a 150w, data:,b 400w 100h';
cases.push([{op:'srcset',input,width:100,height:100,fit:'cover'}, {url:'data:,b',density:1}]);
cases.push([{op:'srcset',input,width:100}, {url:'data:,a',density:1.5}]);
const actual = batch(cases.map(([req])=>req));
for (const [i,[req,expected]] of cases.entries()) {
  // GTest compares floats, including the +infinity result for width zero.
  if (expected.density !== null) expected.density = Math.fround(expected.density);
  for (const [key,value] of Object.entries(expected)) {
    assert.equal(actual[i][key], value, key + ' #' + i + ': ' + JSON.stringify(req)
      + '\nactual ' + JSON.stringify(actual[i]) + ' expected ' + JSON.stringify(expected));
  }
}
console.log('Blink image selection matched ' + cases.length + ' cases');
const requests = [], expected = [];
for (const dpr of [.25, 1, 1.01, 1.5, 2, 2.01, 3, 10]) {
  for (const width of [1, 9.5, 320, 400, 640, 800]) {
    const sizes = [400, 800, 200, 400, 1600, 1000];
    const items = sizes.map((n,i)=>({url:'x'+i, width:n, height:-1, from_src:false,
      density:Math.fround(n/width)}));
    items.sort((a,b)=>a.density-b.density);
    requests.push({op:'srcset', input:sizes.map((n,i)=>'x'+i+' '+n+'w').join(', '), width, dpr, src:'unused'});
    expected.push(items.find(img=>img.density >= Math.fround(dpr)) || items.at(-1));
  }
}
compare('stable order and pixel density boundaries',requests,expected);
