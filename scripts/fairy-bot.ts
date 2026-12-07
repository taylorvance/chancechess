import { Worker } from 'node:worker_threads';
import { FairyBot } from '../src/game/bot';

export function createBot() {
  const worker = new Worker(new URL('./fairy-worker.mjs', import.meta.url));
  return new FairyBot({
    send: (message) => worker.postMessage(message),
    listen: (onLine, onError) => {
      worker.on('message', onLine);
      worker.on('error', onError);
    },
    terminate: () => {
      void worker.terminate();
    },
  });
}
