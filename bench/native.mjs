// A separate experiment on one translated kernel. Both executables decode
// the same bytes in alternating text and attribute contexts. All final output
// bytes, plus a running length and sampled-byte total, must match.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync, statSync} from 'node:fs';
import {hrtime} from 'node:process';
import assert from 'node:assert/strict';

const quick = process.argv.includes('--quick');
const cpu = readFileSync('/proc/self/status','utf8').match(/^Cpus_allowed_list:\s*(\S+)/m)[1];
assert.match(cpu,/^\d+$/,'Use taskset -c with one allowed CPU');
const digest = value => createHash('sha256').update(value).digest('hex');
const csv = readFileSync('build/upstream/third_party/blink/renderer/core/html/parser/html_entity_names.csv');
assert.equal(digest(csv),'cbe0e84e1991ef897e4acdac48e9856401b6465c1c30b88acf7cb6cf3fe4b305');
const names = csv.toString('ascii').trim().split('\n').map(line=>line.split('"')[1]);
assert.equal(names.length,2231);
const programs = {cpp:'build/adapter', blood:'build/entitybench'};
const binaries = Object.fromEntries(Object.entries(programs).map(([k,path])=>
  [k,{bytes:statSync(path).size,sha256:digest(readFileSync(path))}]));

function run(engine, bytes, passes) {
  const start = hrtime.bigint();
  const result = spawnSync('/usr/bin/time',['-f','%M %U %S',programs[engine],String(passes)],{
    input:bytes,maxBuffer:16*1024*1024,timeout:30_000,env:{LANG:'C',PATH:'/usr/bin:/bin'}});
  const elapsedUs = Number((hrtime.bigint()-start)/1000n);
  assert.equal(result.status,0,result.stderr?.toString() || String(result.error));
  const [maxRssKiB,userSeconds,sysSeconds] = result.stderr.toString().trim().split(' ').map(Number);
  assert.ok(maxRssKiB>0 && Number.isFinite(userSeconds) && Number.isFinite(sysSeconds));
  assert.ok(result.stdout.length>2 && result.stdout.indexOf(10)>0);
  return {out:result.stdout, timing:{elapsedUs,maxRssKiB,userSeconds,sysSeconds}};
}

// A generic deep-equality failure can try to format a diff of two entire
// outputs. Compare all bytes while keeping failure diagnostics bounded.
function sameOutput(actual,reference,context) {
  if (actual.equals(reference)) return;
  let offset=0;
  const n=Math.min(actual.length,reference.length);
  while (offset<n && actual[offset]===reference[offset]) offset++;
  const show=x=>x.subarray(offset,offset+12).toString('hex') || 'EOF';
  assert.fail(context+' at byte '+offset+', Blood '+show(actual)+', C++ '+show(reference));
}

const examples = {
  prose:'In the tall reeds of the estuary, herons and egrets search for food. '
    + 'The footpath turns east towards the open water. Field notes &amp; maps. ',
  mixed:'&amp; &lt; &#65; &#x1F331; &bogus; &copy=1 &notit; &notin; &fjlig; &#128; café &hellip; ',
  names:names.map(n=>'&'+n).join(' ')+' '
};
const cases = [];
for (const [label,pattern] of Object.entries(examples)) {
  const bytes = Buffer.from(pattern.repeat(Math.ceil(131072/Buffer.byteLength(pattern))));
  const passes = quick ? 6 : 128;
  const row = {label,bytes:bytes.length,sha256:digest(bytes),passes,cpp:[],blood:[]};
  // Validate both contexts separately, including permissive EOFs.
  for (const n of [1,2]) {
    const probe = Buffer.concat([bytes,Buffer.from(' &#'+ '9'.repeat(250)+'; &#X &copy')]);
    sameOutput(run('blood',probe,n).out,run('cpp',probe,n).out,label+' context '+n);
  }
  for (let r=0; r<(quick?1:7); r++) {
    const sides = (r+cases.length)%2 ? ['cpp','blood'] : ['blood','cpp'];
    const results = {};
    for (const side of sides) results[side] = run(side,bytes,passes);
    sameOutput(results.blood.out,results.cpp.out,label+' output mismatch');
    const hash = digest(results.blood.out);
    row.outputSha256 ??= hash;
    assert.equal(hash,row.outputSha256);
    for (const side of sides) row[side].push(results[side].timing);
  }
  cases.push(row);
}
console.log(JSON.stringify({cpu,node:process.version,binaries,cases},null,2));
