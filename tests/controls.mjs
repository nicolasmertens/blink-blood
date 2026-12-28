import {Chrome} from './chrome.mjs';
import {compare} from './common.mjs';

const pages = [
  '', '<form id=f><label for=query>Search</label><input id=query type=search name=q required><button>Go</button></form>',
  '<label>Count <input type=number></label><textarea aria-label="Notes"></textarea>',
  '<input type=hidden name=skip><input TYPE=TeXt placeholder=City><button type=button>Pick <b>one</b></button>',
  '<form><button>First</button><button>Second</button><input type=submit><button type=reset>Last</button></form>',
  '<form id=f><input required disabled><input checked><button disabled>A</button><button>B</button><button type=button>C</button></form>',
  '<form id=f><input type=radio name=g checked><input type=radio name=g checked><input type=radio name=h></form>',
  '<input form=f name=g type=radio checked><form id=f><input name=g type=radio checked><input name=g type=radio></form>',
  '<input form=f><form id=f><input form=missing><input form=""><input></form><button form=f>Next</button>',
  '<input type=radio name=a><input type=radio name=A checked><input type=radio checked><input type=radio>',
  '<fieldset disabled><legend><input></legend><legend><input></legend><select><option>hello<option>another</select></fieldset>',
  '<fieldset disabled><div></div><legend><fieldset><input></fieldset></legend><fieldset><legend><input></legend><input></fieldset></fieldset>',
  '<fieldset disabled><fieldset disabled><legend><input></legend></fieldset></fieldset>',
  '<select disabled><option>A<optgroup disabled><option>B<option selected>C</select>',
  '<select disabled><optgroup><option>A<option>B</optgroup></select><optgroup disabled><option>test</optgroup><fieldset disabled><option>test2</fieldset>',
  '<option selected disabled>A<optgroup><option>B</optgroup><output></output><object></object><progress></progress>',
  '<form><select size=2><option>1<option>2</select><select required><option disabled>1<option>2</select></form>',
  '<select><option selected>A<option selected>B<option selected>C</select><select size="+2zz"><option>A</select>',
  '<select><option label=" Header ">A<option>B<script>ignored</script> C</select>',
  '<select><optgroup disabled><option>A</optgroup><optgroup><option>B<option>C</optgroup></select>',
  '<select multiple><option selected>A<option selected disabled>B<option>C</select>',
  '<select><div><option><b>Bold</b> choice</option></div><hr><option>plain</select>',
  '<progress value=1></progress><progress></progress><datalist><option>A<option selected>B</datalist>',
  '<button disabled>Hi</button><input type=color required><input type=range required><input type=reset required><input type=image required><input type=file required>',
  '<form><input type=unknown required><textarea required readonly></textarea><input type=hidden required><input type=button required></form>',
  '<input type=text name=city value=Munich><textarea name=note>Sample data</textarea><input type=checkbox name=sites checked>'
];
for (let mask=0;mask<64;mask++) {
  let html = '<form><select name=birds'+(mask&1?' multiple':'')+(mask&2?' disabled':'')+'>';
  for(let i=0;i<4;i++) html+='<option'+(mask&1<<(2+i)?' selected':'')+(i===0?' disabled':'')+'>'+i;
  pages.push(html+'</select></form>');
}
const selectors = [':enabled',':disabled',':checked',':required',':optional',':default',':indeterminate',
  'form:has(:required)', 'input:checked:not(:disabled)', 'select:has(option:checked)',
  ':is(button,input):enabled','option:checked + option','fieldset:disabled :enabled','*:not(:disabled)'];
function reference(pages,selectors) {
  return pages.map(input=>{
    const d = new DOMParser().parseFromString(input,'text/html');
    const ids = new Map([...d.querySelectorAll('*')].map((e,i)=>[e,i+1]));
    const all = s=>[...d.querySelectorAll(s)];
    const norm = s=>s.replace(/[ \n\f\r\t]+/g,' ').replace(/^ | $/g,'');
    const controls = all('input:not([type=hidden]), button, textarea, select').map(e=>{
      const label = e.getAttribute('aria-label') || e.labels?.[0]?.textContent
        || (e.localName==='button' && e.textContent) || e.getAttribute('placeholder') || '';
      return {id:ids.get(e),owner:ids.get(e.form)??0,kind:e.type,name:e.name,label:norm(label),
        disabled:e.matches(':disabled'),required:e.matches(':required'),checked:e.matches(':checked'),
        options:[...(e.options??[])].map(o=>({
          id:ids.get(o),label:o.label,selected:o.selected,disabled:o.matches(':disabled')
        }))};
    });
    return {controls,queries:selectors.map(s=>all(s).map(e=>ids.get(e)))};
  });
}
const chrome = new Chrome();
try {
  await chrome.start();
  const expected = await chrome.evaluate(reference,pages,selectors);
  compare('Chromium initial form state', pages.map(input=>({op:'controls',input})),expected.map(e=>e.controls));
  compare('Chromium form selectors', pages.flatMap(input=>selectors.map(selector=>({op:'ids',input,selector}))),
    expected.flatMap(e=>e.queries));
} finally { await chrome.close(); }
