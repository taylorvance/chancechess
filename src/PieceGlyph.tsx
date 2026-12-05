import {
  FaChessBishop,
  FaChessKing,
  FaChessKnight,
  FaChessPawn,
  FaChessQueen,
  FaChessRook,
} from 'react-icons/fa6';
import { Kind } from './game/engine';
import type { Piece } from './game/engine';

const PIECE_ICONS = {
  [Kind.Pawn]: FaChessPawn,
  [Kind.Rook]: FaChessRook,
  [Kind.Knight]: FaChessKnight,
  [Kind.Bishop]: FaChessBishop,
  [Kind.Queen]: FaChessQueen,
  [Kind.King]: FaChessKing,
} as const;

export function PieceGlyph({ piece }: { piece: Piece }) {
  const Icon = PIECE_ICONS[piece.kind];
  return (
    <Icon
      className={`piece ${piece.color} ${piece.kind}`}
      aria-hidden="true"
      focusable="false"
      stroke="var(--piece-outline)"
      strokeWidth={12}
      strokeLinejoin="round"
      paintOrder="stroke fill"
    />
  );
}
