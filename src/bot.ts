import { FairyBot } from './game/bot';
import type { Config, Position } from './game/engine';

let bot: FairyBot | null = null;

export function stopBot() {
  bot?.dispose();
  bot = null;
}

// Load the vendored engine only when asked to play, off the UI thread.
export async function chooseMove(
  position: Position,
  config: Config,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (!bot) {
    const worker = new Worker(
      new URL(
        `${import.meta.env.BASE_URL}engine/fairy-stockfish.js`,
        document.baseURI,
      ),
    );
    bot = new FairyBot({
      send: (message) => worker.postMessage(message),
      listen: (onLine, onError) => {
        worker.onmessage = ({ data }) => {
          if (typeof data === 'string') onLine(data);
        };
        worker.onerror = (event) =>
          onError(new Error(event.message || 'Could not load bot.'));
      },
      terminate: () => worker.terminate(),
    });
  }
  const current = bot;
  const abort = () => {
    current.dispose();
    if (bot === current) bot = null;
  };
  signal.addEventListener('abort', abort, { once: true });
  try {
    return await current.chooseMove(position, config);
  } catch (error) {
    abort();
    throw error;
  } finally {
    signal.removeEventListener('abort', abort);
  }
}
