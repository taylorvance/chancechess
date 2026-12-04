import { START_FEN } from './engine';

export const SCENARIOS = [
  {
    id: 'opening',
    name: 'Standard opening',
    description: 'A full army. Build influence before committing.',
    fen: START_FEN,
  },
  {
    id: 'commitment',
    name: 'The price of commitment',
    description:
      'A queen, rook, and knight contest d5. Which attacker is worth exposing?',
    fen: '6k1/8/2p1p3/3r4/5N2/1Q1R4/8/6K1 w - - 0 1',
  },
  {
    id: 'formation',
    name: 'Break the formation',
    description: 'Overlapping pawn defenses face a coordinated attack.',
    fen: '6k1/8/2ppp3/3pp3/4P3/2N2N2/8/3R2K1 w - - 0 1',
  },
  {
    id: 'exchange',
    name: 'An uncertain exchange',
    description:
      'Both sides have defended targets. Test capture and retaliation.',
    fen: '6k1/8/3r4/3p4/3R4/4P3/8/6K1 w - - 0 1',
  },
] as const;
