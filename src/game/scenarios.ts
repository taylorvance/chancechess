import { START_FEN, squareIndex } from './engine';
import type { Move } from './engine';

export interface Scenario {
  id: string;
  name: string;
  description: string;
  question: string;
  watch: string;
  fen: string;
  probes: Move[];
}
const probe = (from: string, to: string): Move => ({
  from: squareIndex(from),
  to: squareIndex(to),
});

export const SCENARIOS: readonly Scenario[] = [
  {
    id: 'opening',
    name: 'Standard opening',
    description: 'A full army. Build influence before committing.',
    question: 'Can players create worthwhile attacks from a normal opening?',
    watch:
      'Watch how long it takes to reach contact. Use focused positions to explain individual trades.',
    fen: START_FEN,
    probes: [],
  },
  {
    id: 'commitment',
    name: 'The price of commitment',
    description:
      'A queen, rook, and knight contest d5. Which attacker is worth exposing?',
    question:
      'Does committing the queen buy enough extra chance to justify exposing it?',
    watch:
      'Compare b3–d5, d3–d5, and f4–d5. After success, inspect the pawn retaliation from c6/e6; higher capture odds alone do not make the queen the best trade.',
    fen: '6k1/8/2p1p3/3r4/5N2/1Q1R4/8/6K1 w - - 0 1',
    probes: [probe('b3', 'd5'), probe('d3', 'd5'), probe('f4', 'd5')],
  },
  {
    id: 'formation',
    name: 'Break the formation',
    description: 'Overlapping pawn defenses face a coordinated attack.',
    question:
      'Is an immediate capture worthwhile, or does improving support first pay off?',
    watch:
      'Compare e4–d5 and f3–e5, then try a quiet setup move. Count attempts and casualties, and note whether failures encourage maneuvering or stale retries.',
    fen: '6k1/8/2ppp3/3pp3/4P3/2N2N2/8/3R2K1 w - - 0 1',
    probes: [probe('e4', 'd5'), probe('f3', 'e5')],
  },
  {
    id: 'exchange',
    name: 'An uncertain exchange',
    description:
      'Both sides have defended targets. Test capture and retaliation.',
    question:
      'Does a failed attempt create a meaningful choice on the next turn?',
    watch:
      'Try d4–d5 and inspect d6–d5 after success. After failure, compare retrying with repositioning. A forced different move is a candidate rule, not implemented.',
    fen: '6k1/8/3r4/3p4/3R4/4P3/8/6K1 w - - 0 1',
    probes: [probe('d4', 'd5')],
  },
  {
    id: 'self-defense',
    name: 'Pawn meets queen',
    description: 'An unsupported queen faces a lone pawn.',
    question:
      'Does target strength protect a valuable piece enough to let it take risks?',
    watch:
      'Compare c5–d4 with self-defense off/on and α = 0, ½, 1. At α = ½ and the default k = 2, the pawn drops from 100% to 40% in every model. This isolates resistance, not overall balance.',
    fen: '7k/8/8/2p5/3Q4/8/8/K7 b - - 0 1',
    probes: [probe('c5', 'd4')],
  },
  {
    id: 'battery',
    name: 'Behind the pawn',
    description: 'A bishop and queen defend through a friendly pawn.',
    question:
      'Does preserving the battery make interposition useful without making defense too strong?',
    watch:
      'Compare d8–d4 with x-ray support off/on. The c3 pawn defends d4 itself; b2 queen and a1 bishop join only with x-ray support because every piece in this diagonal chain reaches d4. Legal movement still cannot pass through the pawn.',
    fen: '3r3k/8/8/8/3R4/2P5/1Q6/B6K b - - 0 1',
    probes: [probe('d8', 'd4')],
  },
];
