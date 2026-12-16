export const Color = { White: 'white', Black: 'black' } as const;
export type Color = (typeof Color)[keyof typeof Color];
export const Kind = {
  Pawn: 'pawn',
  Knight: 'knight',
  Bishop: 'bishop',
  Rook: 'rook',
  Queen: 'queen',
  King: 'king',
} as const;
export type Kind = (typeof Kind)[keyof typeof Kind];
export interface Config {
  alpha: number;
  attackMultiplier: number;
  kingValue: number;
  selfBonus: number;
  selfDefense: boolean;
  xraySupport: boolean;
}
export const DEFAULT_CONFIG: Config = {
  alpha: 0.5,
  attackMultiplier: 2,
  kingValue: 1,
  selfBonus: 1.5,
  selfDefense: false,
  xraySupport: false,
};
export const VALUES: Record<Kind, number> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 1,
};
export interface Piece {
  color: Color;
  kind: Kind;
}
export const Draw = {
  ClaimedRepetition: 'threefold repetition',
  AutomaticRepetition: 'fivefold repetition',
} as const;
export type Draw = (typeof Draw)[keyof typeof Draw];

export interface Position {
  board: (Piece | null)[];
  turn: Color;
  castling: string;
  enPassant: number | null;
  ply: number;
  randomState: number;
  winner: Color | null;
  draw: Draw | null;
  repetitions: Readonly<Record<string, number>>;
}
export interface Move {
  from: number;
  to: number;
  promotion?: Kind;
}
export interface Contributor {
  square: number;
  piece: Piece;
  strength: number;
}
export interface Odds {
  probability: number;
  attack: number;
  defense: number;
  attackers: Contributor[];
  defenders: Contributor[];
  selfDefense: Contributor | null;
  // Captured piece square; influence is evaluated at the move destination.
  target: number;
}
export interface TurnResult {
  move: Move;
  notation: string;
  color: Color;
  piece: Kind;
  captured: Kind | null;
  probability: number;
  roll: number | null;
  success: boolean;
}
export interface Transition {
  position: Position;
  result: TurnResult;
}
export const START_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const PROMOTIONS: Kind[] = [
  Kind.Queen,
  Kind.Rook,
  Kind.Bishop,
  Kind.Knight,
];
const LETTERS: Record<string, Kind> = {
  p: Kind.Pawn,
  n: Kind.Knight,
  b: Kind.Bishop,
  r: Kind.Rook,
  q: Kind.Queen,
  k: Kind.King,
};
const KNIGHT_STEPS = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];
const DIAGONALS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const STRAIGHTS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
export const opposite = (color: Color): Color =>
  color === Color.White ? Color.Black : Color.White;
export const file = (square: number) => square % 8;
export const rank = (square: number) => Math.floor(square / 8);
export const squareName = (square: number) =>
  `${'abcdefgh'[file(square)]}${rank(square) + 1}`;
export function squareIndex(name: string): number {
  if (!/^[a-h][1-8]$/.test(name)) throw new Error(`Invalid square: ${name}`);
  return 'abcdefgh'.indexOf(name[0]) + (Number(name[1]) - 1) * 8;
}
function inside(x: number, y: number) {
  return x >= 0 && x < 8 && y >= 0 && y < 8;
}
export function seedNumber(seed: string): number {
  let value = 2166136261;
  for (const char of seed)
    value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
}
export function randomStep(state: number): { state: number; value: number } {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(next ^ (next >>> 15), next | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { state: next, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
}
export function validateConfig(config: Config): void {
  if (
    !Number.isFinite(config.alpha) ||
    config.alpha < 0 ||
    config.alpha > 2 ||
    !Number.isFinite(config.attackMultiplier) ||
    config.attackMultiplier <= 0 ||
    config.attackMultiplier > 10 ||
    !Number.isFinite(config.selfBonus) ||
    config.selfBonus < 0 ||
    config.selfBonus > 2 ||
    !Number.isFinite(config.kingValue) ||
    config.kingValue <= 0 ||
    config.kingValue > 100 ||
    typeof config.selfDefense !== 'boolean' ||
    typeof config.xraySupport !== 'boolean'
  ) {
    throw new Error(
      'Invalid probability settings. α: 0–2; attack multiplier: >0–10; king value: >0–100; self bonus: 0–2.',
    );
  }
}
export function fromFen(fen: string, seed = 'vibe-1'): Position {
  const [layout, side, rights, ep] = fen.trim().split(/\s+/);
  const rows = layout?.split('/');
  if (
    rows?.length !== 8 ||
    !['w', 'b'].includes(side) ||
    !/^(-|K?Q?k?q?)$/.test(rights ?? '') ||
    rights === ''
  )
    throw new Error(
      'Invalid FEN. Supply board, turn, castling rights, and en passant square.',
    );
  const board: Position['board'] = Array(64).fill(null);
  rows.forEach((row, rowIndex) => {
    let x = 0;
    for (const char of row) {
      if (/^[1-8]$/.test(char)) x += Number(char);
      else {
        const kind = LETTERS[char.toLowerCase()];
        if (!kind || x >= 8) throw new Error('Invalid FEN piece placement.');
        board[(7 - rowIndex) * 8 + x++] = {
          kind,
          color: char === char.toUpperCase() ? Color.White : Color.Black,
        };
      }
    }
    if (x !== 8) throw new Error('Each FEN rank must contain eight squares.');
  });
  for (const color of Object.values(Color)) {
    if (
      board.filter((p) => p?.kind === Kind.King && p.color === color).length !==
      1
    )
      throw new Error('Starting positions need exactly one king per side.');
  }
  if (!ep || (ep !== '-' && !/^[a-h][36]$/.test(ep)))
    throw new Error('Invalid en passant square.');
  const turn = side === 'w' ? Color.White : Color.Black;
  const enPassant = ep === '-' ? null : squareIndex(ep);
  if (enPassant !== null) {
    const pawn = board[enPassant + (turn === Color.White ? -8 : 8)];
    if (
      board[enPassant] ||
      rank(enPassant) !== (turn === Color.White ? 5 : 2) ||
      pawn?.kind !== Kind.Pawn ||
      pawn.color !== opposite(turn)
    )
      throw new Error('En passant square needs an opposing pawn behind it.');
  }
  const position: Position = {
    board,
    turn,
    castling: rights === '-' ? '' : rights,
    enPassant,
    ply: 0,
    randomState: seedNumber(seed),
    winner: null,
    draw: null,
    repetitions: {},
  };
  position.repetitions = { [repetitionKey(position)]: 1 };
  return position;
}

function repetitionKey(position: Position): string {
  const { board, turn, castling, enPassant } = position;
  const placement = board
    .map((piece) =>
      piece ? `${piece.color[0]}${NOTATION[piece.kind] || 'P'}` : '.',
    )
    .join('');
  const availableEnPassant =
    enPassant !== null &&
    board.some(
      (piece, square) =>
        piece?.kind === Kind.Pawn &&
        piece.color === turn &&
        attacks(position, square).includes(enPassant),
    );
  return `${placement} ${turn} ${castling} ${availableEnPassant ? enPassant : '-'}`;
}

export function canClaimDraw(position: Position): boolean {
  return (
    !position.winner &&
    !position.draw &&
    (position.repetitions[repetitionKey(position)] ?? 0) >= 3
  );
}

export function claimDraw(position: Position): Position {
  if (!canClaimDraw(position))
    throw new Error('Threefold repetition is required to claim a draw.');
  return { ...position, draw: Draw.ClaimedRepetition };
}
// Attack patterns deliberately ignore check and pins. Friendly blockers are defended.
export function attacks(position: Position, from: number): number[] {
  return patternSquares(position, from, false);
}
function patternSquares(
  position: Position,
  from: number,
  xraySupport: boolean,
): number[] {
  const piece = position.board[from];
  if (!piece) return [];
  const x = file(from),
    y = rank(from);
  if (
    piece.kind === Kind.Pawn ||
    piece.kind === Kind.Knight ||
    piece.kind === Kind.King
  ) {
    const steps =
      piece.kind === Kind.Pawn
        ? [
            [-1, piece.color === Color.White ? 1 : -1],
            [1, piece.color === Color.White ? 1 : -1],
          ]
        : piece.kind === Kind.Knight
          ? KNIGHT_STEPS
          : [...DIAGONALS, ...STRAIGHTS];
    return steps
      .filter(([dx, dy]) => inside(x + dx, y + dy))
      .map(([dx, dy]) => (y + dy) * 8 + x + dx);
  }
  const directions =
    piece.kind === Kind.Bishop
      ? DIAGONALS
      : piece.kind === Kind.Rook
        ? STRAIGHTS
        : [...DIAGONALS, ...STRAIGHTS];
  const result: number[] = [];
  for (const [dx, dy] of directions) {
    for (let i = 1; inside(x + dx * i, y + dy * i); i++) {
      const square = (y + dy * i) * 8 + x + dx * i;
      result.push(square);
      const blocker = position.board[square];
      if (blocker && (!xraySupport || blocker.color !== piece.color)) break;
    }
  }
  return result;
}
export function contributors(
  position: Position,
  target: number,
  color: Color,
  xraySupport = false,
): number[] {
  const supported = new Map<number, boolean>();
  function reachesTarget(from: number): boolean {
    const cached = supported.get(from);
    if (cached !== undefined) return cached;
    let reaches = patternSquares(position, from, xraySupport).includes(target);
    const piece = position.board[from]!;
    if (
      reaches &&
      xraySupport &&
      [Kind.Bishop, Kind.Rook, Kind.Queen].some((kind) => kind === piece.kind)
    ) {
      const dx = Math.sign(file(target) - file(from));
      const dy = Math.sign(rank(target) - rank(from));
      const step = dy * 8 + dx;
      // Every intervening friend must itself reach this target. Recursion moves
      // strictly closer, preserving batteries while rejecting incompatible blockers.
      for (let square = from + step; square !== target; square += step) {
        if (position.board[square] && !reachesTarget(square)) {
          reaches = false;
          break;
        }
      }
    }
    supported.set(from, reaches);
    return reaches;
  }
  return position.board.flatMap((p, square) =>
    p?.color === color && reachesTarget(square) ? [square] : [],
  );
}
export function captureSquare(position: Position, move: Move): number | null {
  if (position.board[move.to]) return move.to;
  if (
    position.board[move.from]?.kind === Kind.Pawn &&
    move.to === position.enPassant &&
    file(move.from) !== file(move.to)
  )
    return move.to + (position.turn === Color.White ? -8 : 8);
  return null;
}
export function captureOdds(
  position: Position,
  move: Move,
  config: Config,
): Odds | null {
  const target = captureSquare(position, move);
  const capturer = position.board[move.from];
  if (target === null || !capturer) return null;
  const attacking = new Set([
    ...contributors(position, move.to, capturer.color, config.xraySupport),
    move.from,
  ]);
  const attackers = [...attacking].map((square) => ({
    square,
    piece: position.board[square]!,
    strength:
      pieceStrength(position.board[square]!, config) *
      (square === move.from ? 1 + config.selfBonus : 1),
  }));
  const defenders = contributors(
    position,
    move.to,
    opposite(capturer.color),
    config.xraySupport,
  ).map((square) => ({
    square,
    piece: position.board[square]!,
    strength: pieceStrength(position.board[square]!, config),
  }));
  const attack = attackers.reduce((n, p) => n + p.strength, 0);
  const selfDefense = selfDefenseContribution(position, target, config);
  const defense =
    defenders.reduce((n, p) => n + p.strength, 0) +
    (selfDefense?.strength ?? 0);
  return {
    target,
    attackers,
    defenders,
    selfDefense,
    attack,
    defense,
    probability: captureProbability(attack, defense, config.attackMultiplier),
  };
}
export function captureProbability(
  attack: number,
  defense: number,
  multiplier: number,
): number {
  return (multiplier * attack) / (multiplier * attack + defense);
}
export function pieceStrength(piece: Piece, config: Config): number {
  return (
    (piece.kind === Kind.King ? config.kingValue : VALUES[piece.kind]) **
    config.alpha
  );
}
export function selfDefenseContribution(
  position: Position,
  square: number,
  config: Config,
): Contributor | null {
  const piece = position.board[square];
  return config.selfDefense && piece
    ? {
        square,
        piece,
        strength: pieceStrength(piece, config) * (1 + config.selfBonus),
      }
    : null;
}
export function legalMoves(position: Position, from?: number): Move[] {
  if (position.winner || position.draw) return [];
  const moves: Move[] = [];
  position.board.forEach((piece, square) => {
    if (
      !piece ||
      piece.color !== position.turn ||
      (from !== undefined && square !== from)
    )
      return;
    const add = (to: number) => {
      if (piece.kind === Kind.Pawn && [0, 7].includes(rank(to)))
        PROMOTIONS.forEach((promotion) =>
          moves.push({ from: square, to, promotion }),
        );
      else moves.push({ from: square, to });
    };
    if (piece.kind === Kind.Pawn) {
      const step = piece.color === Color.White ? 8 : -8;
      const to = square + step;
      if (to >= 0 && to < 64 && !position.board[to]) {
        add(to);
        if (
          rank(square) === (piece.color === Color.White ? 1 : 6) &&
          !position.board[to + step]
        )
          add(to + step);
      }
      for (const target of attacks(position, square)) {
        if (
          position.board[target]?.color === opposite(piece.color) ||
          target === position.enPassant
        )
          add(target);
      }
    } else {
      attacks(position, square)
        .filter((to) => position.board[to]?.color !== piece.color)
        .forEach(add);
      const home = piece.color === Color.White ? 0 : 56;
      if (piece.kind === Kind.King && square === home + 4) {
        for (const [right, rookFile, clear, destination] of [
          [piece.color === Color.White ? 'K' : 'k', 7, [5, 6], 6],
          [piece.color === Color.White ? 'Q' : 'q', 0, [1, 2, 3], 2],
        ] as const) {
          const rook = position.board[home + rookFile];
          if (
            position.castling.includes(right) &&
            rook?.kind === Kind.Rook &&
            rook.color === piece.color &&
            clear.every((f) => !position.board[home + f])
          )
            add(home + destination);
        }
      }
    }
  });
  return moves;
}
export function sameMove(a: Move, b: Move) {
  return a.from === b.from && a.to === b.to && a.promotion === b.promotion;
}
export function applyMove(
  position: Position,
  move: Move,
  config: Config = DEFAULT_CONFIG,
  recordedCapture?: boolean,
): Transition {
  validateConfig(config);
  if (
    !legalMoves(position, move.from).some((candidate) =>
      sameMove(candidate, move),
    )
  )
    throw new Error('Illegal move.');
  const piece = position.board[move.from]!;
  const odds = captureOdds(position, move, config);
  if (!odds && recordedCapture !== undefined)
    throw new Error('A recorded capture outcome requires a capture attempt.');
  const random = odds && recordedCapture === undefined
    ? randomStep(position.randomState)
    : null;
  const success = recordedCapture ?? (!odds || random!.value < odds.probability);
  const next: Position = {
    ...position,
    board: position.board.slice(),
    enPassant: null,
    ply: position.ply + 1,
    turn: opposite(position.turn),
    randomState: random?.state ?? position.randomState,
  };
  const captured = odds ? position.board[odds.target]!.kind : null;
  if (success) {
    if (odds) next.board[odds.target] = null;
    next.board[move.from] = null;
    next.board[move.to] = { ...piece, kind: move.promotion ?? piece.kind };
    if (captured === Kind.King) next.winner = piece.color;
    if (piece.kind === Kind.Pawn && Math.abs(move.to - move.from) === 16)
      next.enPassant = (move.from + move.to) / 2;
    if (piece.kind === Kind.King) {
      next.castling = next.castling.replace(
        piece.color === Color.White ? /[KQ]/g : /[kq]/g,
        '',
      );
      if (Math.abs(move.to - move.from) === 2) {
        const rookFrom = move.to > move.from ? move.from + 3 : move.from - 4;
        next.board[(move.from + move.to) / 2] = next.board[rookFrom];
        next.board[rookFrom] = null;
      }
    }
    for (const [square, right] of [
      [0, 'Q'],
      [7, 'K'],
      [56, 'q'],
      [63, 'k'],
    ] as const) {
      if (move.from === square || odds?.target === square)
        next.castling = next.castling.replace(right, '');
    }
    if (!next.winner) {
      // Earlier positions cannot recur after a capture, pawn move, or loss of castling rights.
      const previous =
        odds || piece.kind === Kind.Pawn || next.castling !== position.castling
          ? {}
          : position.repetitions;
      const key = repetitionKey(next);
      const count = (previous[key] ?? 0) + 1;
      next.repetitions = { ...previous, [key]: count };
      if (count >= 5) next.draw = Draw.AutomaticRepetition;
    }
  }
  return {
    position: next,
    result: {
      move,
      notation: moveNotation(position, move),
      color: piece.color,
      piece: piece.kind,
      captured,
      probability: odds?.probability ?? 1,
      roll: random?.value ?? null,
      success,
    },
  };
}
const NOTATION: Record<Kind, string> = {
  pawn: '',
  knight: 'N',
  bishop: 'B',
  rook: 'R',
  queen: 'Q',
  king: 'K',
};
// Algebraic notation without check/checkmate, which do not constrain this variant.
export function moveNotation(position: Position, move: Move): string {
  const piece = position.board[move.from]!;
  if (piece.kind === Kind.King && Math.abs(move.to - move.from) === 2)
    return move.to > move.from ? 'O-O' : 'O-O-O';
  const capture = captureSquare(position, move) !== null;
  let origin = '';
  if (piece.kind === Kind.Pawn) {
    if (capture) origin = squareName(move.from)[0];
  } else {
    const others = legalMoves(position).filter(
      (candidate) =>
        candidate.to === move.to &&
        candidate.from !== move.from &&
        position.board[candidate.from]?.kind === piece.kind,
    );
    if (others.length) {
      origin = others.every(
        (candidate) => file(candidate.from) !== file(move.from),
      )
        ? squareName(move.from)[0]
        : others.every((candidate) => rank(candidate.from) !== rank(move.from))
          ? squareName(move.from)[1]
          : squareName(move.from);
    }
  }
  return `${NOTATION[piece.kind]}${origin}${capture ? 'x' : ''}${squareName(move.to)}${move.promotion ? `=${NOTATION[move.promotion]}` : ''}`;
}
export function moveLabel(
  result: TurnResult,
  { showOdds = true } = {},
): string {
  const move = result.notation;
  if (!result.captured) return move;
  const odds = showOdds ? ` · ${Math.round(result.probability * 100)}%` : '';
  return `${move}${odds} · ${result.success ? 'captured' : 'missed'}`;
}
