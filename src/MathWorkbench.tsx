import {
  captureProbability,
  Color,
  Kind,
  pieceStrength,
  VALUES,
} from './game/engine';
import type { Config } from './game/engine';

export function MathWorkbench({ config }: { config: Config }) {
  const k = config.attackMultiplier;
  return (
    <details className="math-workbench">
      <summary>How capture odds work</summary>
      <p>Chance = kA / (kA + D). A is total attack and D is total defense.</p>
      <p>
        Piece weight is value<sup>α</sup>. The capturer and target each get a
        bonus of b × their weight.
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
            Capture chance versus attack/defense ratio at k = {k}
          </figcaption>
          <svg
            viewBox="0 0 360 220"
            role="img"
            aria-label="Capture probability from zero to four times as much attack as defense"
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
              <text key={ratio} x={40 + ratio * 75} y="198" textAnchor="middle">
                {ratio}
              </text>
            ))}
            <polyline
              fill="none"
              stroke="var(--curve-two)"
              strokeWidth={3}
              points={Array.from(
                { length: 81 },
                (_, i) =>
                  `${40 + (i / 80) * 300},${180 - captureProbability(i / 20, 1, k) * 150}`,
              ).join(' ')}
            />
            <text x="190" y="217" textAnchor="middle">
              A / D (D &gt; 0)
            </text>
          </svg>
        </figure>
      </div>
    </details>
  );
}
