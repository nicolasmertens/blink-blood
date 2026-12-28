import {Chrome} from './chrome.mjs';
import {batch, compare} from './common.mjs';
import assert from 'node:assert/strict';

const samples = [
  '', '<table>', '<table>stray<td>One<td>Two<tr><td>Three',
  '<table><caption> First &amp; second </caption><tr><th id="a" scope="col">Name<th>Site<tr><td headers=a>A<td><a href="/a">Wide <b>lake</b></a>',
  '<table><tfoot><tr><td>Last</tfoot><thead><tr><th>Title</thead><tbody><tr><td>Middle</table>',
  '<table><caption>First</caption><caption>Second</caption><tr><td>A<table><td>Inner</table>B</table>',
  '<table><thead><tr><th rowspan=5>x</thead><tbody><tr><td>Y<tr><td>Z</tbody></table>',
  '<table><tbody><tr><td rowspan=0 colspan=2>long<td>A<tr><td>B<tbody><tr><td>new',
  '<table><tr><td>A<td rowspan=3>B<td>C<tr><td colspan=3>D<tr><td>E<td>F',
  '<table><tr><tr><td><tr><td>A<tr><tr>',
];
for (const n of ['-2','-00','+03z','0','  2','0.5','3.14','+x','9999999999999999999999']) {
  samples.push('<table><tr><td rowspan="'+n+'" colspan="'+n+'">A<td>B<tr><td>C<tr><td>D</table>');
}
const grids = [];
for (let mask=0;mask<64;mask++) {
  let top='',bottom='';
  for (let i=0;i<6;i++) {
    if (mask & 1<<i) top+='<td rowspan=2>Y';
    else {top+='<td>X';bottom+='<td>B';}
  }
  grids.push('<table><tr>'+top+'<tr>'+bottom+'<tr><td colspan=3>Left<td colspan=3>Right</table>');
}
grids.push('<table><tr><th colspan=2 rowspan=2>L<th colspan=4>Start<tr><td colspan=3>A<td>B</table>');
grids.push('<table><tr><td>A<td rowspan=0 colspan=2>B<td>C<td colspan=2>D<tr><td>E<td colspan=2>F<td>G<tr><td>H<td>I<td>J<td>K</table>');
samples.push(...grids);

function project(pages) {
  return pages.map(input=>{
    const d = new DOMParser().parseFromString(input,'text/html');
    const ids = new Map([...d.querySelectorAll('*')].map((e,i)=>[e,i+1]));
    const norm = e=>(e?.textContent??'').replace(/[ \r\n\t\f]+/g,' ').replace(/^ | $/g,'');
    return [...d.querySelectorAll('table')].map(table=>{
      const rows = [], occupied = new Map();
      let columns = 0;
      for (const tr of table.rows) {
        const section = tr.parentElement;
        const cells = [];
        let column = 0;
        const index = tr.sectionRowIndex;
        const left = section.rows.length - index;
        for (const el of tr.cells) {
          const key = x=>ids.get(section)+':'+index+':'+x;
          while (occupied.has(key(column))) column++;
          const row_span = Math.min(left,el.rowSpan || left);
          const col_span = el.colSpan;
          for (let y=index+1;y<index+row_span;y++) {
            for(let x=column;x<column+col_span;x++) occupied.set(ids.get(section)+':'+y+':'+x,el);
          }
          cells.push({id:ids.get(el),column,col_span,row_span,header:el.localName==='th',
            scope:el.getAttribute('scope')??'',headers:el.headers,text:norm(el)});
          column+=col_span;
        }
        columns=Math.max(columns,column);
        rows.push({id:ids.get(tr),section:ids.get(section),cells});
      }
      return {id:ids.get(table),caption:norm(table.caption),columns,rows};
    });
  });
}

// Independent layout check. Only the six-column synthetic grids are
// attached to the live page. No page resources or scripts are involved.
function geometry(pages) {
  document.head.innerHTML='<style>table{table-layout:fixed;border-spacing:0;width:600px}</style>';
  return pages.map(input=>{
    document.body.innerHTML=input;
    const table=document.querySelector('table');
    const cols=document.createElement('colgroup');
    cols.span=6;
    table.prepend(cols);
    const origin=table.getBoundingClientRect().left;
    return [...table.rows].map(row=>[...row.cells].map(el=>{
      const box=el.getBoundingClientRect();
      return [(box.left-origin)/100,box.width/100];
    }));
  });
}
const chrome = new Chrome();
try {
  await chrome.start();
  const expected = await chrome.evaluate(project,samples);
  compare('Chromium table structure',samples.map(input=>({op:'tables',input})),expected);
  const positions = await chrome.evaluate(geometry,grids);
  const got = batch(grids.map(input=>({op:'tables',input})));
  for (const [i,[table]] of got.entries()) {
    assert.equal(table.columns,6);
    assert.deepEqual(table.rows.map(row=>row.cells.map(cell=>[cell.column,cell.col_span])),positions[i],grids[i]);
  }
  console.log('Verified physical cell positions in '+grids.length+' six-column layouts');
} finally { await chrome.close(); }
