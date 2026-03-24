// =============================================================================
// src/App.jsx  —  Game Controller & Layout
//
// Responsibilities:
//   • Own all game state: board, turn, status, winner, telemetry.
//   • Orchestrate the AI move using a two-tick approach so "Thinking…" renders
//     before the synchronous minimax call blocks the thread.
//   • Render the three-column layout: Controls | Board | Telemetry.
//   • Pass only the minimal props each child component needs.
//
// ─────────────────────────────────────────────────────────────────────────────
// HOW THE UI STAYS RESPONSIVE DURING AI CALCULATION
// ─────────────────────────────────────────────────────────────────────────────
// JavaScript is single-threaded, so a 200–800 ms synchronous minimax call
// would freeze the browser's rendering pipeline entirely — the "Thinking…"
// label set in the previous render would never actually paint.
//
// The two-tick pattern used here solves this:
//
//   Tick 1 (synchronous):
//     setIsThinking(true)        ← queues a React state update
//     return                     ← give control back to the event loop
//
//   React flushes → "Thinking…" appears on screen.
//
//   Tick 2 (inside setTimeout 0):
//     const result = getBestMove(...)  ← heavy but now AFTER the paint
//     applyAiMove(result)
//     setIsThinking(false)
//
// setTimeout(fn, 0) pushes the callback behind the next paint task, so React
// gets one full render cycle to display the thinking state before we block.
//
// For even deeper search levels (depth ≥ 8) or to keep 60 fps throughout,
// move getBestMove into a Web Worker:
//
//   const worker = new Worker(new URL('./aiWorker.js', import.meta.url));
//   worker.postMessage({ board, depth });
//   worker.onmessage = (e) => { applyAiMove(e.data); setIsThinking(false); };
//
// =============================================================================

import { useState, useEffect, useRef, useCallback } from "react";
import ConnectFour from "./components/ConnectFour.jsx";
import {
  ROWS, COLS, EMPTY, PLAYER, AI,
  createBoard, dropPiece, isValidMove, isBoardFull,
  checkWinner, getBestMove,
} from "./engine.js";

// ─────────────────────────────────────────────────────────────────────────────
// DIFFICULTY PRESETS
// ─────────────────────────────────────────────────────────────────────────────

const DIFFICULTIES = [
  { label: "Easy",   depth: 2 },
  { label: "Medium", depth: 5 },
  { label: "Hard",   depth: 7 },
];

// ─────────────────────────────────────────────────────────────────────────────
// ANIMATED NUMBER  — counts from previous value to next value over `duration` ms
// ─────────────────────────────────────────────────────────────────────────────

function AnimatedNumber({ value, duration = 600 }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start     = prevRef.current;
    const end       = value;
    const startTime = performance.now();

    const step = (now) => {
      const progress = Math.min((now - startTime) / duration, 1);
      setDisplay(Math.round(start + (end - start) * progress));
      if (progress < 1) requestAnimationFrame(step);
    };

    requestAnimationFrame(step);
    prevRef.current = value;
  }, [value, duration]);

  return <span>{display.toLocaleString()}</span>;
}

// ─────────────────────────────────────────────────────────────────────────────
// GLASS PANEL  — reusable card wrapper used in both sidebars
// ─────────────────────────────────────────────────────────────────────────────

function GlassPanel({ title, children }) {
  return (
    <div
      style={{
        background:     "rgba(255,255,255,0.04)",
        backdropFilter: "blur(12px)",
        borderRadius:   "12px",
        border:         "1px solid rgba(255,255,255,0.07)",
        padding:        "14px",
        boxShadow:      "0 8px 32px rgba(0,0,0,0.3)",
      }}
    >
      {/* Panel header */}
      <div
        style={{
          fontSize:      "9px",
          fontFamily:    "'Orbitron', monospace",
          fontWeight:    700,
          color:         "#334155",
          letterSpacing: "0.2em",
          marginBottom:  "10px",
          borderBottom:  "1px solid rgba(255,255,255,0.05)",
          paddingBottom: "6px",
        }}
      >
        {title}
      </div>

      {children}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// TELEMETRY ROW  — labelled metric displayed in the Live Brain panel
// ─────────────────────────────────────────────────────────────────────────────

function TelemetryRow({ icon, label, value, accent }) {
  return (
    <div>
      <div
        style={{
          display:     "flex",
          alignItems:  "center",
          gap:         "6px",
          marginBottom:"3px",
        }}
      >
        <span style={{ fontSize: "12px" }}>{icon}</span>
        <span
          style={{
            fontSize:      "9px",
            color:         "#475569",
            letterSpacing: "0.12em",
            fontWeight:    600,
            fontFamily:    "'Orbitron', monospace",
          }}
        >
          {label}
        </span>
      </div>
      <div
        style={{
          fontSize:   "22px",
          fontFamily: "'Orbitron', monospace",
          fontWeight: 700,
          color:      accent,
          lineHeight: 1,
          textShadow: `0 0 20px ${accent}60`,
          transition: "color 0.3s, text-shadow 0.3s",
        }}
      >
        {value}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// APP  — root controller component
// ─────────────────────────────────────────────────────────────────────────────

export default function App() {
  // ── Game state ─────────────────────────────────────────────────────────────

  const [board,       setBoard]       = useState(createBoard);
  const [currentTurn, setCurrentTurn] = useState(PLAYER);  // PLAYER | AI
  const [gameStatus,  setGameStatus]  = useState("playing"); // playing | won | draw
  const [winner,      setWinner]      = useState(null);
  const [winCells,    setWinCells]    = useState([]);

  // ── Animation state ────────────────────────────────────────────────────────
  /** { row, col } of the piece currently mid-drop animation, or null. */
  const [droppingCell, setDroppingCell] = useState(null);

  // ── UI / settings state ────────────────────────────────────────────────────
  const [depth,        setDepth]        = useState(5);
  const [playerStarts, setPlayerStarts] = useState(true);
  const [moveHistory,  setMoveHistory]  = useState([]);
  const [isThinking,   setIsThinking]   = useState(false);

  // ── Telemetry state ────────────────────────────────────────────────────────
  const [telemetry, setTelemetry] = useState({
    nodes:  0,
    score:  0,
    time:   0,
    prunes: 0,
  });

  // Guards against scheduling a second AI call before the first finishes.
  const aiScheduled = useRef(false);

  // ─────────────────────────────────────────────────────────────────────────
  // DERIVED VALUES
  // ─────────────────────────────────────────────────────────────────────────

  const statusText =
    gameStatus === "won"
      ? winner === PLAYER ? "🏆 You Win!"  : "🤖 AI Wins!"
      : gameStatus === "draw"
      ? "🤝 It's a Draw!"
      : isThinking
      ? "🧠 AI is thinking…"
      : "Your turn — drop a piece!";

  const statusColor =
    gameStatus === "won"
      ? winner === PLAYER ? "#f87171" : "#facc15"
      : gameStatus === "draw"
      ? "#94a3b8"
      : isThinking ? "#facc15" : "#f87171";

  // ─────────────────────────────────────────────────────────────────────────
  // HELPERS
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Applies a completed move (human or AI), updates game state, and checks
   * for terminal conditions.
   *
   * @param {Array}  newBoard - Board after the piece was placed.
   * @param {number} row      - Row the piece landed in (for animation).
   * @param {number} col      - Column played.
   * @param {string} mover    - PLAYER or AI constant.
   * @returns {"playing"|"won"|"draw"} New game status.
   */
  const applyMove = useCallback((newBoard, row, col, mover) => {
    // Trigger drop animation for the landing cell.
    setDroppingCell({ row, col });
    setTimeout(() => setDroppingCell(null), 420);

    setBoard(newBoard);
    setMoveHistory((h) => [...h, { player: mover, col }]);

    const result = checkWinner(newBoard);
    if (result) {
      setWinner(result.winner);
      setWinCells(result.cells);
      setGameStatus("won");
      return "won";
    }
    if (isBoardFull(newBoard)) {
      setGameStatus("draw");
      return "draw";
    }
    return "playing";
  }, []);

  // ─────────────────────────────────────────────────────────────────────────
  // HUMAN MOVE HANDLER  (called by ConnectFour when the player clicks a column)
  // ─────────────────────────────────────────────────────────────────────────

  const handleColumnClick = useCallback(
    (col) => {
      // Ignore clicks when it isn't the player's turn or the game is over.
      if (currentTurn !== PLAYER || gameStatus !== "playing" || isThinking) return;
      if (!isValidMove(board, col)) return;

      const drop = dropPiece(board, col, PLAYER);
      if (!drop) return;

      const newStatus = applyMove(drop.board, drop.row, col, PLAYER);
      if (newStatus === "playing") setCurrentTurn(AI);
    },
    [board, currentTurn, gameStatus, isThinking, applyMove]
  );

  // ─────────────────────────────────────────────────────────────────────────
  // AI TURN EFFECT
  // ─────────────────────────────────────────────────────────────────────────
  //
  // Fires whenever `currentTurn` flips to AI while the game is still live.
  //
  // Two-tick pattern for UI responsiveness:
  //   1. Synchronously set isThinking = true  →  React re-renders "Thinking…"
  //   2. setTimeout(0) defers getBestMove until AFTER that render flush
  //
  // This ensures the "Thinking…" status label actually appears on screen
  // before the synchronous minimax call consumes the thread.
  // ─────────────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (currentTurn !== AI || gameStatus !== "playing") return;
    if (aiScheduled.current) return;

    aiScheduled.current = true;

    // ── Tick 1: show thinking state ──────────────────────────────────────
    setIsThinking(true);

    // ── Tick 2: run minimax after the browser has painted ────────────────
    const timerId = setTimeout(() => {
      // Capture a stable snapshot of `board` at scheduling time.
      // (The closure over `board` is safe because this effect re-runs only
      //  when board/currentTurn changes, so `board` here is always current.)

      const result = getBestMove(board, depth);

      // Update telemetry sidebar.
      setTelemetry({
        nodes:  result.nodes,
        score:  result.score,
        time:   result.time,
        prunes: result.prunes,
      });

      const drop = dropPiece(board, result.col, AI);
      if (drop) {
        const newStatus = applyMove(drop.board, drop.row, result.col, AI);
        if (newStatus === "playing") setCurrentTurn(PLAYER);
      }

      setIsThinking(false);
      aiScheduled.current = false;
    }, 0); // delay = 0 pushes execution behind the next paint task

    return () => {
      clearTimeout(timerId);
      aiScheduled.current = false;
    };

    // `board` is intentionally included: we need the snapshot when the AI
    // turn starts, not a stale closure from a previous render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTurn, gameStatus]);

  // ─────────────────────────────────────────────────────────────────────────
  // RESET
  // ─────────────────────────────────────────────────────────────────────────

  const handleReset = useCallback(() => {
    aiScheduled.current = false;
    setBoard(createBoard());
    setCurrentTurn(playerStarts ? PLAYER : AI);
    setGameStatus("playing");
    setWinner(null);
    setWinCells([]);
    setDroppingCell(null);
    setMoveHistory([]);
    setIsThinking(false);
    setTelemetry({ nodes: 0, score: 0, time: 0, prunes: 0 });
  }, [playerStarts]);

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div
      style={{
        minHeight:       "100vh",
        background:      "linear-gradient(135deg, #0a0f1e 0%, #0d1b3e 40%, #091428 100%)",
        fontFamily:      "'Rajdhani', 'Orbitron', monospace",
        display:         "flex",
        flexDirection:   "column",
        alignItems:      "center",
        justifyContent:  "center",
        padding:         "20px",
        position:        "relative",
        overflow:        "hidden",
      }}
    >
      {/* ── Background decorations (non-interactive) ─────────────────────── */}
      <BackgroundDecor />

      {/* ── Global styles ─────────────────────────────────────────────────── */}
      <style>{GLOBAL_CSS}</style>

      {/* ── Title ─────────────────────────────────────────────────────────── */}
      <header style={{ textAlign: "center", marginBottom: "24px", position: "relative", zIndex: 1 }}>
        <h1
          style={{
            fontFamily:    "'Orbitron', monospace",
            fontSize:      "clamp(22px, 4vw, 36px)",
            fontWeight:    900,
            color:         "#e2e8f0",
            letterSpacing: "0.12em",
            margin:        0,
            textShadow:    "0 0 30px rgba(99,102,241,0.6), 0 2px 4px rgba(0,0,0,0.5)",
          }}
        >
          CONNECT <span style={{ color: "#6366f1" }}>FOUR</span>
        </h1>
        <p
          style={{
            color:         "#64748b",
            fontSize:      "12px",
            letterSpacing: "0.3em",
            margin:        "4px 0 0",
            fontFamily:    "'Rajdhani', monospace",
            fontWeight:    500,
          }}
        >
          AI — MINIMAX + ALPHA-BETA PRUNING
        </p>
      </header>

      {/* ── Three-column layout ───────────────────────────────────────────── */}
      <main
        style={{
          display:        "flex",
          gap:            "20px",
          alignItems:     "flex-start",
          flexWrap:       "wrap",
          justifyContent: "center",
          position:       "relative",
          zIndex:         1,
          width:          "100%",
          maxWidth:       "960px",
        }}
      >
        {/* ── LEFT: Game controls ──────────────────────────────────────────── */}
        <aside
          style={{
            display:       "flex",
            flexDirection: "column",
            gap:           "12px",
            minWidth:      "160px",
            flex:          "0 0 auto",
          }}
        >
          {/* Difficulty selector */}
          <GlassPanel title="DIFFICULTY">
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.label}
                  className="ctrl-btn"
                  onClick={() => setDepth(d.depth)}
                  style={{
                    padding:    "8px 12px",
                    borderRadius:"8px",
                    border:     "none",
                    cursor:     "pointer",
                    fontFamily: "'Rajdhani', monospace",
                    fontWeight: 700,
                    fontSize:   "13px",
                    letterSpacing:"0.08em",
                    background: depth === d.depth
                      ? "linear-gradient(135deg, #4f46e5, #6366f1)"
                      : "rgba(255,255,255,0.05)",
                    color: depth === d.depth ? "#fff" : "#64748b",
                    boxShadow: depth === d.depth
                      ? "0 0 16px rgba(99,102,241,0.5)"
                      : "none",
                    transition: "all 0.2s",
                  }}
                >
                  {d.label}{" "}
                  <span style={{ opacity: 0.7, fontSize: "11px" }}>
                    d={d.depth}
                  </span>
                </button>
              ))}
            </div>
          </GlassPanel>

          {/* Who starts */}
          <GlassPanel title="FIRST MOVE">
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {[
                { label: "🔴 You", val: true  },
                { label: "🤖 AI",  val: false },
              ].map((o) => (
                <button
                  key={o.label}
                  className="ctrl-btn"
                  onClick={() => setPlayerStarts(o.val)}
                  style={{
                    padding:    "8px 12px",
                    borderRadius:"8px",
                    border:     "none",
                    cursor:     "pointer",
                    fontFamily: "'Rajdhani', monospace",
                    fontWeight: 700,
                    fontSize:   "13px",
                    background: playerStarts === o.val
                      ? "linear-gradient(135deg, #be185d, #ec4899)"
                      : "rgba(255,255,255,0.05)",
                    color: playerStarts === o.val ? "#fff" : "#64748b",
                    boxShadow: playerStarts === o.val
                      ? "0 0 16px rgba(236,72,153,0.4)"
                      : "none",
                    transition: "all 0.2s",
                  }}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </GlassPanel>

          {/* Reset */}
          <button
            className="ctrl-btn"
            onClick={handleReset}
            style={{
              padding:       "12px",
              borderRadius:  "10px",
              border:        "1px solid rgba(99,102,241,0.3)",
              background:    "rgba(99,102,241,0.12)",
              color:         "#a5b4fc",
              fontFamily:    "'Orbitron', monospace",
              fontWeight:    700,
              fontSize:      "11px",
              letterSpacing: "0.1em",
              cursor:        "pointer",
              boxShadow:     "0 4px 16px rgba(0,0,0,0.3)",
            }}
          >
            ⟳ RESET GAME
          </button>

          {/* Move history */}
          <GlassPanel title="MOVES">
            <div
              style={{
                maxHeight:     "120px",
                overflowY:     "auto",
                display:       "flex",
                flexDirection: "column",
                gap:           "3px",
              }}
            >
              {moveHistory.length === 0 ? (
                <span style={{ color: "#334155", fontSize: "11px" }}>
                  No moves yet
                </span>
              ) : (
                [...moveHistory]
                  .reverse()
                  .slice(0, 10)
                  .map((m, i) => (
                    <div
                      key={i}
                      style={{
                        display:    "flex",
                        alignItems: "center",
                        gap:        "6px",
                        fontSize:   "11px",
                        color:      "#94a3b8",
                      }}
                    >
                      <span
                        style={{
                          width:        "8px",
                          height:       "8px",
                          borderRadius: "50%",
                          background:   m.player === PLAYER ? "#f87171" : "#facc15",
                          flexShrink:   0,
                          boxShadow:    `0 0 6px ${m.player === PLAYER ? "#f87171" : "#facc15"}`,
                        }}
                      />
                      Col {m.col + 1}
                    </div>
                  ))
              )}
            </div>
          </GlassPanel>
        </aside>

        {/* ── CENTER: Board + status bar ────────────────────────────────────── */}
        <section
          style={{
            display:       "flex",
            flexDirection: "column",
            alignItems:    "center",
            gap:           "12px",
          }}
        >
          {/* Status bar */}
          <div
            style={{
              padding:        "10px 24px",
              borderRadius:   "12px",
              background:     "rgba(255,255,255,0.05)",
              backdropFilter: "blur(12px)",
              border:         "1px solid rgba(255,255,255,0.08)",
              fontFamily:     "'Rajdhani', monospace",
              fontWeight:     700,
              fontSize:       "clamp(13px, 2vw, 16px)",
              letterSpacing:  "0.05em",
              color:          statusColor,
              textShadow:     `0 0 20px ${statusColor}80`,
              minWidth:       "240px",
              textAlign:      "center",
              transition:     "color 0.3s, text-shadow 0.3s",
            }}
          >
            <span className={isThinking ? "thinking-pulse" : ""}>
              {statusText}
            </span>
          </div>

          {/* Board component — only receives what it needs to render */}
          <ConnectFour
            board={board}
            currentTurn={currentTurn}
            gameStatus={gameStatus}
            winCells={winCells}
            droppingCell={droppingCell}
            onColumnClick={handleColumnClick}
          />
        </section>

        {/* ── RIGHT: Telemetry sidebar ──────────────────────────────────────── */}
        <aside
          style={{
            display:       "flex",
            flexDirection: "column",
            gap:           "12px",
            minWidth:      "200px",
            flex:          "0 0 auto",
          }}
        >
          {/* Live Brain panel */}
          <GlassPanel title="⚡ LIVE BRAIN">
            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>

              <TelemetryRow
                icon="🔵"
                label="NODES EVALUATED"
                value={<AnimatedNumber value={telemetry.nodes} />}
                accent="#6366f1"
              />

              <TelemetryRow
                icon="📊"
                label="BEST MOVE SCORE"
                value={telemetry.score.toLocaleString()}
                accent={
                  telemetry.score > 0 ? "#22c55e"
                  : telemetry.score < 0 ? "#f87171"
                  : "#94a3b8"
                }
              />

              <TelemetryRow
                icon="⏱"
                label="EXEC TIME"
                value={`${telemetry.time}ms`}
                accent="#f59e0b"
              />

              {/* Alpha-Beta pruning indicator */}
              <div>
                <div
                  style={{
                    display:        "flex",
                    justifyContent: "space-between",
                    alignItems:     "center",
                    marginBottom:   "6px",
                  }}
                >
                  <span
                    style={{
                      fontSize:      "10px",
                      color:         "#64748b",
                      letterSpacing: "0.1em",
                      fontWeight:    600,
                    }}
                  >
                    ALPHA-BETA PRUNING
                  </span>
                  <span
                    style={{
                      fontSize:      "9px",
                      padding:       "2px 6px",
                      borderRadius:  "4px",
                      background:    "rgba(34,197,94,0.15)",
                      color:         "#22c55e",
                      letterSpacing: "0.05em",
                      fontWeight:    700,
                    }}
                  >
                    ACTIVE
                  </span>
                </div>

                {/* Pruning efficiency bar */}
                <div
                  style={{
                    height:     "6px",
                    background: "rgba(255,255,255,0.06)",
                    borderRadius:"3px",
                    overflow:   "hidden",
                  }}
                >
                  <div
                    className="bar-fill"
                    style={{
                      height:     "100%",
                      borderRadius:"3px",
                      background: "linear-gradient(90deg, #22c55e, #16a34a)",
                      width: telemetry.nodes > 0
                        ? `${Math.min(100, (telemetry.prunes / Math.max(telemetry.nodes, 1)) * 400)}%`
                        : "0%",
                      boxShadow: "0 0 8px rgba(34,197,94,0.5)",
                    }}
                  />
                </div>

                <div style={{ marginTop: "4px", fontSize: "10px", color: "#475569" }}>
                  {telemetry.prunes.toLocaleString()} branches pruned
                </div>
              </div>

              {/* Search-depth visualiser */}
              <div>
                <div
                  style={{
                    fontSize:      "10px",
                    color:         "#64748b",
                    letterSpacing: "0.1em",
                    fontWeight:    600,
                    marginBottom:  "6px",
                  }}
                >
                  SEARCH DEPTH — {depth}
                </div>
                <div style={{ display: "flex", gap: "4px" }}>
                  {Array.from({ length: 8 }, (_, i) => (
                    <div
                      key={i}
                      style={{
                        flex:         1,
                        height:       "20px",
                        borderRadius: "3px",
                        background: i < depth
                          ? `rgba(99,102,241,${0.4 + (i / 8) * 0.6})`
                          : "rgba(255,255,255,0.04)",
                        boxShadow: i < depth
                          ? "0 0 4px rgba(99,102,241,0.4)"
                          : "none",
                        transition: "background 0.3s",
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </GlassPanel>

          {/* Algorithm reference panel */}
          <GlassPanel title="ALGORITHM">
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {[
                { k: "Strategy",  v: "Minimax"     },
                { k: "Pruning",   v: "α-β"          },
                { k: "Heuristic", v: "Window Eval"  },
                { k: "4-in-row",  v: "±1000 pts"    },
                { k: "3-in-row",  v: "±50 pts"      },
                { k: "2-in-row",  v: "±10 pts"      },
                { k: "Center",    v: "+6 pts"        },
              ].map(({ k, v }) => (
                <div
                  key={k}
                  style={{
                    display:     "flex",
                    justifyContent:"space-between",
                    alignItems:  "center",
                  }}
                >
                  <span style={{ fontSize: "10px", color: "#475569", letterSpacing: "0.05em" }}>
                    {k}
                  </span>
                  <span
                    style={{
                      fontSize:   "10px",
                      color:      "#94a3b8",
                      fontWeight: 700,
                      fontFamily: "'Orbitron', monospace",
                    }}
                  >
                    {v}
                  </span>
                </div>
              ))}
            </div>
          </GlassPanel>
        </aside>
      </main>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// BACKGROUND DECORATION  (pure cosmetic, extracted to keep App render clean)
// ─────────────────────────────────────────────────────────────────────────────

function BackgroundDecor() {
  return (
    <>
      <div
        style={{
          position:         "fixed",
          inset:            0,
          pointerEvents:    "none",
          zIndex:           0,
          backgroundImage:  [
            "radial-gradient(circle at 20% 50%, rgba(59,130,246,0.08) 0%, transparent 60%)",
            "radial-gradient(circle at 80% 20%, rgba(99,102,241,0.06) 0%, transparent 50%)",
          ].join(", "),
        }}
      />
      <div
        style={{
          position:         "fixed",
          inset:            0,
          pointerEvents:    "none",
          zIndex:           0,
          opacity:          0.04,
          backgroundImage:  [
            "linear-gradient(rgba(148,163,184,1) 1px, transparent 1px)",
            "linear-gradient(90deg, rgba(148,163,184,1) 1px, transparent 1px)",
          ].join(", "),
          backgroundSize:   "40px 40px",
        }}
      />
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// GLOBAL CSS  (injected once via <style> — only for things inline styles can't do)
// ─────────────────────────────────────────────────────────────────────────────

const GLOBAL_CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Rajdhani:wght@400;500;600;700&family=Orbitron:wght@400;700;900&display=swap');
  * { box-sizing: border-box; }

  .ctrl-btn:hover  { filter: brightness(1.2); transform: translateY(-1px); }
  .ctrl-btn:active { transform: translateY(0); }
  .ctrl-btn        { transition: all 0.18s ease; }

  .bar-fill        { transition: width 1s cubic-bezier(0.34, 1.2, 0.64, 1); }

  .thinking-pulse  { animation: thinkingPulse 1.2s ease-in-out infinite; }
  @keyframes thinkingPulse {
    0%, 100% { opacity: 0.5; }
    50%       { opacity: 1;   }
  }

  ::-webkit-scrollbar       { width: 4px; }
  ::-webkit-scrollbar-thumb { background: rgba(99,102,241,0.4); border-radius: 4px; }
`;
