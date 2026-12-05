import { useState } from 'react';
import {
  captureOdds,
  captureProbability,
  Kind,
  legalMoves,
  pieceStrength,
  squareName,
  validateConfig,
  VALUES,
} from './game/engine';
import type { Config, Move, Position } from './game/engine';
import { compareCapture } from './game/workbench';

const percent = (n: number) => `${(n * 100).toFixed(1)}%`;
const moveKey = (m: Move) => `${m.from}-${m.to}-${m.promotion ?? ''}`;

export function MathWorkbench({
  position,
  config,
  onConfig,
}: {
  position: Position;
  config: Config;
  onConfig: (config: Config) => void;
}) {
  const [chosen, setChosen] = useState('');
  let valid = true;
  try {
    validateConfig(config);
  } catch {
    valid = false;
  }
  if (!valid)
    return (
      <p role="status">Enter valid probability settings to inspect the math.</p>
    );
  const captures = legalMoves(position).filter((move) =>
    captureOdds(position, move, config),
  );
  const move = captures.find((m) => moveKey(m) === chosen) ?? captures[0];
  const odds = move ? captureOdds(position, move, config)! : null;
  const curves = [...new Set([0.5, 1, 2, config.attackMultiplier])].sort(
    (a, b) => a - b,
  );
  const colors = ['#9a563b', '#436b49', '#536dac', '#865a92'];
  return (
    <section className="math-workbench" aria-labelledby="math-title">
      <h2 id="math-title">How capture odds work</h2>
      <p className="muted small">
        Live sandbox: these controls preview the current board using your
        pending settings. Start a new game to apply them to play. No moves or
        random outcomes are consumed here.
      </p>
      <ol className="math-stages">
        <li>
          <strong>Who contributes?</strong> The capturer and friends attacking
          the target add to A. Enemy defenders add to D. X-ray support passes
          through a friend only when it also influences the same target. It
          never changes legal movement. En passant uses the captured pawn’s
          square.
        </li>
        <li>
          <strong>How much?</strong> Strength s = value<sup>α</sup>. Equal
          counts everyone as 1; Capturer weights only the moving attacker; All
          weights every attacker and defender. Target self-defense adds s to D
          in every model when enabled. All + self bonus adds b × the capturer’s
          strength to A (b = {config.selfBonus}). With self-defense enabled, it
          also adds b × the target’s strength to D. Their listed contributions
          include the bonus; supporting pieces receive no bonus.
        </li>
        <li>
          <strong>What chance?</strong> P = kA / (kA + D). At k = 1, equal A and
          D gives 50%; twice as much A gives 67%. Higher k favors attacks. D = 0
          guarantees capture; k cannot reduce that certainty.
        </li>
      </ol>
      <div className="math-presets" aria-label="Math presets">
        <span>Try α:</span>
        {[0, 0.5, 1].map((alpha) => (
          <button
            key={alpha}
            className="text-button"
            onClick={() => onConfig({ ...config, alpha })}
          >
            {alpha === 0
              ? '0 · equal values'
              : alpha === 0.5
                ? '½ · compressed'
                : '1 · raw values'}
          </button>
        ))}
        <span>Try k:</span>
        {[0.5, 1, 2].map((k) => (
          <button
            key={k}
            className="text-button"
            onClick={() => onConfig({ ...config, attackMultiplier: k })}
          >
            {k}×
          </button>
        ))}
      </div>
      <p className="small">
        α changes differences between pieces, not general attack bias. At α = 0
        all values become 1; at ½ the queen is 3; at 1 it is 9. King value is
        provisional. With Equal and self-defense off, α and king value have no
        effect.
      </p>
      <div className="math-columns">
        <div>
          <h3>Piece strengths at α = {config.alpha}</h3>
          <div className="math-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Piece</th>
                  <th>Base value</th>
                  <th>
                    value<sup>α</sup>
                  </th>
                </tr>
              </thead>
              <tbody>
                {Object.values(Kind).map((kind) => (
                  <tr key={kind}>
                    <th>{kind}</th>
                    <td>
                      {kind === Kind.King ? config.kingValue : VALUES[kind]}
                    </td>
                    <td>
                      {pieceStrength(
                        { kind, color: position.turn },
                        config,
                      ).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small">
            These weights apply only to the roles your model weights. The target
            uses this strength whenever self-defense is on.
          </p>
        </div>
        <figure className="math-curve">
          <figcaption>Capture chance versus attack/defense ratio</figcaption>
          <svg
            viewBox="0 0 360 220"
            role="img"
            aria-label="Capture probability curves for attack multipliers, from zero to four times as much attack as defense"
          >
            {[0, 0.5, 1].map((p) => (
              <g key={p}>
                <line
                  x1="40"
                  x2="340"
                  y1={180 - p * 150}
                  y2={180 - p * 150}
                  stroke="#d8ddce"
                />
                <text x="34" y={184 - p * 150} textAnchor="end">
                  {p * 100}%
                </text>
              </g>
            ))}
            {[0, 1, 2, 3, 4].map((ratio) => (
              <text key={ratio} x={40 + ratio * 75} y="198" textAnchor="middle">
                {ratio}
              </text>
            ))}
            {curves.map((k, index) => (
              <polyline
                key={k}
                fill="none"
                stroke={colors[index]}
                strokeWidth={k === config.attackMultiplier ? 3 : 1.5}
                strokeDasharray={
                  k === config.attackMultiplier ? undefined : '5 3'
                }
                points={Array.from(
                  { length: 81 },
                  (_, i) =>
                    `${40 + (i / 80) * 300},${180 - captureProbability(i / 20, 1, k) * 150}`,
                ).join(' ')}
              />
            ))}
            {odds && odds.defense > 0 && odds.attack / odds.defense <= 4 && (
              <circle
                cx={40 + (odds.attack / odds.defense) * 75}
                cy={180 - odds.probability * 150}
                r="5"
                fill="#18251f"
              />
            )}
            <text x="190" y="217" textAnchor="middle">
              A / D (D &gt; 0)
            </text>
          </svg>
          <div className="curve-legend">
            {curves.map((k, i) => (
              <span key={k} style={{ color: colors[i] }}>
                k = {k}
                {k === config.attackMultiplier ? ' · current' : ''}
              </span>
            ))}
          </div>
          <p className="muted small">
            Solid curve uses your k; dashed curves are alternatives. The dot is
            the selected capture when its A/D ratio fits the chart. The upper
            limit approaches 100%; it does not reach it while D &gt; 0.
          </p>
        </figure>
      </div>
      <h3>Compare the same capture</h3>
      {move && odds ? (
        <>
          <label className="math-capture-label">
            Capture to inspect
            <select
              aria-label="Workbench capture"
              value={moveKey(move)}
              onChange={(e) => setChosen(e.target.value)}
            >
              {captures.map((m) => (
                <option key={moveKey(m)} value={moveKey(m)}>
                  {position.board[m.from]!.kind} {squareName(m.from)} →{' '}
                  {squareName(m.to)}
                  {m.promotion ? ` = ${m.promotion}` : ''}
                </option>
              ))}
            </select>
          </label>
          <div className="math-table-wrap">
            <table aria-label="Capture model comparison">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>A</th>
                  <th>D</th>
                  <th>Chance</th>
                </tr>
              </thead>
              <tbody>
                {compareCapture(position, move, config).map((row) => (
                  <tr
                    key={row.model}
                    aria-current={
                      row.model === config.model ? 'true' : undefined
                    }
                  >
                    <th>
                      {row.label}
                      {row.model === config.model ? ' · selected' : ''}
                    </th>
                    <td>{row.odds.attack.toFixed(2)}</td>
                    <td>{row.odds.defense.toFixed(2)}</td>
                    <td>{percent(row.odds.probability)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="worked-formula">
            Selected: {config.attackMultiplier} × {odds.attack.toFixed(2)} / (
            {config.attackMultiplier} × {odds.attack.toFixed(2)} +{' '}
            {odds.defense.toFixed(2)}) = {percent(odds.probability)}
          </p>
          <p className="small">
            A ={' '}
            {odds.attackers
              .map(
                (p) =>
                  `${p.piece.kind} ${squareName(p.square)} (${p.strength.toFixed(2)})`,
              )
              .join(' + ')}
            .<br />D ={' '}
            {odds.defenders.length
              ? odds.defenders
                  .map(
                    (p) =>
                      `${p.piece.kind} ${squareName(p.square)} (${p.strength.toFixed(2)})`,
                  )
                  .join(' + ')
              : '0 external defense'}
            {odds.selfDefense
              ? ` + target ${odds.selfDefense.piece.kind} (${odds.selfDefense.strength.toFixed(2)})`
              : ' + 0 target strength'}
            .
          </p>
          <p className="small">
            Success takes the target and exposes the attacker on{' '}
            {squareName(move.to)}. Failure spends the turn with both pieces
            unchanged. These odds describe this attempt; inspect retaliation and
            quiet alternatives before judging the trade.
          </p>
        </>
      ) : (
        <p className="muted small">
          No captures available for the current side. Start a focused playtest
          position to compare a worked capture.
        </p>
      )}
      <details>
        <summary>Other experiments to consider</summary>
        <p className="small">
          A sharper ratio curve could reward numerical superiority more
          strongly; separate support and defense multipliers could change
          formation strength; a probability floor/ceiling could remove
          guaranteed outcomes. None is implemented or selected. First use α, k,
          the four models, self-defense, and x-ray support to identify a
          specific problem. Experiments and replays always use the current
          rules.
        </p>
      </details>
    </section>
  );
}
