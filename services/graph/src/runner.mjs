import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { GraphError } from './contracts.mjs';
export function runWorker(storePath, owner, request, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const child = fork(fileURLToPath(new URL('./worker.mjs', import.meta.url)), [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'], windowsHide: true, execArgv: [] });
    let settled = false;
    const finish = (error, result) => {
      if (settled) return; settled = true; clearTimeout(timer); child.kill();
      if (error) reject(error); else resolve(result);
    };
    const timer = setTimeout(() => finish(new GraphError('timeout', 'Graph query timed out.', 504)), timeoutMs);
    child.on('error', () => finish(new GraphError('engine_unavailable', 'Graph process unavailable.', 503)));
    child.on('exit', () => finish(new GraphError('engine_unavailable', 'Graph process exited.', 503)));
    child.once('message', (message) => message.error
      ? finish(new GraphError(message.error.code, 'Graph operation failed.', message.error.status))
      : finish(null, message.result));
    child.send({ storePath, owner, request });
  });
}
