import { Kind } from './game/engine';
import type { Piece } from './game/engine';

// Local vector silhouettes avoid platform fonts and emoji substitutions.
export function PieceGlyph({ piece }: { piece: Piece }) {
  return (
    <svg
      className={`piece ${piece.color}`}
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
      fill="currentColor"
      stroke="var(--piece-outline)"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {piece.kind === Kind.Pawn && (
        <>
          <circle cx="24" cy="11" r="6" />
          <path d="M18 18h12v4h-3c0 6 2 10 6 14H15c4-4 6-8 6-14h-3Z" />
          <path d="M15 36h18l3 6H12Z" />
        </>
      )}
      {piece.kind === Kind.Rook && (
        <>
          <path d="M12 7h6v5h4V7h4v5h4V7h6v12l-5 4v12H17V23l-5-4Z" />
          <path d="M17 23h14M17 31h14" fill="none" />
          <path d="M14 35h20l3 7H11Z" />
        </>
      )}
      {piece.kind === Kind.Knight && (
        <>
          <path d="M14 35c0-6 4-12 9-17l-8 5-6-3 5-9 7-4V4l7 5c9 4 12 13 9 26Z" />
          <path d="M29 14c3 6 2 12-3 18M14 14l4 1" fill="none" />
          <circle
            cx="23"
            cy="13"
            r="1.4"
            fill="var(--piece-outline)"
            stroke="none"
          />
          <path d="M13 35h23l2 7H11Z" />
        </>
      )}
      {piece.kind === Kind.Bishop && (
        <>
          <path d="M24 6c-4 4-10 10-10 15 0 4 4 7 10 7s10-3 10-7c0-5-6-11-10-15Z" />
          <path d="m27 12-7 9" fill="none" />
          <circle cx="24" cy="5" r="2" />
          <path d="M20 28h8l3 8H17Z" />
          <path d="M14 36h20l3 6H11Z" />
        </>
      )}
      {piece.kind === Kind.Queen && (
        <>
          <path d="m10 10 6 16h16l6-16-10 8-4-12-4 12Z" />
          <circle cx="10" cy="8" r="2.5" />
          <circle cx="24" cy="5" r="2.5" />
          <circle cx="38" cy="8" r="2.5" />
          <path d="M17 26h14v4H17ZM20 30h8l4 6H16Z" />
          <path d="M14 36h20l3 6H11Z" />
        </>
      )}
      {piece.kind === Kind.King && (
        <>
          <path d="M24 3v10m-4-6h8" fill="none" strokeWidth="2.5" />
          <path d="M24 15c-7-7-15-1-11 6l5 8h12l5-8c4-7-4-13-11-6Z" />
          <path d="M18 29h12v4H18ZM19 33h10l3 4H16Z" />
          <path d="M14 37h20l3 5H11Z" />
        </>
      )}
    </svg>
  );
}
