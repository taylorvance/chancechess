import {
  applyMove,
  captureSquare,
  canClaimDraw,
  claimDraw,
  Color,
  fromFen,
  legalMoves,
  moveNotation,
  START_FEN,
} from './engine';
import type { Config, Position } from './engine';
import { createSession, replay } from './session';
import type { Session } from './session';

const VARIANT = 'Chance Chess';
// File defaults are fixed independently of the defaults for new games.
const PGN_DEFAULTS: Config = {
  alpha: 0.5,
  attackMultiplier: 2,
  kingValue: 1,
  selfBonus: 1.5,
  selfDefense: true,
  xraySupport: true,
};
const RULE_TAGS = {
  alpha: 'Alpha',
  attackMultiplier: 'AttackMultiplier',
  kingValue: 'KingValue',
  selfBonus: 'SelfBonus',
  selfDefense: 'SelfDefense',
  xraySupport: 'XraySupport',
} satisfies Record<keyof Config, string>;
const RULE_KEYS = Object.keys(RULE_TAGS) as (keyof Config)[];

function fullmove(fen: string): number {
  const number = Number(fen.trim().split(/\s+/)[5]);
  return Number.isSafeInteger(number) &&
    number > 0 &&
    number <= Number.MAX_SAFE_INTEGER - 10000
    ? number
    : 1;
}

function resultToken(position: Position): string {
  if (position.winner === Color.White) return '1-0';
  if (position.winner === Color.Black) return '0-1';
  if (position.draw) return '1/2-1/2';
  return '*';
}

export function formatPgn(session: Session): string {
  const tag = (name: string, value: string) =>
    `[${name} ${JSON.stringify(value)}]`;
  const headers = [tag('Variant', VARIANT)];
  if (!session.moves.some((move) => move.recordedCapture !== undefined))
    headers.push(tag('Seed', session.seed));
  if (session.initialFen !== START_FEN) {
    headers.push(tag('SetUp', '1'), tag('FEN', session.initialFen));
  }
  for (const key of RULE_KEYS) {
    if (session.config[key] !== PGN_DEFAULTS[key])
      headers.push(tag(RULE_TAGS[key], String(session.config[key])));
  }
  const { position, results } = replay(session);
  const lines: string[] = [];
  let number = fullmove(session.initialFen);
  for (const { color, notation, success } of results) {
    const token = success ? notation : `${notation}~`;
    if (color === Color.White) lines.push(`${number}. ${token}`);
    else {
      if (lines.length) lines[lines.length - 1] += ` ${token}`;
      else lines.push(`${number}... ${token}`);
      number++;
    }
  }
  return `${headers.join('\n')}\n\n${[...lines, resultToken(position)].join(' ')}`;
}

export function parsePgn(text: string, continuationSeed = 'vibe-1'): Session {
  const tags = new Map<string, string>();
  const lines = text.trim().split(/\r?\n/);
  let index = 0;
  while (lines[index]?.trim().startsWith('[')) {
    const match = /^\[(\w+)\s+("(?:[^"\\]|\\.)*")\]$/.exec(
      lines[index++].trim(),
    );
    if (!match) throw new Error('Invalid Chance Chess PGN tag.');
    const [, name, value] = match;
    if (tags.has(name)) throw new Error(`Duplicate PGN tag ${name}.`);
    tags.set(name, JSON.parse(value) as string);
  }
  const seed = tags.get('Seed');
  if (tags.get('Variant') !== VARIANT)
    throw new Error('PGN requires a Chance Chess Variant tag.');
  const fen = tags.get('FEN');
  if (tags.get('SetUp') !== (fen === undefined ? undefined : '1'))
    throw new Error('A custom PGN start requires both SetUp "1" and FEN.');
  const config = { ...PGN_DEFAULTS };
  for (const key of RULE_KEYS) {
    const value = tags.get(RULE_TAGS[key]);
    if (value === undefined) continue;
    switch (key) {
      case 'selfDefense':
      case 'xraySupport':
        if (value !== 'true' && value !== 'false')
          throw new Error(`Invalid PGN tag ${RULE_TAGS[key]}.`);
        config[key] = value === 'true';
        break;
      default:
        config[key] = value.trim() ? Number(value) : NaN;
    }
  }
  const session = createSession(
    fen ?? START_FEN,
    seed ?? continuationSeed,
    config,
  );
  let position = fromFen(session.initialFen, session.seed);
  let number = fullmove(session.initialFen);
  const tokens = lines.slice(index).join(' ').trim().split(/\s+/);
  const declaredResult = tokens.pop();
  for (let i = 0; i < tokens.length; i++) {
    if (session.moves.length >= 10000)
      throw new Error('PGN can contain at most 10,000 turns.');
    const label = position.turn === Color.White ? `${number}.` : `${number}...`;
    let token = tokens[i];
    const prefix = /^\d+\.(?:\.\.)?/.exec(token)?.[0];
    if (prefix) {
      if (prefix !== label)
        throw new Error(`Expected PGN move number ${label}`);
      token = token.slice(prefix.length) || tokens[++i] || '';
    }
    const missed = token.endsWith('~');
    const notation = missed ? token.slice(0, -1) : token;
    const matches = legalMoves(position).filter(
      (move) => moveNotation(position, move) === notation,
    );
    if (matches.length !== 1)
      throw new Error(`PGN ${label} ${token} is illegal or ambiguous.`);
    const [move] = matches;
    const capture = captureSquare(position, move) !== null;
    if (missed && !capture)
      throw new Error(
        `PGN ${label} ${token} marks a miss on a move without a capture.`,
      );
    const recordedCapture = seed === undefined && capture ? !missed : undefined;
    const transition = applyMove(position, move, config, recordedCapture);
    if (transition.result.success === missed) {
      const outcome = missed ? 'a successful move' : 'a miss';
      throw new Error(`PGN ${label} ${token} replayed as ${outcome}.`);
    }
    session.moves.push(
      recordedCapture === undefined ? move : { ...move, recordedCapture },
    );
    if (position.turn === Color.Black) number++;
    position = transition.position;
  }
  if (declaredResult === '1/2-1/2' && canClaimDraw(position)) {
    session.drawClaimed = true;
    position = claimDraw(position);
  }
  if (declaredResult !== resultToken(position))
    throw new Error(
      `PGN result must be ${resultToken(position)} for this replay.`,
    );
  return session;
}
