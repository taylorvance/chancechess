import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chooseMove } from '../src/game/bot';
import {
  applyMove,
  Color,
  DEFAULT_CONFIG,
  fromFen,
  squareName,
  Model,
  seedNumber,
  VALUES,
  validateConfig,
} from '../src/game/engine';
import { compareCapture, captureExplanation } from '../src/game/workbench';
import { SCENARIOS } from '../src/game/scenarios';
import { createSession, parseSession, replay } from '../src/game/session';
import type { Config } from '../src/game/engine';
import type { Session } from '../src/game/session';

const { values: args } = parseArgs({
  options: {
    games: { type: 'string', default: '20' },
    'max-plies': { type: 'string', default: '120' },
    seed: { type: 'string', default: 'experiment-1' },
    scenario: { type: 'string', default: 'all' },
    alpha: { type: 'string', default: '0.5' },
    multiplier: {
      type: 'string',
      default: String(DEFAULT_CONFIG.attackMultiplier),
    },
    'capturer-bonus': { type: 'string', default: '0.5' },
    'king-value': { type: 'string', default: '1' },
    'self-defense': { type: 'boolean', default: false },
    'xray-support': { type: 'boolean', default: false },
    inspect: { type: 'boolean' },
    json: { type: 'boolean' },
    replay: { type: 'string' },
    record: { type: 'string' },
    help: { type: 'boolean' },
  },
});
if (args.help) {
  console.log(
    'Chance Chess experiment harness\n\nCompare all four models with the same starting positions and seed labels.\n\nnpm run experiment -- [--games 20] [--max-plies 120] [--seed experiment-1]\n  [--scenario all|opening|commitment|formation|exchange|self-defense|battery]\n  [--alpha 0.5] [--multiplier 2] [--king-value 1] [--capturer-bonus 0.5] [--self-defense] [--xray-support] [--json]\n  [--inspect]                       Compare authored captures without bot play\n  [--record /tmp/chance-record.json]   Save the first run for browser replay\n  [--replay /tmp/chance-record.json]   Inspect a browser or harness record\n\nSimple heuristic self-play; capped/immobile runs are unresolved, not draws.',
  );
} else if (args.replay) {
  const session = parseSession(readFileSync(args.replay, 'utf8'));
  console.log(JSON.stringify({ session, ...replay(session) }, null, 2));
} else {
  const games = Number(args.games),
    maxPlies = Number(args['max-plies']);
  if (
    !Number.isInteger(games) ||
    games < 1 ||
    games > 10000 ||
    !Number.isInteger(maxPlies) ||
    maxPlies < 1 ||
    maxPlies > 2000
  )
    throw new Error('Use 1–10,000 games and 1–2,000 max plies.');
  const scenarios =
    args.scenario === 'all'
      ? SCENARIOS
      : SCENARIOS.filter((s) => s.id === args.scenario);
  if (!scenarios.length) throw new Error(`Unknown scenario: ${args.scenario}`);
  const rows = [];
  let first: Session | undefined;
  for (const scenario of scenarios)
    for (const model of Object.values(Model)) {
      const config: Config = {
        ...DEFAULT_CONFIG,
        model,
        alpha: Number(args.alpha),
        attackMultiplier: Number(args.multiplier),
        kingValue: Number(args['king-value']),
        capturerBonus: Number(args['capturer-bonus']),
        selfDefense: args['self-defense'],
        xraySupport: args['xray-support'],
      };
      validateConfig(config);
      if (args.inspect) {
        const position = fromFen(scenario.fen);
        for (const move of scenario.probes) {
          const row = compareCapture(position, move, config).find(
            (row) => row.model === model,
          )!;
          rows.push({
            scenario: scenario.id,
            model,
            capture: `${squareName(move.from)}–${squareName(move.to)}`,
            attack: row.odds.attack,
            defense: row.odds.defense,
            probability: row.odds.probability,
            explanation: captureExplanation(position, move, config),
            question: scenario.question,
            watch: scenario.watch,
          });
        }
        continue;
      }
      let whiteWins = 0,
        blackWins = 0,
        attempts = 0,
        failures = 0,
        captures = 0,
        plies = 0,
        materialRemoved = 0;
      for (let game = 0; game < games; game++) {
        const session = createSession(
          scenario.fen,
          `${args.seed}-${game}`,
          config,
        );
        let position = replay(session).position;
        let policyState = seedNumber(`${session.seed}-policy`);
        for (let ply = 0; ply < maxPlies && !position.winner; ply++) {
          const choice = chooseMove(position, config, policyState);
          policyState = choice.policyState;
          if (!choice.move) break;
          session.moves.push(choice.move);
          const transition = applyMove(position, choice.move, config);
          position = transition.position;
          const result = transition.result;
          plies++;
          if (result.captured) {
            attempts++;
            if (result.success) {
              captures++;
              materialRemoved += VALUES[result.captured];
            } else failures++;
          }
        }
        if (position.winner === Color.White) whiteWins++;
        if (position.winner === Color.Black) blackWins++;
        first ??= session;
      }
      rows.push({
        scenario: scenario.id,
        model,
        games,
        selfDefense: config.selfDefense,
        xraySupport: config.xraySupport,
        whiteWins,
        blackWins,
        unresolved: games - whiteWins - blackWins,
        attempts,
        failures,
        captures,
        meanPlies: +(plies / games).toFixed(1),
        meanMaterialRemoved: +(materialRemoved / games).toFixed(2),
      });
    }
  if (args.inspect && args.record)
    throw new Error('--inspect does not play games; omit --record.');
  if (args.record && first)
    writeFileSync(args.record, JSON.stringify(first, null, 2) + '\n');
  const report = {
    seed: args.seed,
    maxPlies,
    alpha: Number(args.alpha),
    attackMultiplier: Number(args.multiplier),
    kingValue: Number(args['king-value']),
    capturerBonus: Number(args['capturer-bonus']),
    selfDefense: args['self-defense'],
    xraySupport: args['xray-support'],
    policy: args.inspect ? 'authored-captures' : 'heuristic-v1',
    note: args.inspect
      ? 'Identical authored positions and captures across all models; no RNG or bot moves. Odds alone do not establish trade quality or balance.'
      : 'Unresolved includes capped and immobile runs. Model-specific choices diverge; seed labels are shared, not matched move histories. Material uses ordinary values (king = 1).',
    rows,
  };
  if (args.json) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(
      `${args.inspect ? 'Authored capture inspection' : 'Heuristic self-play'} · seed ${args.seed} · cap ${maxPlies} plies\n${report.note}`,
    );
    if (args.inspect) {
      for (const scenario of scenarios) {
        console.log(
          `\n${scenario.name}: ${scenario.question}\n${scenario.watch}`,
        );
        const probes = rows.filter((row) => row.scenario === scenario.id);
        if (!probes.length)
          console.log('No authored capture at this starting position.');
        for (const row of probes)
          if ('explanation' in row)
            console.log(`${row.model}: ${row.explanation}`);
      }
    } else console.table(rows);
  }
}
