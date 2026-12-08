import type { CSSProperties } from 'react';
import {
  FaGear,
  FaCircleHalfStroke,
  FaMoon,
  FaSun,
  FaArrowsUpDown,
  FaBackwardStep,
  FaChevronLeft,
  FaChevronRight,
  FaForwardStep,
  FaTriangleExclamation,
} from 'react-icons/fa6';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BrandBadge,
  SourceBadge,
  useHotkeys,
  useThemePreference,
} from '@taylorvance/tv-shared-web';
import type { ThemePreference } from '@taylorvance/tv-shared-web/theme';
import { chooseMove, stopBot } from './bot';
import {
  DEFAULT_CONFIG,
  captureOdds,
  Color,
  file,
  Kind,
  legalMoves,
  moveLabel,
  moveNotation,
  PROMOTIONS,
  rank,
  START_FEN,
  squareName,
} from './game/engine';
import type {
  Config,
  Position,
  Contributor,
  Move,
  Odds,
  TurnResult,
} from './game/engine';
import { createSession, replay } from './game/session';
import type { Session } from './game/session';
import {
  loadSavedPlay,
  Opponent,
  playStorage,
  playConfig,
  parsePlaySession,
} from './game/persistence';
import { MathWorkbench } from './MathWorkbench';
import { PieceGlyph } from './PieceGlyph';
import logo from './assets/logo.svg';
import { pieceExposure } from './game/analysis';
import type { PieceExposure } from './game/analysis';

const themes = {
  system: { label: 'System', icon: FaCircleHalfStroke, next: 'light' },
  light: { label: 'Light', icon: FaSun, next: 'dark' },
  dark: { label: 'Dark', icon: FaMoon, next: 'system' },
} as const satisfies Record<
  ThemePreference,
  { label: string; icon: typeof FaSun; next: ThemePreference }
>;

function ContributorList({
  title,
  pieces,
}: {
  title: string;
  pieces: Contributor[];
}) {
  return (
    <div className="contributors">
      <span className="eyebrow">{title}</span>
      <div className="contributor-pieces">
        {pieces.length ? (
          pieces.map((p) => (
            <span
              key={p.square}
              className="contributor"
              aria-label={`${p.piece.color} ${p.piece.kind} ${squareName(p.square)}: strength ${p.strength.toFixed(2)}`}
            >
              <PieceGlyph piece={p.piece} />
              <span>
                {squareName(p.square)}
                <b> · {p.strength.toFixed(2)}</b>
              </span>
            </span>
          ))
        ) : (
          <span className="muted">None</span>
        )}
      </div>
    </div>
  );
}
function OddsHint({
  config,
  odds,
  subject,
}: {
  config: Config;
  odds?: Pick<Odds, 'attack' | 'defense' | 'probability'>;
  subject?: string;
}) {
  return (
    <div className="odds-hint" aria-label="How weights affect odds">
      <p>A = attack · D = defense · Chance = kA / (kA + D)</p>
      {odds && (
        <p className="odds-actuals">
          {subject && (
            <span>
              {subject}
              <br />
            </span>
          )}
          A = {odds.attack.toFixed(2)} · D = {odds.defense.toFixed(2)} · k ={' '}
          {config.attackMultiplier}
          <br />
          {config.attackMultiplier} × {odds.attack.toFixed(2)} / (
          {config.attackMultiplier} × {odds.attack.toFixed(2)} +{' '}
          {odds.defense.toFixed(2)}) ≈ {(odds.probability * 100).toFixed(1)}%
        </p>
      )}
      <p>
        Weight = value^{config.alpha} · Self ×{1 + config.selfBonus}
        {!config.selfDefense && ' · No target self-defense'}
      </p>
    </div>
  );
}
function ExposureSummary({
  summary,
  config,
}: {
  summary: PieceExposure;
  config: Config;
}) {
  return (
    <div className="exposure-summary">
      <p className="muted small">Before moving</p>
      {summary.highestChance === null ? (
        <p className="no-threats">No threats</p>
      ) : (
        <div className="exposure-score">
          <strong>{Math.round(summary.highestChance * 100)}%</strong>
          <span>highest chance</span>
        </div>
      )}
      <p className="eyebrow">ENEMY CAPTURERS</p>
      {summary.attackers.length ? (
        <ul className="threat-list">
          {summary.attackers.map((attacker) => (
            <li key={attacker.square}>
              <div className="threat-capturer">
                <PieceGlyph piece={attacker.piece} />
                <span>
                  <span
                    aria-label={`${attacker.piece.color} ${attacker.piece.kind} ${squareName(attacker.square)}: self strength ${attacker.strength.toFixed(2)}`}
                  >
                    {squareName(attacker.square)} ·{' '}
                    <b>{attacker.strength.toFixed(2)}</b>
                  </span>
                  {attacker.destination !== summary.square && (
                    <small>
                      {' '}
                      via {squareName(attacker.destination)} (en passant)
                    </small>
                  )}
                </span>
                <strong>{Math.round(attacker.probability * 100)}%</strong>
              </div>
              {attacker.destination !== summary.square && (
                <ContributorList
                  title={`DEFENDERS AT ${squareName(attacker.destination)}`}
                  pieces={attacker.defenders}
                />
              )}
              {attacker.supporters.length > 0 && (
                <ContributorList title="SUPPORT" pieces={attacker.supporters} />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">None</p>
      )}
      <ContributorList
        title={
          summary.attackers.some(
            (attacker) => attacker.destination !== summary.square,
          )
            ? `DEFENDERS AT ${squareName(summary.square)}`
            : 'DEFENDERS'
        }
        pieces={summary.defenders}
      />
      {summary.selfDefense && (
        <ContributorList
          title="TARGET SELF-DEFENSE"
          pieces={[summary.selfDefense]}
        />
      )}
      <OddsHint
        config={config}
        odds={summary.attackers[0]}
        subject={
          summary.attackers[0]
            ? `Highest chance: ${summary.attackers[0].piece.kind} ${squareName(summary.attackers[0].square)}`
            : undefined
        }
      />
    </div>
  );
}

export default function App() {
  const { themePreference, setThemePreference } = useThemePreference(playStorage, {
    applyToDocument: true,
  });
  const { label: themeLabel, icon: ThemeIcon } = themes[themePreference];
  const [restoredPlay] = useState(loadSavedPlay);
  const [session, setSession] = useState(restoredPlay.session);
  const [cursor, setCursor] = useState(restoredPlay.cursor);
  const [selected, setSelected] = useState<number | null>(null);
  const [pending, setPending] = useState<Move | null>(null);
  const [captureDetail, setCaptureDetail] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    result: TurnResult;
    odds: Odds;
  } | null>(null);
  const [attackState, setAttack] = useState<{
    base: Session;
    cursor: number;
    next: Session;
    result: TurnResult;
    odds: Odds;
  } | null>(null);
  const attack =
    attackState?.base === session && attackState.cursor === cursor
      ? attackState
      : null;
  const [promotion, setPromotion] = useState<Kind>(
    restoredPlay.preferences.promotion,
  );
  const [opponent, setOpponent] = useState<Opponent>(
    restoredPlay.preferences.opponent,
  );
  const [flipped, setFlipped] = useState(restoredPlay.preferences.flipped);
  const [seed, setSeed] = useState(restoredPlay.preferences.seed);
  const [config, setConfig] = useState<Config>(restoredPlay.preferences.config);
  const [error, setError] = useState('');
  const [botRequest, setBotRequest] = useState<{ position: Position } | null>(
    null,
  );
  const [botFailure, setBotFailure] = useState<Position | null>(null);
  const [recordText, setRecordText] = useState('');
  const [recordError, setRecordError] = useState('');
  const settingsDialogRef = useRef<HTMLDialogElement>(null);
  const recordDialogRef = useRef<HTMLDialogElement>(null);
  const recordTextRef = useRef<HTMLTextAreaElement>(null);
  const [announcement, setAnnouncement] = useState('');
  const squaresRef = useRef<(HTMLButtonElement | null)[]>([]);
  const promotionPickerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pending?.promotion)
      promotionPickerRef.current
        ?.querySelector('button')
        ?.focus({ preventScroll: true });
  }, [pending]);
  const fullReplay = useMemo(() => replay(session), [session]);
  const { position, results } = useMemo(
    () =>
      cursor === session.moves.length ? fullReplay : replay(session, cursor),
    [session, cursor, fullReplay],
  );
  const history = fullReplay.results;
  const initialMoveNumber = Math.max(
    1,
    Number(session.initialFen.trim().split(/\s+/)[5]) || 1,
  );
  const historyRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = historyRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!list) return;
    if (active)
      list.scrollTop =
        active.offsetTop - list.clientHeight / 2 + active.offsetHeight / 2;
    else if (cursor === 0) list.scrollTop = 0;
  }, [cursor, history.length]);
  const reviewing = cursor < session.moves.length;
  const allMoves = useMemo(() => legalMoves(position), [position]);
  const turnIndicator = !reviewing && allMoves.length > 0 ? position.turn : null;
  const botColor =
    opponent === Opponent.Local
      ? null
      : opponent === Opponent.BotWhite
        ? Color.White
        : Color.Black;
  const botTurn = position.turn === botColor && !position.winner && !reviewing;
  const botPaused = botFailure === position;
  const botRequested = (botTurn || botRequest?.position === position) && !botPaused;
  const botThinking =
    !attack && allMoves.length > 0 && botRequested;
  const canMove =
    !position.winner &&
    !attack &&
    !reviewing &&
    !botThinking;
  const moves = useMemo(
    () => selected === null || !canMove ? [] : legalMoves(position, selected),
    [position, selected, canMove],
  );
  const hasCapture = moves.some((move) => captureOdds(position, move, session.config));
  const exposure = useMemo(
    () =>
      selected === null
        ? null
        : pieceExposure(position, selected, session.config),
    [position, selected, session.config],
  );
  const inspectedMove =
    pending ??
    moves.find(
      (move) =>
        move.to === captureDetail &&
        (!move.promotion || move.promotion === promotion),
    );
  const preview = attack
    ? attack.odds
    : inspectedMove
      ? captureOdds(position, inspectedMove, session.config)
      : (feedback?.odds ?? null);
  const outcome = !inspectedMove ? feedback?.result : null;
  const displayedMove = attack?.result.move ?? inspectedMove ?? outcome?.move;
  const shownExposure = !preview && !pending ? exposure : null;
  const kingExposure = useMemo(() => {
    if (position.winner) return null;
    const kingSquare = position.board.findIndex(
      (piece) => piece?.kind === Kind.King && piece.color === position.turn,
    );
    return kingSquare < 0
      ? null
      : pieceExposure(position, kingSquare, session.config);
  }, [position, session.config]);
  const boardExposure =
    attack || pending || position.winner ? null : (exposure ?? kingExposure);
  const mainThreat = boardExposure?.attackers[0];
  const threatColor = mainThreat?.piece.color === Color.White ? 'White' : 'Black';
  const last = results.at(-1);
  const missedMove = last?.success === false ? last.move : null;

  function commit(move: Move) {
    if (botPaused) setError('');
    const next = {
      ...session,
      moves: [...session.moves.slice(0, cursor), move],
    };
    const result = replay(next).results.at(-1)!;
    const odds = captureOdds(position, move, session.config);
    if (odds) {
      setFeedback(null);
      setAttack({ base: session, cursor, next, result, odds });
      setSelected(null);
      setPending(null);
      setAnnouncement('Capture attempt…');
      return;
    }
    setFeedback(null);
    setSession(next);
    setCursor(next.moves.length);
    setSelected(null);
    setPending(null);
    setAnnouncement(
      `${result.color} ${result.piece}: ${moveLabel(result)}${result.roll === null ? '' : `; roll ${(result.roll * 100).toFixed(1)} out of 100`}.`,
    );
  }
  useEffect(() => {
    if (!attack) return;
    const timer = window.setTimeout(
      () => {
        setSession(attack.next);
        setCursor(attack.next.moves.length);
        setFeedback({ result: attack.result, odds: attack.odds });
        setAttack(null);
        setAnnouncement(
          `${attack.result.color} ${attack.result.piece}: ${moveLabel(attack.result)}.`,
        );
      },
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 480,
    );
    return () => window.clearTimeout(timer);
  }, [attack, session, cursor]);
  function cancelPromotion() {
    const from = pending?.from;
    setPending(null);
    if (from !== undefined)
      requestAnimationFrame(() =>
        squaresRef.current[from]?.focus({ preventScroll: true }),
      );
  }
  useEffect(() => {
    playStorage.writeJson(
      {
        session,
        cursor,
        preferences: {
          promotion,
          opponent,
          flipped,
          seed,
          config,
        },
      },
      'play',
    );
  }, [session, cursor, promotion, opponent, flipped, seed, config]);
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 2400);
    return () => window.clearTimeout(timer);
  }, [feedback]);
  useEffect(() => {
    return stopBot;
  }, [opponent]);
  useEffect(() => {
    if (!botThinking || reviewing) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const move = await chooseMove(position, controller.signal);
        if (controller.signal.aborted) return;
        if (move) {
          const next = { ...session, moves: [...session.moves, move] };
          const result = replay(next).results.at(-1)!;
          const odds = captureOdds(position, move, session.config);
          if (odds) {
            setFeedback(null);
            setAttack({ base: session, cursor, next, result, odds });
            setSelected(null);
            setPending(null);
            return;
          }
          setSession(next);
          setCursor(next.moves.length);
          setSelected(null);
          setPending(null);
          setAnnouncement(
            `${result.color} ${result.piece}: ${moveLabel(result)}.`,
          );
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setBotFailure(position);
          setError(error instanceof Error ? error.message : 'Bot unavailable.');
        }
      }
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    botThinking,
    botRequest,
    reviewing,
    allMoves.length,
    position,
    session,
    cursor,
    attack,
  ]);

  function selectSquare(square: number) {
    if (attack) return;
    setCaptureDetail(null);
    setFeedback(null);
    const candidates = moves.filter((move) => move.to === square);
    if (candidates.length) {
      const move =
        candidates.find((move) => move.promotion === promotion) ??
        candidates[0];
      if (move.promotion) setPending(move);
      else commit(move);
      return;
    }
    setPending(null);
    setSelected(position.board[square] && square !== selected ? square : null);
  }
  function start() {
    setAttack(null);
    try {
      const next = createSession(
        START_FEN,
        seed || 'vibe-1',
        playConfig(config),
      );
      setSession(next);
      setConfig(next.config);
      setFeedback(null);
      setCursor(0);
      setSelected(null);
      setPending(null);
      setError('');
      settingsDialogRef.current?.close();
      setAnnouncement('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start game.');
    }
  }
  function seek(value: number) {
    setBotRequest(null);
    setAttack(null);
    setFeedback(null);
    setCursor(value);
    setSelected(null);
    setPending(null);
  }
  useHotkeys(
    [
      { keys: 'left', callback: () => seek(Math.max(0, cursor - 1)) },
      { keys: 'right', callback: () => seek(Math.min(session.moves.length, cursor + 1)) },
      { keys: 'up, home', callback: () => seek(0) },
      { keys: 'down, end', callback: () => seek(session.moves.length) },
    ],
    {
      enabled: (event) =>
        !settingsDialogRef.current?.open &&
        !recordDialogRef.current?.open &&
        event.target instanceof Element &&
        !!event.target.closest('.replay-bar, .move-log'),
      preventDefault: true,
    },
    [cursor, session.moves.length],
  );
  function undo() {
    const count =
      botColor !== null && position.turn !== botColor && cursor >= 2
        ? 2
        : 1;
    const next = {
      ...session,
      moves: session.moves.slice(0, Math.max(0, cursor - count)),
    };
    setSession(next);
    seek(next.moves.length);
    setAnnouncement('Undone.');
  }
  function loadRecord(text: string): boolean {
    try {
      if (text.length > 2_000_000)
        throw new Error('Record must be smaller than 2 MB.');
      const trimmed = text.trim();
      const isFen = !trimmed.startsWith('{');
      const next = isFen
        ? createSession(trimmed, seed || 'vibe-1', playConfig(config))
        : parsePlaySession(trimmed);
      setSession(next);
      seek(0);
      setOpponent(Opponent.Local);
      setConfig(next.config);
      setSeed(next.seed);
      setError('');
      setRecordError('');
      setAnnouncement(isFen ? 'Starting position loaded.' : 'Record loaded.');
      return true;
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not read record.';
      setError(message);
      setRecordError(message);
      return false;
    }
  }
  function openRecordDialog() {
    setRecordText(JSON.stringify(session));
    setRecordError('');
    recordDialogRef.current?.showModal();
    requestAnimationFrame(() => {
      recordTextRef.current?.focus();
      recordTextRef.current?.select();
    });
  }
  const orderedSquares = Array.from({ length: 64 }, (_, i) =>
    flipped
      ? Math.floor(i / 8) * 8 + 7 - (i % 8)
      : (7 - Math.floor(i / 8)) * 8 + (i % 8),
  );
  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="wordmark" href="./">
          <img className="logo-mark" src={logo} alt="" width="44" height="44" />
          Chance Chess
        </a>
        <button className="primary-button new-game-button" onClick={start}>
          New game
        </button>
        <div className="header-actions">
          <details className="rules">
            <summary className="header-icon" aria-label="How to play">
              <span aria-hidden="true">?</span>
            </summary>
            <div className="rules-content">
              <p>Capture the king to win. Check is ignored.</p>
              <p>
                Captures use the shown odds. A miss spends your turn; both
                pieces stay put.
              </p>
              <p>
                Percentages mark captures you can try. The amber strip shows
                the strongest capture threat to the selected piece. With no selection it warns about an exposed king.
              </p>
              <p>
                Capture odds depend on the ratio of combined attacking
                strength to combined defending strength. More attacking
                strength raises the odds; more defending strength lowers
                them. Pieces in a battery count too—for example, both
                doubled rooks.
              </p>
              <p>
                Castling may cross attacked squares. En passant counts
                influence at the landing square, plus the captured pawn’s
                self-defense.
              </p>
              <p>No draw rules yet.</p>
              <p>
                Bot assumes captures succeed.{' '}
                <a href={`${import.meta.env.BASE_URL}engine/SOURCE.md`}>
                  Fairy-Stockfish source &amp; license
                </a>
              </p>
            </div>
          </details>
          <button
            className="text-button header-icon"
            aria-label="Settings"
            onClick={() => settingsDialogRef.current?.showModal()}
          >
            <FaGear aria-hidden="true" focusable="false" />
          </button>
        </div>
      </header>
      <main>
        <div className="play-layout">
          <section className="board-section" aria-label="Game board">
            <div className={`board-frame${reviewing ? ' reviewing' : ''}`}>
              {turnIndicator && (
                <span
                  className={`board-turn ${(turnIndicator === Color.White) !== flipped ? 'bottom' : 'top'}`}
                  role="img"
                  aria-label={`${turnIndicator} to move`}
                >
                  {kingExposure?.attackers.length ? (
                    <FaTriangleExclamation role="img" aria-label="King threatened" />
                  ) : null}
                </span>
              )}
              <div className="board" aria-label="Chess board">
                {orderedSquares.map((square, i) => {
                  const piece = position.board[square];
                  const destination = moves.find((move) => move.to === square);
                  const odds = destination
                    ? captureOdds(position, destination, session.config)
                    : null;
                  const capturePercent = odds
                    ? Math.round(odds.probability * 100)
                    : null;
                  const incoming =
                    boardExposure?.square === square ? mainThreat : undefined;
                  const threatPercent = selected === square && incoming
                    ? Math.round(incoming.probability * 100)
                    : null;
                  const missedHere = missedMove?.to === square;
                  const capturedHere =
                    feedback?.result.success && feedback.result.move.to === square;
                  const label = `${squareName(square)}${piece ? ` ${piece.color} ${piece.kind}` : ' empty'}${destination ? (capturePercent !== null ? `, capture ${capturePercent} percent` : ', available move') : ''}`;
                  const description = [
                    missedHere &&
                      `Capture attempt from ${squareName(missedMove.from)} missed.`,
                    incoming &&
                      `Incoming capture: ${Math.round(incoming.probability * 100)} percent from ${incoming.piece.color} ${incoming.piece.kind} on ${squareName(incoming.square)}.`,
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <button
                      key={square}
                      ref={(node) => {
                        squaresRef.current[square] = node;
                      }}
                      className={[
                        'square',
                        attack?.result.move.from === square
                          ? 'attack-source'
                          : '',
                        (file(square) + rank(square)) % 2 === 0
                          ? 'dark-square'
                          : 'light-square',
                        selected === square ? 'selected' : '',
                        preview && inspectedMove?.to === square
                          ? 'pending'
                          : '',
                        last && [last.move.from, last.move.to].includes(square)
                          ? 'last-move'
                          : '',
                        capturedHere ? 'capture-success' : '',
                        missedHere ? 'capture-failure' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      aria-label={label}
                      aria-description={description || undefined}
                      aria-pressed={selected === square}
                      onClick={() => selectSquare(square)}
                      onKeyDown={(event) => {
                        const offsets: Record<string, number> = {
                          ArrowLeft: -1,
                          ArrowRight: 1,
                          ArrowUp: -8,
                          ArrowDown: 8,
                        };
                        const offset = offsets[event.key];
                        if (offset !== undefined) {
                          event.preventDefault();
                          const next = i + offset;
                          if (
                            next >= 0 &&
                            next < 64 &&
                            (Math.abs(offset) === 8 ||
                              Math.floor(i / 8) === Math.floor(next / 8))
                          )
                            squaresRef.current[orderedSquares[next]]?.focus();
                        }
                        if (event.key === 'Escape') {
                          setSelected(null);
                          setPending(null);
                        }
                      }}
                    >
                      {i % 8 === 0 && (
                        <span className="coordinate rank-label">
                          {rank(square) + 1}
                        </span>
                      )}
                      {i >= 56 && (
                        <span className="coordinate file-label">
                          {'abcdefgh'[file(square)]}
                        </span>
                      )}
                      {piece && <PieceGlyph piece={piece} />}
                      {(missedHere || capturedHere) && (
                        <span
                          className="capture-badge"
                          aria-hidden="true"
                        >
                          {missedHere ? 'Miss' : '✓'}
                        </span>
                      )}
                      {threatPercent !== null && (
                        <span className="board-odds threat-odds" aria-hidden="true">
                          <FaTriangleExclamation />
                          <span>{threatPercent}<small>%</small></span>
                        </span>
                      )}
                      {capturePercent !== null ? (
                        <span className="board-odds capture-odds" aria-hidden="true">
                          <span>
                            {capturePercent}
                            <small>%</small>
                          </span>
                        </span>
                      ) : destination ? (
                        <span className="move-dot" />
                      ) : null}
                    </button>
                  );
                })}
                {attack &&
                  (() => {
                    const from = orderedSquares.indexOf(
                      attack.result.move.from,
                    );
                    const to = orderedSquares.indexOf(attack.result.move.to);
                    return (
                      <span
                        aria-hidden="true"
                        className={`attacking-piece ${attack.result.success ? 'attack-lands' : 'attack-recoils'}`}
                        style={
                          {
                            left: `${(from % 8) * 12.5}%`,
                            top: `${Math.floor(from / 8) * 12.5}%`,
                            '--attack-x': `${((to % 8) - (from % 8)) * 100}%`,
                            '--attack-y': `${(Math.floor(to / 8) - Math.floor(from / 8)) * 100}%`,
                          } as CSSProperties
                        }
                      >
                        <PieceGlyph
                          piece={{
                            color: attack.result.color,
                            kind: attack.result.piece,
                          }}
                        />
                      </span>
                    );
                  })()}
              </div>
              {pending?.promotion && (
                <div className="promotion-overlay">
                  <button
                    className="promotion-scrim"
                    aria-label="Dismiss promotion"
                    tabIndex={-1}
                    onClick={cancelPromotion}
                  />
                  <div
                    ref={promotionPickerRef}
                    role="dialog"
                    aria-label="Choose promotion"
                    className={`promotion-picker${(flipped ? rank(pending.to) === 0 : rank(pending.to) === 7) ? '' : ' from-bottom'}`}
                    style={{
                      left: `${(flipped ? 7 - file(pending.to) : file(pending.to)) * 12.5}%`,
                      ...((
                        flipped
                          ? rank(pending.to) === 0
                          : rank(pending.to) === 7
                      )
                        ? { top: 0 }
                        : { bottom: 0 }),
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') {
                        event.preventDefault();
                        cancelPromotion();
                      }
                      if (event.key === 'Tab') {
                        const buttons = [
                          ...event.currentTarget.querySelectorAll('button'),
                        ];
                        const index = buttons.indexOf(
                          document.activeElement as HTMLButtonElement,
                        );
                        const next =
                          (index + (event.shiftKey ? -1 : 1) + buttons.length) %
                          buttons.length;
                        event.preventDefault();
                        buttons[next]?.focus({ preventScroll: true });
                      }
                    }}
                  >
                    {PROMOTIONS.map((kind) => (
                      <button
                        key={kind}
                        className="promotion-choice"
                        aria-label={`Promote to ${kind}`}
                        onClick={() => {
                          const move = { ...pending, promotion: kind };
                          setPromotion(kind);
                          commit(move);
                          requestAnimationFrame(() =>
                            squaresRef.current[move.to]?.focus({
                              preventScroll: true,
                            }),
                          );
                        }}
                      >
                        <PieceGlyph
                          piece={{
                            kind,
                            color: position.board[pending.from]!.color,
                          }}
                        />
                      </button>
                    ))}
                    <button
                      className="promotion-cancel"
                      aria-label="Cancel promotion"
                      onClick={cancelPromotion}
                    >
                      ×
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="board-toolbar">
              <select
                aria-label="Players"
                value={opponent}
                onChange={(e) => {
                  const next = e.target.value as Opponent;
                  setOpponent(next);
                  if (next !== Opponent.Local)
                    setFlipped(next === Opponent.BotWhite);
                  setBotRequest(null);
                  setBotFailure(null);
                  setError('');
                  setPending(null);
                  setSelected(null);
                }}
              >
                <option value={Opponent.BotBlack}>As White vs bot</option>
                <option value={Opponent.BotWhite}>As Black vs bot</option>
                <option value={Opponent.Local}>Two players</option>
              </select>
              <button
                className="text-button"
                disabled={
                  !!position.winner ||
                  reviewing ||
                  botThinking ||
                  !!attack ||
                  !!pending ||
                  !allMoves.length
                }
                onClick={() => {
                  setBotFailure(null);
                  setError('');
                  setBotRequest({ position });
                }}
              >
                {botThinking ? (
                  <><span className="bot-spinner" aria-hidden="true" /> Thinking…</>
                ) : botPaused ? 'Retry bot' : 'Play for me'}
              </button>
              <button
                className="text-button"
                disabled={cursor === 0 || reviewing}
                onClick={undo}
              >
                ↶ Undo
              </button>
            </div>
            <div className="play-announcement" role="status" aria-live="polite">
              {announcement}
            </div>
            <section className="replay-bar" aria-label="Replay controls">
              <div
                className="move-navigation"
                role="group"
                aria-label="Move navigation"
              >
                <button
                  aria-label="First turn"
                  disabled={!cursor}
                  onClick={() => seek(0)}
                >
                  <FaBackwardStep aria-hidden="true" />
                </button>
                <button
                  aria-label="Previous turn"
                  disabled={!cursor}
                  onClick={() => seek(cursor - 1)}
                >
                  <FaChevronLeft aria-hidden="true" />
                </button>
                <button
                  aria-label="Next turn"
                  disabled={!reviewing}
                  onClick={() => seek(cursor + 1)}
                >
                  <FaChevronRight aria-hidden="true" />
                </button>
                <button
                  aria-label="Latest turn"
                  className={reviewing ? 'return-to-live' : undefined}
                  disabled={!reviewing}
                  onClick={() => seek(session.moves.length)}
                >
                  {reviewing ? 'Latest' : <FaForwardStep aria-hidden="true" />}
                </button>
                <button
                  aria-label="Flip board"
                  onClick={() => setFlipped(!flipped)}
                >
                  <FaArrowsUpDown aria-hidden="true" />
                </button>
              </div>
              <output aria-label="Replay position">{cursor} / {session.moves.length}</output>
              {reviewing && (
                <button
                  className="text-button"
                  onClick={() => {
                    setSession({
                      ...session,
                      moves: session.moves.slice(0, cursor),
                    });
                    setAnnouncement('Resumed.');
                  }}
                >
                  Continue from here
                </button>
              )}
            </section>
          </section>
          <aside className="side-panel">
            <section className="activity-panel">
              <div className="section-heading">
                <h3>Move record</h3>
                <span>
                  {history.length} {history.length === 1 ? 'turn' : 'turns'}
                </span>
              </div>
              <div className="move-log-heading" aria-hidden="true">
                <span />
                <span className={turnIndicator === Color.White ? 'active-turn' : undefined}>White</span>
                <span className={turnIndicator === Color.Black ? 'active-turn' : undefined}>Black</span>
              </div>
              {history.length ? (
                <ol className="move-log" ref={historyRef}>
                  {history.map((result, i) => (
                    <li key={i}>
                      {(result.color === Color.White || i === 0) && (
                        <span className="move-index">
                          {Math.floor(
                            (i + (history[0].color === Color.Black ? 1 : 0)) /
                              2,
                          ) + initialMoveNumber}
                          .
                        </span>
                      )}
                      <button
                        className={`history-move ${result.color}`}
                        aria-current={cursor === i + 1 ? 'step' : undefined}
                        aria-label={`${i + 1}. ${moveLabel(result, { showOdds: false })}`}
                        onClick={() => seek(i + 1)}
                      >
                        <span>{result.notation}</span>
                        {result.captured && (
                          <small
                            className={`move-outcome ${result.success ? 'success' : 'miss'}`}
                          >
                            {result.success ? 'captured' : 'missed'}
                          </small>
                        )}
                      </button>
                    </li>
                  ))}
                </ol>
              ) : null}
              {fullReplay.position.winner ? (
                <p className="game-result" role="status">
                  <strong>{fullReplay.position.winner === Color.White ? '1–0' : '0–1'}</strong>
                  {' · '}{fullReplay.position.winner === Color.White ? 'White' : 'Black'} wins by king capture
                </p>
              ) : !reviewing && !allMoves.length ? (
                <p className="game-result" role="status">No legal moves</p>
              ) : null}
            </section>
            {(pending || preview || shownExposure) && (
              <section className="decision-panel">
                {(pending || preview) && (
                  <p className="eyebrow">
                    {pending
                      ? 'CHOOSE PROMOTION'
                      : outcome
                        ? 'CAPTURE RESULT'
                        : 'CAPTURE PREVIEW'}
                  </p>
                )}
                <h2>
                  {displayedMove && (preview || pending)
                    ? (attack?.result.notation ?? outcome?.notation ?? moveNotation(position, displayedMove))
                    : selected !== null && position.board[selected] ? (
                      <span className="exposure-piece" aria-label={`${position.board[selected].color} ${position.board[selected].kind} on ${squareName(selected)}`}>
                        <PieceGlyph piece={position.board[selected]} />
                        {squareName(selected)}
                      </span>
                    ) : null}
                </h2>
                {shownExposure && mainThreat && (
                  <p className="board-readout">
                    <FaTriangleExclamation aria-hidden="true" />
                    <span>{mainThreat.piece.color === position.turn
                      ? `${threatColor} threat`
                      : `Threat if ${threatColor} moved`}</span>
                    <strong>{mainThreat.notation} · {Math.round(mainThreat.probability * 100)}%</strong>
                  </p>
                )}
                {hasCapture && (
                  <label className="capture-details">
                    Capture details
                    <select
                      aria-label="Capture details"
                      value={captureDetail ?? ''}
                      onChange={(event) => {
                        setCaptureDetail(
                          event.target.value === ''
                            ? null
                            : Number(event.target.value),
                        );
                      }}
                    >
                      <option value="">Choose a target</option>
                      {moves
                        .filter(
                          (move, index) =>
                            moves.findIndex(
                              (candidate) => candidate.to === move.to,
                            ) === index,
                        )
                        .map((move) => {
                          const odds = captureOdds(
                            position,
                            move,
                            session.config,
                          );
                          return odds ? (
                            <option key={move.to} value={move.to}>
                              {moveNotation(position, move)} ·{' '}
                              {Math.round(odds.probability * 100)}%
                            </option>
                          ) : null;
                        })}
                    </select>
                  </label>
                )}
                {preview ? (
                  <>
                    <div
                      className={`probability${outcome ? (outcome.success ? ' outcome-success' : ' outcome-failure') : ''}`}
                    >
                      <strong>
                        {Math.round(preview.probability * 100)}
                        <span>%</span>
                      </strong>
                      <span>
                        {outcome && (
                          <b className="outcome-label">
                            {outcome.success ? 'Captured' : 'Missed'}
                          </b>
                        )}
                        capture chance
                      </span>
                    </div>
                    <div className="probability-track">
                      <div style={{ width: `${preview.probability * 100}%` }} />
                    </div>
                    <ContributorList
                      title="ATTACKERS"
                      pieces={preview.attackers}
                    />
                    <ContributorList
                      title="DEFENDERS"
                      pieces={preview.defenders}
                    />
                    {preview.selfDefense && (
                      <ContributorList
                        title="TARGET SELF-DEFENSE"
                        pieces={[preview.selfDefense]}
                      />
                    )}
                    {(outcome || preview.target !== displayedMove!.to) && (
                      <p className="muted small">
                        {preview.target !== displayedMove!.to
                          ? `En passant at ${squareName(displayedMove!.to)}; captures ${squareName(preview.target)}. `
                          : ''}
                        {outcome
                          ? `Roll ${(outcome.roll! * 100).toFixed(2)}; need < ${(outcome.probability * 100).toFixed(2)}.`
                          : ''}
                      </p>
                    )}
                    <OddsHint config={session.config} odds={preview} />
                  </>
                ) : shownExposure ? (
                  <details
                    className="exposure-details"
                    key={shownExposure.square}
                  >
                    <summary>Piece exposure</summary>
                    <ExposureSummary
                      summary={shownExposure}
                      config={session.config}
                    />
                  </details>
                ) : null}
              </section>
            )}
            <div className="record-actions">
              <button onClick={openRecordDialog}>
                Game record
              </button>
            </div>
          </aside>
        </div>
        <dialog
          ref={settingsDialogRef}
          className="settings-dialog"
          aria-labelledby="settings-title"
        >
          <div className="section-heading">
            <h2 id="settings-title">Settings</h2>
            <button
              className="text-button"
              aria-label="Close settings"
              onClick={() => settingsDialogRef.current?.close()}
            >
              ✕
            </button>
          </div>
          <div className="lab-content">
            <div className="theme-setting">
              <span>Appearance</span>
              <button
                type="button"
                className="theme-cycle-button"
                aria-label={`Appearance: ${themeLabel}. Change theme.`}
                onClick={() =>
                  setThemePreference((current) => themes[current].next)
                }
              >
                <ThemeIcon aria-hidden="true" focusable="false" />
                {themeLabel}
              </button>
            </div>
            <p className="settings-note muted small">
              Probability changes apply to new games.
            </p>{' '}
            <div className="settings-actions">
              <button className="primary-button" onClick={start}>
                Apply and start new game
              </button>
              <button
                className="text-button"
                onClick={() =>
                  setConfig({
                    ...DEFAULT_CONFIG,
                    selfDefense: true,
                    xraySupport: true,
                  })
                }
              >
                Restore probability defaults
              </button>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="lab-settings">
              <label>
                Strength exponent α
                <input
                  type="number"
                  min="0"
                  max="2"
                  step="0.1"
                  value={config.alpha}
                  onChange={(e) =>
                    setConfig({ ...config, alpha: Number(e.target.value) })
                  }
                />
              </label>
              <label>
                Attack multiplier k
                <input
                  type="number"
                  min="0.1"
                  max="10"
                  step="0.1"
                  value={config.attackMultiplier}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      attackMultiplier: Number(e.target.value),
                    })
                  }
                />
              </label>
              <label>
                Self bonus b
                <input
                  type="number"
                  min="0"
                  max="2"
                  step="0.1"
                  value={config.selfBonus}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      selfBonus: Number(e.target.value),
                    })
                  }
                />
              </label>
              <label>
                King base value
                <input
                  type="number"
                  min="0.1"
                  max="100"
                  step="0.5"
                  value={config.kingValue}
                  onChange={(e) =>
                    setConfig({ ...config, kingValue: Number(e.target.value) })
                  }
                />
              </label>
              <label>
                Random seed
                <input
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                  maxLength={120}
                />
              </label>
            </div>
            <MathWorkbench config={config} onConfig={setConfig} />
          </div>
          {import.meta.env.DEV && (
            <button
              className="primary-button clear-storage-button"
              onClick={() => {
                if (
                  window.confirm('Clear this browser’s saved game and preferences?')
                ) {
                  playStorage.clear();
                  window.location.reload();
                }
              }}
            >
              Clear saved game and preferences
            </button>
          )}
        </dialog>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </main>
      <dialog
        ref={recordDialogRef}
        className="record-dialog"
        aria-labelledby="record-dialog-title"
      >
        <div className="section-heading">
          <h2 id="record-dialog-title">Game record</h2>
          <button
            className="text-button"
            aria-label="Close game record"
            onClick={() => recordDialogRef.current?.close()}
          >
            Close ×
          </button>
        </div>
        <label htmlFor="record-text" className="eyebrow">
          GAME RECORD (JSON) OR STARTING FEN
        </label>
        <textarea
          ref={recordTextRef}
          id="record-text"
          spellCheck={false}
          value={recordText}
          onChange={(e) => setRecordText(e.target.value)}
          placeholder="Paste a game record or starting FEN here…"
        />
        {recordError && (
          <p className="error" role="alert">
            {recordError}
          </p>
        )}
        <div className="decision-actions">
          <button
            className="primary-button"
            disabled={!recordText.trim()}
            onClick={() => {
              if (loadRecord(recordText)) recordDialogRef.current?.close();
            }}
          >
            Load record
          </button>
        </div>
      </dialog>
      <footer>
        <SourceBadge
          unstyled
          className="source-badge"
          href="https://github.com/taylorvance/chancechess"
        />
        <BrandBadge unstyled className="brand-badge" />
      </footer>
    </div>
  );
}
