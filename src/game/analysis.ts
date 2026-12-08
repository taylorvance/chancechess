import {
  captureOdds,
  captureSquare,
  contributors,
  legalMoves,
  moveNotation,
  opposite,
  pieceStrength,
  selfDefenseContribution,
} from './engine';
import type { Color, Config, Contributor, Piece, Position } from './engine';

export interface CaptureThreat extends Contributor {
  supporters: Contributor[];
  defenders: Contributor[];
  probability: number;
  attack: number;
  defense: number;
  destination: number;
  notation: string;
}
export interface PieceExposure {
  square: number;
  piece: Piece;
  enemy: Color;
  attackers: CaptureThreat[];
  defenders: Contributor[];
  selfDefense: Contributor | null;
  highestChance: number | null;
}
// Inspect current geometry with the opponent to move; never advance the game or RNG.
export function pieceExposure(
  position: Position,
  square: number,
  config: Config,
): PieceExposure | null {
  const piece = position.board[square];
  if (!piece) return null;
  const enemy = opposite(piece.color);
  const enemyPosition: Position =
    position.turn === enemy
      ? position
      : { ...position, turn: enemy, enPassant: null };
  const attackers: CaptureThreat[] = [];
  const seen = new Set<number>();
  for (const move of legalMoves(enemyPosition)) {
    if (captureSquare(enemyPosition, move) !== square || seen.has(move.from))
      continue;
    seen.add(move.from); // Promotion choices have identical pre-move capture odds.
    const odds = captureOdds(enemyPosition, move, config)!;
    attackers.push({
      ...odds.attackers.find((p) => p.square === move.from)!,
      supporters: odds.attackers.filter((p) => p.square !== move.from),
      defenders: odds.defenders,
      probability: odds.probability,
      attack: odds.attack,
      defense: odds.defense,
      destination: move.to,
      notation: moveNotation(enemyPosition, move),
    });
  }
  attackers.sort(
    (a, b) => b.probability - a.probability || a.square - b.square,
  );
  const defenders = contributors(
    position,
    square,
    piece.color,
    config.xraySupport,
  ).map((square) => ({
    square,
    piece: position.board[square]!,
    strength: pieceStrength(position.board[square]!, config),
  }));
  return {
    square,
    piece,
    enemy,
    attackers,
    defenders,
    selfDefense: selfDefenseContribution(position, square, config),
    highestChance: attackers[0]?.probability ?? null,
  };
}
