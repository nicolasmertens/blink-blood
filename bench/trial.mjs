// Runs one fresh worker, including a cold request and a warm series.
// The same Node client, clock, CPU affinity and sampler are used on both sides.
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {readFileSync, readdirSync, statSync, realpathSync, createReadStream} from 'node:fs';
import {createInterface} from 'node:readline';
import {hrtime} from 'node:process';
import assert from 'node:assert/strict';
import {Chrome} from '../tests/chrome.mjs';
import {extractLinks, extractSnapshot} from '../tests/reference.mjs';
import {fixture, readGeneratedText, makeLookup} from './fixture.mjs';

const [engine, op, ...args] = process.argv.slice(2);
const [count, warmup, runs] = args.map(Number);
assert.ok(['blood','compact','chrome'].includes(engine) && ['links','snapshot','innertext','lookup'].includes(op));
assert.ok([count,warmup,runs].every(n=>Number.isSafeInteger(n) && n>0 && n<=8192));
const reuse = op==='lookup';
const page = reuse ? fixture(count,0) : '';
const pages = Array.from({length:8},(_,i)=>reuse
  ? '#r'+String(count-8+i).padStart(5,'0')+' > a[href]' : fixture(count,i));
const reader = engine==='compact' ? 'build/reader-small' : 'build/reader';
const exe = realpathSync(engine==='chrome' ? process.env.CHROME : reader);
const cpuList = pid => readFileSync('/proc/'+pid+'/status','utf8').match(/^Cpus_allowed_list:\s*(\S+)/m)[1];
const cpu = cpuList('self');
assert.match(cpu,/^\d+$/,'Run with taskset -c on a single logical CPU');
const digest = value => createHash('sha256').update(value).digest('hex');
const now = () => hrtime.bigint();
const us = start => Number((now()-start)/1000n);

// Include descendants forked by any thread, including zygotes and utilities.
// Retry transient exits. Permission errors invalidate the whole comparison.
function footprint(root) {
  for (let attempt=0; ; attempt++) {
    const seen = new Set();
    let pssKiB = 0, privateKiB = 0;
    function visit(pid) {
      if (seen.has(pid)) return;
      seen.add(pid);
      const dir = '/proc/'+pid;
      assert.equal(cpuList(pid),cpu);
      const rollup = readFileSync(dir+'/smaps_rollup','utf8');
      for (const [label, add] of [['Pss', v=>pssKiB+=v], ['Private_Clean', v=>privateKiB+=v],
                                 ['Private_Dirty', v=>privateKiB+=v]]) {
        const match = new RegExp('^'+label+':\\s+(\\d+) kB','m').exec(rollup);
        assert.ok(match, 'missing '+label);
        add(Number(match[1]));
      }
      for (const task of readdirSync(dir+'/task')) {
        const kids = readFileSync(dir+'/task/'+task+'/children','utf8').trim();
        if (kids) for (const child of kids.split(/\s+/)) visit(Number(child));
      }
    }
    try {
      visit(root);
      if (engine === 'chrome') assert.ok(seen.size > 1, 'missing Chrome children');
      return {processes:seen.size, pssKiB, privateKiB};
    } catch (e) {
      if (attempt === 4 || !['ENOENT','ESRCH'].includes(e.code)) throw e;
    }
  }
}

class Reader {
  constructor() {
    this.proc = spawn(exe, [reuse ? 'session' : 'batch'], {env: {LANG:'C.UTF-8', PATH:'/usr/bin:/bin'},
      stdio:['pipe','pipe','inherit']});
    this.exited = once(this.proc,'exit');
    this.responses = createInterface({input:this.proc.stdout})[Symbol.asyncIterator]();
  }
  async start() { if (reuse) this.loaded = await this.send({op:'load',input:page}); }
  async request(input) {
    return this.send(reuse ? {op:'first',selector:input} : {op,input});
  }
  async send(frame) {
    this.proc.stdin.write(JSON.stringify(frame)+'\n');
    const {value,done} = await this.responses.next();
    if (done) throw new Error('incomplete reader response');
    return JSON.parse(value);
  }
  async close() {
    this.proc.stdin.end();
    assert.equal((await this.exited)[0],0);
  }
}

class Browser extends Chrome {
  async start() {
    await super.start();
    const fn = reuse ? makeLookup : op === 'links' ? extractLinks : op === 'innertext' ? readGeneratedText : extractSnapshot;
    const {result} = await this.send('Runtime.evaluate',
      {expression:'('+fn.toString()+')'+(reuse?'()':''),returnByValue:false},this.session);
    this.fn = result.objectId;
    assert.ok(this.fn);
    if (reuse) this.loaded = await this.request(page);
  }
  async request(input) {
    const {result,exceptionDetails} = await this.send('Runtime.callFunctionOn',{
      objectId:this.fn, functionDeclaration:'function(html) { return JSON.stringify(this(html)); }',
      arguments:[{value:input}], returnByValue:true
    },this.session);
    if (exceptionDetails) throw new Error(result.description);
    return JSON.parse(result.value);
  }
}

const size = statSync(exe).size;
const fileHash = createHash('sha256');
const payload = pages.map(p=>digest(p));
assert.equal(new Set(payload).size,8);
assert.equal(new Set(pages.map(p=>Buffer.byteLength(p))).size,1);
const elapsedUs = [], answers = [], samples = [];
const start = now();
const worker = engine === 'chrome' ? new Browser() : new Reader();
try {
  await worker.start();
  if (reuse) assert.equal(worker.loaded.elements,7*count+9);
  let firstUs, bytes;
  for (let i=0; i<1+warmup+runs; i++) {
    const idx = i % pages.length;
    const t = now();
    const response = await worker.request(pages[idx]);
    const duration = us(t);
    if (i===0) firstUs = us(start);
    if (i>warmup) elapsedUs.push(duration);
    assert.ok(response && !response.error);
    if (reuse) assert.ok(Number.isInteger(response) && response>0);
    else if (op==='links') assert.equal(response.length,count+1);
    else if (op==='snapshot') assert.equal(response.items.length,2*count+2);
    else {
      assert.equal(typeof response,'string');
      assert.ok(response.startsWith('Birds\n') && response.endsWith('\nIndex') && !response.includes('omitted'));
      assert.equal(response.split('Marsh & meadow.').length,count+1);
    }
    // Validation and memory sampling are outside request timing.
    const wire = JSON.stringify(response);
    if (i===0) bytes = Buffer.byteLength(wire);
    assert.equal(Buffer.byteLength(wire),bytes);
    const answer = digest(wire);
    if (answers[idx]) assert.equal(answer,answers[idx]);
    answers[idx] = answer;
    if (i===0 || i===warmup || i===warmup+Math.floor(runs/2) || i===warmup+runs) {
      samples.push(footprint(worker.proc.pid));
    }
  }
  assert.equal(new Set(answers).size,Math.min(pages.length,1+warmup+runs));
  for await (const buf of createReadStream(exe)) fileHash.update(buf);
  const hash = fileHash.digest('hex');
  console.log(JSON.stringify({engine,op,count,cpu,node:process.version,executableBytes:size,
    executableSha256:hash,htmlBytes:Buffer.byteLength(page || pages[0]),answerBytes:bytes,
    ...(reuse ? {loaded:{sha256:digest(page),elements:worker.loaded.elements,selectorBytes:Buffer.byteLength(pages[0])}} : {}),
    payload,answers,firstUs,elapsedUs,samples}));
} finally { await worker.close(); }
