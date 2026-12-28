import {execFileSync} from 'node:child_process';
import {arch, cpus, platform, release} from 'node:os';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {VERSION, REVISION} from '../tests/chrome.mjs';
import assert from 'node:assert/strict';

const quick = process.argv.includes('--quick');
const settings = quick ? {trials:1,warmup:3,runs:6} : {trials:7,warmup:6,runs:25};
const cpu = readFileSync('/proc/self/status','utf8').match(/^Cpus_allowed_list:\s*(\S+)/m)[1];
assert.match(cpu,/^\d+$/,'Use taskset -c with one allowed CPU');
const meta = {platform:platform(),kernel:release(),arch:arch(),model:cpus()[0].model,
  cpu,node:process.version,chrome:VERSION,revision:REVISION, ...settings};
const binaries = {}, cases = [];
const orders = [
  ['blood','compact','chrome'], ['compact','chrome','blood'], ['chrome','blood','compact'],
  ['chrome','compact','blood'], ['blood','chrome','compact'], ['compact','blood','chrome']
];
for (const count of [8,128,1024]) {
  for (const op of ['links','snapshot','innertext','lookup']) {
    const row = {op, count, blood:[], compact:[], chrome:[]};
    for (let trial=0; trial<settings.trials; trial++) {
      const pair = {};
      const order = orders[(trial+cases.length)%orders.length];
      for (const engine of order) {
        const wrapper = engine!=='chrome' && process.env.BLOOD_TRIAL;
        const args = [engine,op,count,settings.warmup,settings.runs].map(String);
        const proc = wrapper || process.execPath;
        const result = JSON.parse(execFileSync(proc,wrapper ? args : ['bench/trial.mjs', ...args],
          {encoding:'utf8',timeout:120_000}));
        assert.equal(result.cpu,cpu);
        assert.equal(result.node,meta.node);
        assert.equal(result.engine,engine);
        assert.equal(result.op,op);
        assert.equal(result.count,count);
        assert.equal(result.elapsedUs.length,settings.runs);
        assert.equal(result.samples.length,4);
        assert.equal(result.answers.length,8);
        assert.ok(result.firstUs>0 && result.elapsedUs.every(x=>x>0));
        assert.ok(result.samples.every(x=>x.pssKiB>0 && x.privateKiB>0));
        const executable = {bytes:result.executableBytes,sha256:result.executableSha256};
        binaries[engine] ??= executable;
        assert.deepEqual(binaries[engine],executable,'binary changed during benchmark');
        const same = {htmlBytes:result.htmlBytes,answerBytes:result.answerBytes,
          payload:result.payload,answers:result.answers,
          ...(op==='lookup' ? {loaded:result.loaded} : {})};
        row.data ??= same;
        assert.deepEqual(same,row.data,'input or answer differed');
        pair[engine] = {firstUs:result.firstUs, elapsedUs:result.elapsedUs, samples:result.samples};
      }
      for (const engine of order) row[engine].push(pair[engine]);
    }
    cases.push(row);
    console.error(op, count, 'paired trials completed',settings.trials);
  }
}
mkdirSync('build',{recursive:true});
writeFileSync(quick ? 'build/smoke.json':'build/browser.json',JSON.stringify({meta,binaries,cases},null,2)+'\n');
