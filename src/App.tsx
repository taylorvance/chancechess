import type { CSSProperties } from 'react';
import {
  FaGear,
  FaQuestion,
  FaCircleHalfStroke,
  FaMoon,
  FaSun,
  FaArrowsUpDown,
  FaBackwardStep,
  FaChevronLeft,
  FaChevronRight,
  FaForwardStep,
  FaMicroscope,
  FaRotateLeft,
  FaTriangleExclamation,
} from 'react-icons/fa6';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import {
  BrandBadge,
  SourceBadge,
  useHotkeys,
  useThemePreference,
} from '@taylorvance/tv-shared-web';
import type { ThemePreference } from '@taylorvance/tv-shared-web/theme';
import { chooseMove, stopBot } from './bot';
import {
  applyMove,
  canClaimDraw,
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
  Transition,
  TurnResult,
} from './game/engine';
import { formatPgn, parsePgn } from './game/pgn';
import { createSession, replay } from './game/session';
import type { Session } from './game/session';
import {
  generateSeed,
  loadSavedPlay,
  Opponent,
  playStorage,
  DEFAULT_PLAY_CONFIG,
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

function MoveList({
  history,
  initialMoveNumber,
  cursor,
  onSeek,
}: {
  history: TurnResult[];
  initialMoveNumber: number;
  cursor: number | null;
  onSeek: (cursor: number) => void;
}) {
  const historyRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = historyRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!list) return;
    if (active) {
      list.scrollTo({
        left: active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2,
        top: active.offsetTop - (list.clientHeight - active.offsetHeight) / 2,
      });
    } else if (cursor === 0) {
      list.scrollTo(0, 0);
    }
  }, [cursor, history.length]);

  if (!history.length) return null;
  return (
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
            onClick={() => onSeek(i + 1)}
          >
            <span className={result.success ? undefined : 'history-miss'}>
              {result.notation}{result.success ? '' : '~'}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function openHeaderDialog(dialog: HTMLDialogElement | null) {
  dialog?.showModal();
  dialog?.querySelector('h2')?.focus();
}

function dismissOnBackdrop(event: MouseEvent<HTMLDialogElement>) {
  const dialog = event.currentTarget;
  if (event.target !== dialog) return;
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  if (
    event.clientX < left ||
    event.clientX > right ||
    event.clientY < top ||
    event.clientY > bottom
  ) {
    dialog.close();
  }
}

export default function App() {
  const { themePreference, setThemePreference } = useThemePreference(playStorage, {
    applyToDocument: true,
  });
  const { label: themeLabel, icon: ThemeIcon } = themes[themePreference];
  const [restoredPlay] = useState(loadSavedPlay);
  const [session, setSession] = useState(restoredPlay.session);
  const [cursor, setCursor] = useState(restoredPlay.cursor);
  const [analysis, setAnalysis] = useState<{
    startCursor: number;
    sourceCursor: number | null;
    line: Transition[];
    cursor: number;
    missNext: boolean;
  } | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [pending, setPending] = useState<Move | null>(null);
  const [captureDetail, setCaptureDetail] = useState<number | null>(null);
  const [dismissedResult, setDismissedResult] = useState<Position | null>(null);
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
  const [seedOverride, setSeedOverride] = useState(
    restoredPlay.preferences.seedOverride,
  );
  const seedInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [botRequest, setBotRequest] = useState<{ position: Position } | null>(
    null,
  );
  const [botFailure, setBotFailure] = useState<Position | null>(null);
  const [recordText, setRecordText] = useState('');
  const [recordError, setRecordError] = useState('');
  const helpDialogRef = useRef<HTMLDialogElement>(null);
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
  const displayedReplay = useMemo(
    () =>
      cursor === session.moves.length ? fullReplay : replay(session, cursor),
    [session, cursor, fullReplay],
  );
  const analyzing = analysis !== null;
  const inVariation = analysis !== null && analysis.sourceCursor === null;
  const viewCursor = inVariation ? analysis.cursor : (analysis?.sourceCursor ?? cursor);
  const sourceCursor = inVariation ? Math.min(viewCursor, analysis.startCursor) : viewCursor;
  const variation = analysis?.line.map((turn) => turn.result) ?? [];
  const variationCursor = inVariation ? Math.max(0, viewCursor - analysis.startCursor) : 0;
  const historyLength = inVariation
    ? analysis.startCursor + variation.length
    : fullReplay.results.length;
  const sourceReplay = useMemo(
    () => sourceCursor === cursor ? displayedReplay : replay(session, sourceCursor),
    [sourceCursor, cursor, displayedReplay, session],
  );
  const position = analysis?.line[variationCursor - 1]?.position ?? sourceReplay.position;
  const initialMoveNumber = Math.max(
    1,
    Number(session.initialFen.trim().split(/\s+/)[5]) || 1,
  );
  const variationMoveNumber = initialMoveNumber + Math.floor(
    ((analysis?.startCursor ?? 0) +
      (fullReplay.results[0]?.color === Color.Black ? 1 : 0)) / 2,
  );
  const reviewing = !analyzing && cursor < session.moves.length;
  const hasNext = viewCursor < historyLength;
  const allMoves = useMemo(() => legalMoves(position), [position]);
  const botColor =
    opponent === Opponent.Local
      ? null
      : opponent === Opponent.BotWhite
        ? Color.White
        : Color.Black;
  const gameOver = !!(position.winner || position.draw);
  const botTurn = position.turn === botColor && !gameOver && !reviewing;
  const claimAvailable =
    !analyzing &&
    !reviewing &&
    !attack &&
    !pending &&
    !botTurn &&
    canClaimDraw(position);
  const botPaused = botFailure === position;
  const botRequested =
    !analyzing && (botTurn || botRequest?.position === position) && !botPaused;
  const botThinking =
    !attack && allMoves.length > 0 && botRequested;
  const canMove =
    !gameOver &&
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
  const last = variation[variationCursor - 1] ?? sourceReplay.results.at(-1);
  const outcome =
    !attack &&
    !inspectedMove &&
    selected === null &&
    dismissedResult !== position &&
    last?.captured != null
      ? last
      : null;
  const resultOdds = useMemo(() => {
    if (!outcome) return null;
    const before = variationCursor
      ? (analysis?.line[variationCursor - 2]?.position ?? sourceReplay.position)
      : replay(session, sourceCursor - 1).position;
    return captureOdds(before, outcome.move, session.config);
  }, [outcome, variationCursor, analysis?.line, sourceReplay.position, session, sourceCursor]);
  const preview = attack
    ? attack.odds
    : inspectedMove
      ? captureOdds(position, inspectedMove, session.config)
      : resultOdds;
  const displayedMove = attack?.result.move ?? inspectedMove ?? outcome?.move;
  const shownExposure = !preview && !pending ? exposure : null;
  const kingExposure = useMemo(() => {
    if (gameOver) return null;
    const kingSquare = position.board.findIndex(
      (piece) => piece?.kind === Kind.King && piece.color === position.turn,
    );
    return kingSquare < 0
      ? null
      : pieceExposure(position, kingSquare, session.config);
  }, [gameOver, position, session.config]);
  const boardExposure =
    attack || pending || gameOver ? null : (exposure ?? kingExposure);
  const mainThreat = boardExposure?.attackers[0];
  const warnedThreat = selected === boardExposure?.square ? mainThreat : undefined;
  const warnedAttackers = warnedThreat
    ? boardExposure?.attackers.filter(
        (attacker) => attacker.probability === warnedThreat.probability,
      )
    : undefined;
  const threatColor = mainThreat?.piece.color === Color.White ? 'White' : 'Black';
  const missedMove = last?.success === false ? last.move : null;

  function commit(move: Move) {
    if (analysis) {
      const odds = captureOdds(position, move, session.config);
      const turn = applyMove(
        position,
        move,
        session.config,
        odds ? !analysis.missNext : undefined,
      );
      setAnalysis({
        ...analysis,
        startCursor: sourceCursor,
        sourceCursor: null,
        line: [...analysis.line.slice(0, variationCursor), turn],
        cursor: viewCursor + 1,
        missNext: !odds && analysis.missNext,
      });
      clearBoardInteraction();
      setAnnouncement(moveLabel(turn.result));
      return;
    }
    if (botPaused) setError('');
    const next = {
      ...session,
      moves: [...session.moves.slice(0, cursor), move],
    };
    const result = replay(next).results.at(-1)!;
    const odds = captureOdds(position, move, session.config);
    if (odds) {
      setAttack({ base: session, cursor, next, result, odds });
      setSelected(null);
      setPending(null);
      setAnnouncement('Capture attempt…');
      return;
    }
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
          seedOverride,
        },
      },
      'play',
    );
  }, [session, cursor, promotion, opponent, flipped, seedOverride]);
  useEffect(() => {
    return stopBot;
  }, [opponent]);
  useEffect(() => {
    if (!botThinking || reviewing) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const move = await chooseMove(position, session.config, controller.signal);
        if (controller.signal.aborted) return;
        if (move) {
          const next = { ...session, moves: [...session.moves, move] };
          const result = replay(next).results.at(-1)!;
          const odds = captureOdds(position, move, session.config);
          if (odds) {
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
        seedOverride.trim() || generateSeed(),
        DEFAULT_PLAY_CONFIG,
      );
      setAnalysis(null);
      setDismissedResult(null);
      setSession(next);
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
  function clearBoardInteraction() {
    setDismissedResult(null);
    setBotRequest(null);
    setAttack(null);
    setCaptureDetail(null);
    setSelected(null);
    setPending(null);
  }
  function seekOriginal(value: number) {
    clearBoardInteraction();
    if (analysis) setAnalysis({ ...analysis, sourceCursor: value });
    else setCursor(value);
  }
  function seekVariation(value: number) {
    clearBoardInteraction();
    if (analysis) setAnalysis({ ...analysis, sourceCursor: null, cursor: value });
  }
  const seek = inVariation ? seekVariation : seekOriginal;
  function enterAnalysis() {
    clearBoardInteraction();
    setAnalysis({ startCursor: cursor, sourceCursor: cursor, line: [], cursor, missNext: false });
    setAnnouncement('');
  }
  function exitAnalysis() {
    clearBoardInteraction();
    setAnalysis(null);
    setAnnouncement('');
  }
  useHotkeys(
    [
      { keys: 'left', callback: () => seek(Math.max(0, viewCursor - 1)) },
      { keys: 'right', callback: () => seek(Math.min(historyLength, viewCursor + 1)) },
      { keys: 'up, home', callback: () => seek(0) },
      { keys: 'down, end', callback: () => seek(historyLength) },
    ],
    {
      enabled: (event) =>
        !pending &&
        !helpDialogRef.current?.open &&
        !settingsDialogRef.current?.open &&
        !recordDialogRef.current?.open &&
        (event.key === 'ArrowLeft' ||
          event.key === 'ArrowRight' ||
          event.key === 'ArrowUp' ||
          event.key === 'ArrowDown' ||
          (event.target instanceof Element &&
            !!event.target.closest('.replay-bar, .move-log'))),
      preventDefault: true,
    },
    [viewCursor, historyLength, pending, analysis],
  );
  function undo() {
    const count =
      botColor !== null && position.turn !== botColor && cursor >= 2
        ? 2
        : 1;
    const next = {
      ...session,
      drawClaimed: undefined,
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
      const isPgn = trimmed.startsWith('[');
      const isFen = !isPgn && !trimmed.startsWith('{');
      const next = isPgn
        ? parsePgn(trimmed, seedOverride.trim() || generateSeed())
        : isFen
          ? createSession(
              trimmed,
              seedOverride.trim() || generateSeed(),
              DEFAULT_PLAY_CONFIG,
            )
          : parsePlaySession(trimmed);
      if (isPgn && (!next.config.selfDefense || !next.config.xraySupport))
        throw new Error('Browser PGN requires self-defense and x-ray support.');
      setSession(next);
      setAnalysis(null);
      clearBoardInteraction();
      setCursor(0);
      setOpponent(Opponent.Local);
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
    setRecordText(formatPgn(session));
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
          <button
            className="text-button header-icon"
            aria-label="How to play"
            onClick={() => openHeaderDialog(helpDialogRef.current)}
          >
            <FaQuestion aria-hidden="true" focusable="false" />
          </button>
          <button
            className="text-button header-icon"
            aria-label="Settings"
            onClick={() => openHeaderDialog(settingsDialogRef.current)}
          >
            <FaGear aria-hidden="true" focusable="false" />
          </button>
        </div>
      </header>
      <main>
        <div className="play-layout">
          <section className="board-section" aria-label="Game board">
            <div className={`board-frame${reviewing || analysis ? ' reviewing' : ''}`}>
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
                  const threatPercent = selected === square && warnedThreat
                    ? Math.round(warnedThreat.probability * 100)
                    : null;
                  const missedHere = missedMove?.to === square;
                  const showMiss =
                    missedHere && capturePercent === null && threatPercent === null;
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
                        last?.move.from === square ? 'last-move-origin' : '',
                        missedHere ? 'capture-failure' : '',
                        warnedAttackers?.some((attacker) => attacker.square === square)
                          ? 'threat-source'
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      aria-label={label}
                      aria-description={description || undefined}
                      aria-pressed={selected === square}
                      onClick={() => selectSquare(square)}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          setCaptureDetail(null);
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
                      {showMiss && (
                        <span className="capture-badge" aria-hidden="true">
                          Miss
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
                          if (!analysis) setPromotion(kind);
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
            <div className="play-announcement" role="status" aria-live="polite">
              {announcement}
            </div>
            <section className="replay-bar" aria-label="Replay controls">
              <div className="replay-status">
                <p className="board-status" role="status">
                  {position.winner
                    ? `${position.winner === Color.White ? 'White' : 'Black'} wins by king capture`
                    : position.draw
                      ? `Draw by ${position.draw}`
                      : !allMoves.length
                        ? 'No legal moves'
                        : `${position.turn === Color.White ? 'White' : 'Black'} ${botThinking ? 'thinking…' : 'to move'}`}
                  {!reviewing && botThinking && (
                    <span className="bot-spinner" aria-hidden="true" />
                  )}
                  {!reviewing && allMoves.length > 0 && !!kingExposure?.attackers.length && (
                    <FaTriangleExclamation role="img" aria-label="King threatened" />
                  )}
                </p>
                <output aria-label="Replay position">{viewCursor} / {historyLength}</output>
              </div>
              <div
                className="move-navigation"
                role="group"
                aria-label="Move navigation"
              >
                <button
                  aria-label="First turn"
                  disabled={!viewCursor}
                  onClick={() => seek(0)}
                >
                  <FaBackwardStep aria-hidden="true" />
                </button>
                <button
                  aria-label="Previous turn"
                  disabled={!viewCursor}
                  onClick={() => seek(viewCursor - 1)}
                >
                  <FaChevronLeft aria-hidden="true" />
                </button>
                <button
                  aria-label="Next turn"
                  disabled={!hasNext}
                  onClick={() => seek(viewCursor + 1)}
                >
                  <FaChevronRight aria-hidden="true" />
                </button>
                <button
                  aria-label="Latest turn"
                  className={reviewing ? 'return-to-live' : undefined}
                  disabled={!hasNext}
                  onClick={() => seek(historyLength)}
                >
                  <FaForwardStep aria-hidden="true" />
                </button>
                <button
                  aria-label="Flip board"
                  onClick={() => setFlipped(!flipped)}
                >
                  <FaArrowsUpDown aria-hidden="true" />
                </button>
                <button
                  aria-label="Analysis mode"
                  aria-pressed={analyzing}
                  title={analyzing ? 'Exit analysis' : 'Analyze this position'}
                  onClick={analyzing ? exitAnalysis : enterAnalysis}
                >
                  <FaMicroscope aria-hidden="true" />
                </button>
              </div>
              {analysis && (
                <div className="analysis-controls">
                  <strong>Analysis</strong>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={analysis.missNext}
                    onClick={() =>
                      setAnalysis({ ...analysis, missNext: !analysis.missNext })
                    }
                  >
                    Miss next capture
                    <span className="switch-track" aria-hidden="true" />
                  </button>
                </div>
              )}
              {reviewing && (
                <button
                  className="text-button resume-button"
                  onClick={() => {
                    setSession({
                      ...session,
                      drawClaimed: undefined,
                      moves: session.moves.slice(0, cursor),
                    });
                    setAnnouncement('Resumed.');
                  }}
                >
                  Continue from here
                </button>
              )}
              {claimAvailable && (
                <button
                  className="text-button resume-button"
                  onClick={() => {
                    clearBoardInteraction();
                    setSession({ ...session, drawClaimed: true });
                  }}
                >
                  Claim draw
                </button>
              )}
              {!analysis && !reviewing && (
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
                      gameOver ||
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
                    {botPaused ? 'Retry bot' : 'Play for me'}
                  </button>
                </div>
              )}
            </section>
          </section>
          <aside className="side-panel">
            <section className="activity-panel">
              <div className="section-heading move-record-heading">
                <h3>Moves</h3>
                <button
                  className="text-button undo-button"
                  aria-label="Undo"
                  title="Undo"
                  disabled={cursor === 0 || reviewing || analyzing}
                  onClick={undo}
                >
                  <FaRotateLeft aria-hidden="true" />
                </button>
              </div>
              <div className="move-log-heading" aria-hidden="true">
                <span />
                <span>White</span>
                <span>Black</span>
              </div>
              <MoveList
                history={fullReplay.results}
                initialMoveNumber={initialMoveNumber}
                cursor={sourceCursor}
                onSeek={seekOriginal}
              />
              {(fullReplay.position.winner || fullReplay.position.draw) && (
                <p className="game-result">
                  <strong>{fullReplay.position.draw ? '½–½' : fullReplay.position.winner === Color.White ? '1–0' : '0–1'}</strong>
                </p>
              )}
            </section>
            {analysis && (
              <section className="activity-panel" aria-label="Analysis variation">
                <div className="section-heading">
                  <h3>Analysis line</h3>
                </div>
                <MoveList
                  history={variation}
                  initialMoveNumber={variationMoveNumber}
                  cursor={inVariation ? variationCursor : null}
                  onSeek={(turn) => seekVariation(analysis.startCursor + turn)}
                />
              </section>
            )}
            {(pending || preview || shownExposure) && (
              <section className="decision-panel">
                {(pending || preview) && (
                  <div className="decision-heading">
                    <p className="eyebrow">
                      {pending
                        ? 'CHOOSE PROMOTION'
                        : outcome
                          ? 'CAPTURE RESULT'
                          : 'CAPTURE PREVIEW'}
                    </p>
                    {outcome && (
                      <button
                        type="button"
                        className="text-button"
                        aria-label="Dismiss capture result"
                        onClick={() => setDismissedResult(position)}
                      >
                        Dismiss
                      </button>
                    )}
                  </div>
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
                    {(outcome?.roll != null || preview.target !== displayedMove!.to) && (
                      <p className="muted small">
                        {preview.target !== displayedMove!.to
                          ? `En passant at ${squareName(displayedMove!.to)}; captures ${squareName(preview.target)}. `
                          : ''}
                        {outcome?.roll != null
                          ? `Roll ${(outcome.roll * 100).toFixed(2)}; need < ${(outcome.probability * 100).toFixed(2)}.`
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
          ref={helpDialogRef}
          className="header-dialog"
          aria-labelledby="help-title"
          onClick={dismissOnBackdrop}
        >
          <div className="section-heading">
            <h2 id="help-title" tabIndex={-1}>How to play</h2>
            <button
              className="text-button"
              aria-label="Close help"
              onClick={() => helpDialogRef.current?.close()}
            >
              ✕
            </button>
          </div>
          <div className="header-dialog-body rules-content">
            <p>Capture the king to win. Check is ignored.</p>
            <p>
              Each capture shows its chance of success. A miss spends your
              turn and leaves both pieces in place.
            </p>
            <p>
              Capture odds depend on combined attack and defense. Batteries
              such as doubled rooks add support.
            </p>
            <p>Missed captures don’t count toward a draw by repetition.</p>
            <MathWorkbench config={session.config} />
          </div>
        </dialog>
        <dialog
          ref={settingsDialogRef}
          className="header-dialog"
          aria-labelledby="settings-title"
          onClick={dismissOnBackdrop}
        >
          <div className="section-heading">
            <h2 id="settings-title" tabIndex={-1}>Settings</h2>
            <button
              className="text-button"
              aria-label="Close settings"
              onClick={() => settingsDialogRef.current?.close()}
            >
              ✕
            </button>
          </div>
          <div className="header-dialog-body settings-fields">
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
            <div className="seed-setting">
              <div className="seed-label">
                <label htmlFor="seed-override">Seed for next game</label>
                <span className="current-seed" id="current-seed">
                  Current seed: <code>{session.seed}</code>
                </span>
              </div>
              <div className="seed-input">
                <input
                  id="seed-override"
                  aria-describedby="current-seed"
                  ref={seedInputRef}
                  value={seedOverride}
                  onChange={(e) => setSeedOverride(e.target.value)}
                  placeholder="Automatic"
                  spellCheck={false}
                  maxLength={120}
                />
                {seedOverride && (
                  <button
                    type="button"
                    className="text-button clear-seed"
                    aria-label="Clear seed override"
                    onClick={() => {
                      setSeedOverride('');
                      seedInputRef.current?.focus();
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            </div>
            {import.meta.env.DEV && (
              <button
                className="primary-button"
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
          </div>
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
          CHANCE CHESS PGN, JSON RECORD, OR STARTING FEN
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
        <span className="engine-credit">
          Bot powered by{' '}
          <a href={`${import.meta.env.BASE_URL}engine/SOURCE.md`}>
            Fairy-Stockfish
          </a>
        </span>
        <div className="footer-links">
          <SourceBadge
            unstyled
            className="source-badge"
            href="https://github.com/taylorvance/chancechess"
          />
          <BrandBadge unstyled className="brand-badge" />
        </div>
      </footer>
    </div>
  );
}
