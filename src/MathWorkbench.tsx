import {
  captureProbability,
  Color,
  Kind,
  pieceStrength,
  validateConfig,
  VALUES,
} from './game/engine';
import type { Config } from './game/engine';

export function MathWorkbench({
  config,
  onConfig,
}: {
  config: Config;
  onConfig: (config: Config) => void;
}) {
  let valid = true;
  try {
    validateConfig(config);
  } catch {
    valid = false;
  }
  const curves = [...new Set([0.5, 1, 2, config.attackMultiplier])].sort(
    (a, b) => a - b,
  );
  const colors = [
    'var(--curve-one)',
    'var(--curve-two)',
    'var(--curve-three)',
    'var(--curve-four)',
  ];
  return (
    <details className="math-workbench">
      <summary>How capture odds work</summary>
      <p>Chance = kA / (kA + D). A is total attack and D is total defense.</p>
      <p>
        Piece weight is value<sup>α</sup>. The capturer and target each get a
        bonus of b × their weight.
      </p>
      {valid ? (
        <>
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
                            { kind, color: Color.White },
                            config,
                          ).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <figure className="math-curve">
              <figcaption>
                Capture chance versus attack/defense ratio
              </figcaption>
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
                      stroke="var(--field-border)"
                    />
                    <text x="34" y={184 - p * 150} textAnchor="end">
                      {p * 100}%
                    </text>
                  </g>
                ))}
                {[0, 1, 2, 3, 4].map((ratio) => (
                  <text
                    key={ratio}
                    x={40 + ratio * 75}
                    y="198"
                    textAnchor="middle"
                  >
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
            </figure>
          </div>
        </>
      ) : (
        <p role="status">
          Enter valid probability settings to see weights and curves.
        </p>
      )}
    </details>
  );
}
