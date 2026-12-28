// Test-only Chrome for Testing driver. No network listener or existing profile.
import {spawn} from 'node:child_process';
import {mkdtempSync, rmSync, realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';

export const VERSION = '158.0.8127.88';
export const REVISION = '0cefb18236a23db1ebb6b2bc040fbbaf8cbe759e';

export class Chrome {
  constructor() {
    if (!process.env.CHROME) throw new Error('Set CHROME to the chrome-headless-shell executable');
    const exe = realpathSync(process.env.CHROME);
    this.dir = mkdtempSync(join(tmpdir(), 'blink-parity-'));
    this.pending = new Map();
    this.seq = 0;
    this.logs = '';
    this.proc = spawn(exe, [
      '--headless', '--remote-debugging-pipe', '--user-data-dir=' + this.dir,
      '--no-first-run', '--disable-background-networking', 'about:blank'
    ], {env: {HOME: this.dir, LANG: 'C.UTF-8', PATH: '/usr/bin:/bin'},
        stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe']});
    this.proc.stderr.setEncoding('utf8').on('data', x => {this.logs = (this.logs + x).slice(-2000)});
    this.proc.stdio[3].on('error', e => this.abort(e));
    this.proc.once('error', e => this.abort(e));
    this.proc.once('exit', code => this.abort(new Error('Chrome exited (' + code + ') ' + this.logs)));
    let buf = '';
    this.proc.stdio[4].setEncoding('utf8').on('data', chunk => {
      buf += chunk;
      let end;
      while ((end = buf.indexOf('\0')) >= 0) {
        const msg = JSON.parse(buf.slice(0, end));
        buf = buf.slice(end + 1);
        const task = this.pending.get(msg.id);
        if (!task) continue;
        this.pending.delete(msg.id);
        if (msg.error) task.reject(new Error(JSON.stringify(msg.error)));
        else task.resolve(msg.result);
      }
    });
  }

  abort(err) {
    for (const task of this.pending.values()) task.reject(err);
    this.pending.clear();
  }

  send(method, params = {}, sessionId) {
    const id = ++this.seq;
    let timer;
    return new Promise((resolve, reject) => {
      timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('Timeout waiting for ' + method));
      }, 30000);
      this.pending.set(id, {resolve, reject});
      this.proc.stdio[3].write(JSON.stringify({id, method, params, sessionId}) + '\0');
    }).finally(() => clearTimeout(timer));
  }

  async start() {
    this.version = await this.send('Browser.getVersion');
    if (!this.version.product.endsWith('/' + VERSION) || this.version.revision !== '@' + REVISION) {
      throw new Error('Reference build differs: ' + JSON.stringify(this.version));
    }
    const {targetInfos} = await this.send('Target.getTargets');
    const page = targetInfos.find(t => t.type === 'page') || await this.send('Target.createTarget', {url:'about:blank'});
    const {sessionId} = await this.send('Target.attachToTarget', {targetId:page.targetId, flatten:true});
    this.session = sessionId;
    await this.send('Network.enable', {}, this.session);
    await this.send('Network.emulateNetworkConditions', {
      offline:true, latency:0, downloadThroughput:0, uploadThroughput:0
    }, this.session);
    return this;
  }

  async evaluate(fn, ...args) {
    const expression = '(' + fn.toString() + ')(...' + JSON.stringify(args) + ')';
    const {result, exceptionDetails} = await this.send('Runtime.evaluate',
      {expression, awaitPromise:true, returnByValue:true}, this.session);
    if (exceptionDetails) throw new Error(result.description || JSON.stringify(exceptionDetails));
    return result.value;
  }

  async close() {
    if (this.proc.exitCode === null && this.proc.signalCode === null && this.proc.pid) {
      const exited = once(this.proc, 'exit');
      const timer = setTimeout(() => this.proc.kill('SIGKILL'), 4000);
      try {
        this.send('Browser.close').catch(() => {});
        await exited;
      } finally { clearTimeout(timer); }
    }
    rmSync(this.dir, {recursive:true, force:true, maxRetries:3});
  }
}
