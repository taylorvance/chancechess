import { botCandidates, saferQuietMoves } from './bot-odds';
import { Color, DEFAULT_CONFIG, legalMoves, squareName } from './engine';
import type { Config, Move, Position } from './engine';

export const BOT_VARIANT = `[chance:chess]
king = -
commoner = k
castlingKingPiece = k
extinctionValue = loss
extinctionPieceTypes = k
nMoveRule = 0
nFoldRule = 0
`;
export const BOT_SEARCH = 'go nodes 5000 movetime 150';
const BOT_FOLLOW_UP = 'go nodes 1800 movetime 55';
const LETTERS = {
  pawn: 'p',
  knight: 'n',
  bishop: 'b',
  rook: 'r',
  queen: 'q',
  king: 'k',
} as const;

export function botFen(position: Position): string {
  const rows: string[] = [];
  for (let rank = 7; rank >= 0; rank--) {
    let row = '',
      empty = 0;
    for (let file = 0; file < 8; file++) {
      const piece = position.board[rank * 8 + file];
      if (!piece) {
        empty++;
        continue;
      }
      if (empty) {
        row += empty;
        empty = 0;
      }
      const letter = LETTERS[piece.kind];
      row += piece.color === Color.White ? letter.toUpperCase() : letter;
    }
    rows.push(row + (empty || ''));
  }
  return `${rows.join('/')} ${position.turn === Color.White ? 'w' : 'b'} ${position.castling || '-'} ${position.enPassant === null ? '-' : squareName(position.enPassant)} 0 ${Math.floor(position.ply / 2) + 1}`;
}
export function botMove(move: Move): string {
  return (
    squareName(move.from) +
    squareName(move.to) +
    (move.promotion ? LETTERS[move.promotion] : '')
  );
}
export interface BotPort {
  send(message: string | { variants: string }): void;
  listen(onLine: (line: string) => void, onError: (error: Error) => void): void;
  terminate(): void;
}

// The external engine suggests moves; the local engine owns legality and dice.
export class FairyBot {
  private readonly ready: Promise<string>;
  private pending: {
    prefix: string;
    resolve: (line: string) => void;
    reject: (error: Error) => void;
  } | null = null;
  private closed = false;

  constructor(private readonly port: BotPort) {
    port.listen(
      (line) => {
        if (this.pending && line.startsWith(this.pending.prefix)) {
          const { resolve } = this.pending;
          this.pending = null;
          resolve(line);
        }
      },
      (error) => this.dispose(error),
    );
    this.ready = this.command('uci', 'uciok').then(() => {
      port.send({ variants: BOT_VARIANT });
      port.send('setoption name UCI_Variant value chance');
      port.send('setoption name Hash value 8');
      return this.command('isready', 'readyok');
    });
    // Disposal can happen before the first caller awaits initialization.
    void this.ready.catch(() => undefined);
  }

  private command(message: string, prefix: string): Promise<string> {
    if (this.closed) return Promise.reject(new Error('Bot stopped.'));
    if (this.pending)
      return Promise.reject(new Error('Bot is already thinking.'));
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(
        () => this.dispose(new Error('Bot timed out.')),
        10000,
      );
      this.pending = {
        prefix,
        resolve: (line) => {
          clearTimeout(timer);
          resolve(line);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      };
      try {
        this.port.send(message);
      } catch (error) {
        this.dispose(error instanceof Error ? error : new Error('Bot failed.'));
      }
    });
  }

  async chooseMove(
    position: Position,
    config: Config = DEFAULT_CONFIG,
  ): Promise<Move | null> {
    const moves = legalMoves(position);
    if (!moves.length) return null;
    const suggested = await this.search(position, moves, BOT_SEARCH);
    const candidates = botCandidates(position, moves, suggested, config);
    const chosen = await this.pick(position, candidates);
    return this.pick(position, saferQuietMoves(position, moves, chosen, config));
  }

  private pick(position: Position, candidates: Move[]) {
    return candidates.length === 1
      ? candidates[0]
      : this.search(position, candidates, BOT_FOLLOW_UP);
  }

  private async search(
    position: Position,
    moves: Move[],
    budget: string,
  ): Promise<Move> {
    await this.ready;
    this.port.send('position fen ' + botFen(position));
    // Restrict the root to local legal moves, including promotion choices.
    const result = await this.command(
      `${budget} searchmoves ${moves.map(botMove).join(' ')}`,
      'bestmove ',
    );
    const text = result.split(/\s+/)[1];
    const move = moves.find((candidate) => botMove(candidate) === text);
    if (!move) throw new Error(`Bot returned an unavailable move: ${text}`);
    return move;
  }

  dispose(error = new Error('Bot stopped.')): void {
    if (this.closed) return;
    this.closed = true;
    this.port.terminate();
    this.pending?.reject(error);
    this.pending = null;
  }
}
