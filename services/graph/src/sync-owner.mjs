import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { GraphError } from './contracts.mjs';

// One process owns all reads and writes of a C2 store. No competing .rl openers.
export class SyncOwner {
  constructor(storePath, owner) { this.storePath = storePath; this.owner = owner; this.sequence = 0; this.busy = false; this.closed = false; this.child = null; }
  async start() {
    if (this.closed) throw new GraphError('engine_unavailable', 'Owner stopped.', 503);
    if (this.child) return;
    const child = fork(fileURLToPath(new URL('./sync-owner-worker.mjs', import.meta.url)), [], { stdio: ['ignore','ignore','ignore','ipc'], windowsHide: true, execArgv: [], env: { ...process.env, RELATE_DURABILITY_MODE: 'full' } });
    this.child = child;
    child.on('exit', () => { if (this.child === child) this.child = null; });
    child.on('error', () => { if (this.child === child) this.child = null; });
    try { await this.send('init', { storePath: this.storePath, owner: this.owner }, 10000); }
    catch (error) { child.kill(); if (this.child === child) this.child = null; throw error; }
  }
  send(action, payload, timeoutMs) {
    const child = this.child, id = ++this.sequence;
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error, result) => {
        if (settled) return; settled = true; clearTimeout(timer);
        child.off('message', onMessage); child.off('exit', onExit); child.off('error', onExit);
        if (error) reject(error); else resolve(result);
      };
      const onExit = () => finish(new GraphError('engine_unavailable', 'Owner process exited.', 503));
      const onMessage = (message) => {
        if (message.id !== id) return;
        if (message.error) finish(new GraphError(message.error.code, 'Graph operation failed.', message.error.status));
        else finish(null, message.result);
      };
      const timer = setTimeout(() => { child.kill(); finish(new GraphError('timeout', 'Graph operation timed out.', 504)); }, timeoutMs);
      child.on('message', onMessage); child.once('exit', onExit); child.once('error', onExit);
      child.send({ id, action, payload }, (error) => { if (error) onExit(); });
    });
  }
  async request(action, payload = null, timeoutMs = 2000) {
    if (this.busy) throw new GraphError('busy', 'Graph owner is busy.', 503);
    this.busy = true;
    try { await this.start(); return await this.send(action, payload, timeoutMs); }
    finally { this.busy = false; }
  }
  async stop() {
    this.closed = true;
    if (this.child && !this.busy) { try { await this.send('checkpoint', null, 10000); } catch { /* WAL is durable */ } }
    if (this.child) { const child = this.child; await new Promise((done) => { child.once('exit', done); child.kill(); }); }
  }
}
