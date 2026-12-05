import type { CSSProperties } from 'react';
import {
  FaGear,
  FaBackwardStep,
  FaChevronLeft,
  FaChevronRight,
  FaForwardStep,
} from 'react-icons/fa6';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BrandBadge, writeClipboardText } from '@taylorvance/tv-shared-web';
import { ProjectStorageInspector } from '@taylorvance/tv-shared-web/storage-dev';
import { chooseMove } from './game/bot';
import {
  DEFAULT_CONFIG,
  captureOdds,
  Color,
  contributors,
  file,
  Kind,
  legalMoves,
  moveLabel,
  PROMOTIONS,
  rank,
  seedNumber,
  squareName,
} from './game/engine';
import type {
  Config,
  Contributor,
  Move,
  Odds,
  TurnResult,
} from './game/engine';
import { SCENARIOS } from './game/scenarios';
import { createSession, parseSession, replay } from './game/session';
import type { Session } from './game/session';
import { loadSavedPlay, Opponent, playStorage } from './game/persistence';
import { MathWorkbench } from './MathWorkbench';
import { PieceGlyph } from './PieceGlyph';
import { pieceExposure } from './game/analysis';
import type { PieceExposure } from './game/analysis';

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
            <span key={p.square} className="contributor">
              <PieceGlyph piece={p.piece} />
              <span>
                {p.piece.color} {p.piece.kind} · {squareName(p.square)}
                <small> · {p.strength.toFixed(2)}</small>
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
      <p>
        A = total attack; D = defenders + target. More A helps; more D resists.{' '}
        Chance = kA / (kA + D), with k = {config.attackMultiplier}.
      </p>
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
        Piece weight = value^{config.alpha}. Capturer
        {config.selfDefense ? ' and target' : ''} × {1 + config.selfBonus}{' '}
        (included above).
        {!config.selfDefense && ' Target self-defense is off.'}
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
      <p className="muted small">
        Current position, assuming {summary.enemy} moves. No lookahead.
      </p>
      {summary.highestChance === null ? (
        <p className="no-threats">No enemy capture available.</p>
      ) : (
        <div className="exposure-score">
          <strong>{Math.round(summary.highestChance * 100)}%</strong>
          <span>highest capture chance</span>
        </div>
      )}
      <p className="eyebrow">ENEMY CAPTURERS</p>
      {summary.attackers.length ? (
        <ul className="threat-list">
          {summary.attackers.map((attacker) => (
            <li key={attacker.square}>
              <PieceGlyph piece={attacker.piece} />
              <span>
                {attacker.piece.kind} · {squareName(attacker.square)}
                {attacker.destination !== summary.square && (
                  <small>
                    {' '}
                    via {squareName(attacker.destination)} (en passant)
                  </small>
                )}
              </span>
              <strong>{Math.round(attacker.probability * 100)}%</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">None</p>
      )}
      <ContributorList title="DEFENDERS" pieces={summary.defenders} />
      {summary.selfDefense && (
        <ContributorList
          title="TARGET SELF-DEFENSE"
          pieces={[summary.selfDefense]}
        />
      )}
      <p className="muted small">These odds apply before any pieces move.</p>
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
function download(session: Session) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'chance-chess-record.json';
  link.click();
  URL.revokeObjectURL(url);
}
export default function App() {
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
  const [showInfluence, setShowInfluence] = useState(
    restoredPlay.preferences.showInfluence,
  );
  const [scenario, setScenario] = useState(restoredPlay.preferences.scenario);
  const [seed, setSeed] = useState(restoredPlay.preferences.seed);
  const [config, setConfig] = useState<Config>(restoredPlay.preferences.config);
  const [customFen, setCustomFen] = useState(
    restoredPlay.preferences.customFen,
  );
  const [error, setError] = useState('');
  const [recordText, setRecordText] = useState('');
  const [recordError, setRecordError] = useState('');
  const settingsDialogRef = useRef<HTMLDialogElement>(null);
  const recordDialogRef = useRef<HTMLDialogElement>(null);
  const recordTextRef = useRef<HTMLTextAreaElement>(null);
  const [announcement, setAnnouncement] = useState(
    'Select a piece to see its moves.',
  );
  const inputRef = useRef<HTMLInputElement>(null);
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
  const canMove =
    !position.winner &&
    !attack &&
    !reviewing &&
    !(opponent === Opponent.Bot && position.turn === Color.Black);
  const moves = useMemo(
    () => (selected === null || !canMove ? [] : legalMoves(position, selected)),
    [position, selected, canMove],
  );
  const exposure = useMemo(
    () =>
      selected === null
        ? null
        : pieceExposure(position, selected, session.config),
    [position, selected, session.config],
  );
  const allMoves = useMemo(() => legalMoves(position), [position]);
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
  const botTurn =
    opponent === Opponent.Bot &&
    position.turn === Color.Black &&
    !position.winner &&
    !reviewing;
  const last = results.at(-1);
  const status = position.winner
    ? `${position.winner === Color.White ? 'White' : 'Black'} wins`
    : allMoves.length === 0
      ? 'No legal moves'
      : `${position.turn === Color.White ? 'White' : 'Black'} to move`;

  function commit(move: Move) {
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
          showInfluence,
          scenario,
          seed,
          config,
          customFen,
        },
      },
      'play',
    );
  }, [
    session,
    cursor,
    promotion,
    opponent,
    flipped,
    showInfluence,
    scenario,
    seed,
    config,
    customFen,
  ]);
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 2400);
    return () => window.clearTimeout(timer);
  }, [feedback]);
  useEffect(() => {
    if (!botTurn || attack || allMoves.length === 0) return;
    const timer = window.setTimeout(() => {
      const choice = chooseMove(
        position,
        session.config,
        seedNumber(`${session.seed}-bot-${cursor}`),
      );
      if (choice.move) {
        const next = { ...session, moves: [...session.moves, choice.move] };
        const result = replay(next).results.at(-1)!;
        const odds = captureOdds(position, choice.move, session.config);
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
        setAnnouncement(`Black ${result.piece}: ${moveLabel(result)}.`);
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [botTurn, allMoves.length, position, session, cursor, attack]);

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
      const fen =
        scenario === 'custom'
          ? customFen
          : SCENARIOS.find((s) => s.id === scenario)!.fen;
      const next = createSession(fen, seed || 'vibe-1', config);
      setSession(next);
      setConfig(next.config);
      setFeedback(null);
      setCursor(0);
      setSelected(null);
      setPending(null);
      setError('');
      settingsDialogRef.current?.close();
      setAnnouncement('New game. Select a piece to see its moves.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start game.');
    }
  }
  function seek(value: number) {
    setAttack(null);
    setFeedback(null);
    setCursor(value);
    setSelected(null);
    setPending(null);
  }
  useEffect(() => {
    function navigate(event: KeyboardEvent) {
      const target = event.target;
      if (
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        settingsDialogRef.current?.open ||
        recordDialogRef.current?.open ||
        (target instanceof Element &&
          target.closest('input, select, textarea, [contenteditable], .board'))
      )
        return;
      const next =
        event.key === 'ArrowLeft'
          ? cursor - 1
          : event.key === 'ArrowRight'
            ? cursor + 1
            : event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? session.moves.length
                : null;
      if (next === null) return;
      event.preventDefault();
      seek(Math.max(0, Math.min(session.moves.length, next)));
    }
    window.addEventListener('keydown', navigate);
    return () => window.removeEventListener('keydown', navigate);
  }, [cursor, session.moves.length]);
  function undo() {
    const count =
      opponent === Opponent.Bot && position.turn === Color.White && cursor >= 2
        ? 2
        : 1;
    const next = {
      ...session,
      moves: session.moves.slice(0, Math.max(0, cursor - count)),
    };
    setSession(next);
    seek(next.moves.length);
    setAnnouncement('Move undone; random state restored.');
  }
  function loadRecord(text: string, allowFen = false): boolean {
    try {
      if (text.length > 2_000_000)
        throw new Error('Record must be smaller than 2 MB.');
      const trimmed = text.trim();
      const isFen = allowFen && !trimmed.startsWith('{');
      const next = isFen
        ? createSession(trimmed, seed || 'vibe-1', config)
        : parseSession(trimmed);
      setSession(next);
      seek(0);
      setOpponent(Opponent.Local);
      setConfig(next.config);
      setSeed(next.seed);
      setCustomFen(next.initialFen);
      setScenario('custom');
      setError('');
      setRecordError('');
      setAnnouncement(
        isFen
          ? 'Starting position loaded.'
          : 'Record loaded. Use the replay controls to step through it.',
      );
      return true;
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not read record.';
      setError(message);
      setRecordError(message);
      return false;
    }
  }
  async function importRecord(file?: File) {
    if (!file) return;
    try {
      if (file.size > 2_000_000)
        throw new Error('Record must be smaller than 2 MB.');
      loadRecord(await file.text());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read record.');
    }
  }
  function openRecordText(text = '', select = false) {
    setRecordText(text);
    setRecordError('');
    recordDialogRef.current?.showModal();
    requestAnimationFrame(() => {
      recordTextRef.current?.focus();
      if (select) recordTextRef.current?.select();
    });
  }
  async function copyRecord() {
    const text = JSON.stringify(session, null, 2);
    if (await writeClipboardText(text)) setAnnouncement('Game record copied.');
    else openRecordText(text, true);
  }
  function botStep() {
    const choice = chooseMove(
      position,
      session.config,
      seedNumber(`${session.seed}-bot-${cursor}`),
    );
    if (choice.move) commit(choice.move);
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
          <span className="logo-mark" aria-hidden="true">
            <PieceGlyph piece={{ kind: Kind.Knight, color: Color.Black }} />
          </span>{' '}
          chance chess
        </a>
        <button className="primary-button new-game-button" onClick={start}>
          New game
        </button>
        <button
          className="text-button settings-button"
          aria-label="Settings"
          onClick={() => settingsDialogRef.current?.showModal()}
        >
          <FaGear aria-hidden="true" focusable="false" />
        </button>
      </header>
      <main>
        <div className="play-layout">
          <section className="board-section" aria-label="Game board">
            <div className="board-heading">
              <div className="turn-status">
                <span className={`turn-dot ${position.turn}`} />
                <h2>{status}</h2>
                {!position.winner && (
                  <span className="turn-number">TURN {cursor + 1}</span>
                )}
              </div>
              <div className="board-heading-actions">
                {' '}
                <details className="rules">
                  <summary>
                    How to play <span aria-hidden="true">↗</span>
                  </summary>
                  <div className="rules-content">
                    <p>
                      Move as in chess, without check restrictions. Even kings
                      may enter danger. Capture the opposing king to win.
                    </p>
                    <p>
                      Click a piece, then a destination to move or attempt a
                      capture. Odds appear on capture targets; use Capture
                      details in the side panel to see contributors before
                      attacking. A miss spends your turn; both pieces stay put.
                    </p>
                    <p>
                      Attackers add influence; defenders reduce your chance. The
                      self-defense trial lets the target add its own strength.
                      With x-ray support on, sliding influence passes through a
                      friend only when it also supports the same target; enemies
                      block it. Movement stays blocked. Kings have no special
                      immunity.
                    </p>
                    <p>
                      Castling may cross attacked squares. En passant uses
                      influence at the captured pawn’s square. Choose a
                      promotion piece in the popup on the board.
                    </p>
                    <p>
                      Draw rules are still open. Undo and replay are available
                      for experiments.
                    </p>
                  </div>
                </details>{' '}
                <button
                  className="icon-button"
                  onClick={() => setFlipped(!flipped)}
                  aria-label="Flip board"
                >
                  ⇅
                </button>
              </div>
            </div>
            <div className="board-frame">
              <div className="board" aria-label="Chess board">
                {orderedSquares.map((square, i) => {
                  const piece = position.board[square];
                  const destination = moves.find((move) => move.to === square);
                  const odds = destination
                    ? captureOdds(position, destination, session.config)
                    : null;
                  const whiteInfluence = showInfluence
                    ? contributors(
                        position,
                        square,
                        Color.White,
                        session.config.xraySupport,
                      ).length
                    : 0;
                  const blackInfluence = showInfluence
                    ? contributors(
                        position,
                        square,
                        Color.Black,
                        session.config.xraySupport,
                      ).length
                    : 0;
                  const label = `${squareName(square)}${piece ? ` ${piece.color} ${piece.kind}` : ' empty'}${destination ? (odds ? `, capture ${Math.round(odds.probability * 100)} percent` : ', available move') : ''}`;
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
                        feedback?.result.move.to === square
                          ? feedback.result.success
                            ? 'capture-success'
                            : 'capture-failure'
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      aria-label={label}
                      aria-description={
                        showInfluence
                          ? `White influence ${whiteInfluence}; black influence ${blackInfluence}`
                          : undefined
                      }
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
                      {feedback?.result.move.to === square && (
                        <span
                          key={cursor}
                          className="capture-badge"
                          aria-hidden="true"
                        >
                          {feedback.result.success ? '✓' : 'Miss'}
                        </span>
                      )}
                      {destination &&
                        (odds ? (
                          <span className="odds-tag">
                            {Math.round(odds.probability * 100)}%
                          </span>
                        ) : (
                          <span className="move-dot" />
                        ))}
                      {showInfluence && (
                        <span className="influence-count">
                          <span>{whiteInfluence || '·'}</span>
                          <span>{blackInfluence || '·'}</span>
                        </span>
                      )}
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
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={showInfluence}
                  onChange={(e) => setShowInfluence(e.target.checked)}
                />{' '}
                Show influence{' '}
                <span className="influence-key">White / Black</span>
              </label>
              <button
                className="text-button"
                disabled={cursor === 0 || reviewing}
                onClick={undo}
              >
                ↶ Undo
              </button>
            </div>
            <div className="status-message" role="status" aria-live="polite">
              {reviewing
                ? `Reviewing turn ${cursor} of ${session.moves.length}. Continue from here to play this position.`
                : position.winner
                  ? `${status} by king capture.`
                  : botTurn
                    ? 'Black is considering a move…'
                    : announcement}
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
                  disabled={!reviewing}
                  onClick={() => seek(session.moves.length)}
                >
                  <FaForwardStep aria-hidden="true" />
                </button>
              </div>
              <span>
                {cursor} / {session.moves.length}
              </span>
              <input
                aria-label="Replay turn"
                type="range"
                min="0"
                max={session.moves.length}
                value={cursor}
                onChange={(e) => seek(Number(e.target.value))}
              />
              <span className="navigation-hint">← → moves · Home / End</span>
              {reviewing && (
                <button
                  className="text-button"
                  onClick={() => {
                    setSession({
                      ...session,
                      moves: session.moves.slice(0, cursor),
                    });
                    setAnnouncement('Continue from this position.');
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
                <span>White</span>
                <span>Black</span>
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
                        aria-label={`${i + 1}. ${moveLabel(result)}`}
                        onClick={() => seek(i + 1)}
                      >
                        <span>{result.notation}</span>
                        {result.captured && (
                          <small
                            className={`move-outcome ${result.success ? 'success' : 'miss'}`}
                          >
                            {Math.round(result.probability * 100)}% ·{' '}
                            {result.success ? 'captured' : 'missed'}
                          </small>
                        )}
                        {result.roll !== null && (
                          <small className="move-roll">
                            Roll {(result.roll * 100).toFixed(2)}; needs &lt;{' '}
                            {(result.probability * 100).toFixed(2)}
                          </small>
                        )}
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="muted small empty-log">No moves yet.</p>
              )}
            </section>
            <section className="decision-panel">
              <p className="eyebrow">
                {pending
                  ? 'CHOOSE PROMOTION'
                  : outcome
                    ? 'CAPTURE RESULT'
                    : preview
                      ? 'CAPTURE PREVIEW'
                      : shownExposure
                        ? 'PIECE EXPOSURE'
                        : 'YOUR NEXT MOVE'}
              </p>
              <h2>
                {displayedMove && (preview || pending)
                  ? `${squareName(displayedMove.from)} ${preview ? '×' : '→'} ${squareName(displayedMove.to)}`
                  : position.winner
                    ? 'King captured.'
                    : selected !== null
                      ? `${position.board[selected]!.color} ${position.board[selected]!.kind} on ${squareName(selected)}`
                      : 'Select a piece.'}
              </h2>
              {moves.some((move) =>
                captureOdds(position, move, session.config),
              ) && (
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
                            {squareName(move.to)} ·{' '}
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
                      chance to capture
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
                  <p className="muted small">
                    {preview.target !== displayedMove!.to
                      ? `En passant: influence counted at ${squareName(preview.target)}. `
                      : ''}
                    {outcome
                      ? `Rolled ${(outcome.roll! * 100).toFixed(2)} / 100; needed less than ${(outcome.probability * 100).toFixed(2)}.${outcome.success ? '' : ' Turn spent; pieces stay put.'}`
                      : 'On a miss, your turn ends. Pieces stay put.'}
                  </p>
                  <OddsHint config={session.config} odds={preview} />
                </>
              ) : shownExposure ? (
                <ExposureSummary
                  summary={shownExposure}
                  config={session.config}
                />
              ) : (
                <p className="muted">
                  {pending?.promotion
                    ? 'Choose a promotion piece on the board.'
                    : selected !== null
                      ? 'Choose a marked square. Capture odds appear on each target.'
                      : 'Select one of your pieces to explore its moves and capture odds.'}
                </p>
              )}
              {!pending && !preview && !shownExposure && (
                <div className="strength-note">
                  <span className="small-label">CURRENT EXPERIMENT</span>
                  <strong>Contributors + self bonus</strong>
                  <span className="muted small">
                    α {session.config.alpha} · attack ×
                    {session.config.attackMultiplier} · king value{' '}
                    {session.config.kingValue} · self bonus{' '}
                    {session.config.selfBonus}
                    {' · '}self-defense{' '}
                    {session.config.selfDefense ? 'on' : 'off'}
                    {' · '}x-ray support{' '}
                    {session.config.xraySupport ? 'on' : 'off'}
                  </span>
                </div>
              )}
            </section>
            <div className="record-actions">
              <button
                className="text-button"
                onClick={() => {
                  void copyRecord();
                }}
              >
                Copy record
              </button>
              <button className="text-button" onClick={() => openRecordText()}>
                Paste / type record
              </button>
              <button className="text-button" onClick={() => download(session)}>
                ↓ Export record
              </button>
              <button
                className="text-button"
                onClick={() => inputRef.current?.click()}
              >
                ↑ Import record
              </button>
              <input
                ref={inputRef}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  void importRecord(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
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
            <p className="settings-note muted small">
              Probability and position settings apply when you start a new game.
              Players apply immediately.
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
              <label className="self-defense-option">
                <span>Self-defense trial</span>
                <span className="check-label">
                  <input
                    aria-label="Target self-defense"
                    type="checkbox"
                    checked={config.selfDefense}
                    onChange={(e) =>
                      setConfig({ ...config, selfDefense: e.target.checked })
                    }
                  />{' '}
                  Target adds its strength
                </span>
              </label>
              <label className="self-defense-option">
                <span>Influence</span>
                <span className="check-label">
                  <input
                    aria-label="X-ray support"
                    type="checkbox"
                    checked={config.xraySupport}
                    onChange={(e) =>
                      setConfig({ ...config, xraySupport: e.target.checked })
                    }
                  />{' '}
                  Support through compatible friends
                </span>
              </label>
              <label>
                Starting position
                <select
                  aria-label="Starting position"
                  value={scenario}
                  onChange={(e) => setScenario(e.target.value)}
                >
                  {SCENARIOS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                  <option value="custom">Custom FEN</option>
                </select>
              </label>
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
              <label>
                Players
                <select
                  aria-label="Players"
                  value={opponent}
                  onChange={(e) => {
                    setOpponent(e.target.value as Opponent);
                    setPending(null);
                    setSelected(null);
                  }}
                >
                  <option value={Opponent.Local}>
                    Two players · same device
                  </option>
                  <option value={Opponent.Bot}>
                    You (white) vs simple bot
                  </option>
                </select>
              </label>

              {scenario === 'custom' && (
                <label className="fen-field">
                  Starting FEN
                  <input
                    value={customFen}
                    onChange={(e) => setCustomFen(e.target.value)}
                    placeholder="Board, turn, castling rights, en passant…"
                  />
                </label>
              )}
              <p className="scenario-description">
                {SCENARIOS.find((s) => s.id === scenario)?.description ??
                  'Standard FEN notation; check restrictions are ignored.'}
              </p>
            </div>
            <div className="playtest-question">
              <strong>
                {SCENARIOS.find((s) => s.id === scenario)?.question ??
                  'What trade are you testing?'}
              </strong>
              <p>
                {SCENARIOS.find((s) => s.id === scenario)?.watch ??
                  'Use the same position and seed when comparing settings.'}
              </p>
              <p className="muted small">
                This prompt describes the selected starting position. The
                workbench below inspects the current board.
              </p>
            </div>
            <MathWorkbench
              position={position}
              config={config}
              onConfig={setConfig}
            />
            <div className="lab-footnote">
              <span>
                Every contributor is weighted by value<sup>α</sup>. The capturer
                and, with self-defense on, the target receive the self bonus.
                Set b = 0 to remove that bonus; set α = 0 for equal base
                weights.
              </span>
              <button
                className="text-button"
                disabled={
                  !!position.winner ||
                  reviewing ||
                  botTurn ||
                  !!attack ||
                  !allMoves.length
                }
                onClick={botStep}
              >
                Let bot play this turn →
              </button>
            </div>
          </div>
          {import.meta.env.DEV && (
            <details className="storage-tools">
              <summary>Storage tools</summary>
              <p className="muted small">
                Reload after editing storage to load the changes.
              </p>
              <ProjectStorageInspector projectKey="chance-chess" />
            </details>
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
        <p className="muted small">
          Paste or type a Chance Chess JSON record or a starting FEN. To copy
          manually, select the text. Records include the starting position,
          seed, settings, and moves.
        </p>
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
              if (loadRecord(recordText, true))
                recordDialogRef.current?.close();
            }}
          >
            Load record
          </button>
          <button
            className="text-button"
            onClick={() => recordTextRef.current?.select()}
          >
            Select all
          </button>
        </div>
      </dialog>
      <footer>
        <BrandBadge unstyled className="brand-badge" label="tv programs" />
      </footer>
    </div>
  );
}
