// =============================================================================
// src/components/ConnectFour.jsx  —  Game Board UI
//
// Responsibilities:
//   • Render the 7×6 grid of cells.
//   • Show column-hover preview indicators.
//   • Trigger the drop animation when a piece lands.
//   • Highlight the four winning cells.
//   • Emit column-click events up to the parent (App.jsx) via `onColumnClick`.
//
// Props:
//   board         {Array}    ROWS×COLS 2-D array from engine.js
//   currentTurn   {string}   PLAYER | AI constant
//   gameStatus    {string}   "playing" | "won" | "draw"
//   winCells      {Array}    [[r,c], …] of the four winning cells (or [])
//   droppingCell  {Object|null}  { row, col } of the piece currently animating
//   onColumnClick {Function} (col: number) => void
//
// Note: This component is deliberately stateless (except hoverCol which is
// purely cosmetic).  All game state lives in App.jsx.
// =============================================================================

import { useState, useCallback } from "react";
import { ROWS, COLS, EMPTY, PLAYER, AI } from "../engine.js";

// ─────────────────────────────────────────────────────────────────────────────
// INLINE STYLES  (Tailwind classes are used where possible; raw style objects
// are used for dynamic values that Tailwind cannot express at build time)
// ─────────────────────────────────────────────────────────────────────────────

const CELL_SIZE = "clamp(40px, 7vw, 58px)";

/** CSS injected once for keyframe animations that Tailwind cannot generate. */
const ANIMATION_CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Rajdhani:wght@400;500;600;700&family=Orbitron:wght@400;700;900&display=swap');

  .piece-drop {
    animation: pieceDrop 0.38s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
  }
  @keyframes pieceDrop {
    from { transform: translateY(-160px) scale(0.7); opacity: 0.4; }
    to   { transform: translateY(0)      scale(1);   opacity: 1;   }
  }

  .win-pulse {
    animation: winPulse 0.7s ease-in-out infinite alternate;
  }
  @keyframes winPulse {
    from { box-shadow: 0 0 8px  2px currentColor; transform: scale(1);    }
    to   { box-shadow: 0 0 24px 6px currentColor; transform: scale(1.12); }
  }
`;

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT
// ─────────────────────────────────────────────────────────────────────────────

/**
 * ConnectFour renders the game board and handles all visual interaction.
 * It fires `onColumnClick(col)` when the player clicks a column; the parent
 * is responsible for validating and applying the move.
 */
export default function ConnectFour({
  board,
  currentTurn,
  gameStatus,
  winCells,
  droppingCell,
  onColumnClick,
}) {
  // Local hover state — purely visual, no game logic involved.
  const [hoverCol, setHoverCol] = useState(null);

  // ── Derived booleans ──────────────────────────────────────────────────────

  const isPlayerTurn   = currentTurn === PLAYER;
  const isGamePlaying  = gameStatus === "playing";
  const isInteractive  = isPlayerTurn && isGamePlaying;

  /** Returns true when cell (r, c) is part of the winning sequence. */
  const isWinCell = useCallback(
    (r, c) => winCells.some(([wr, wc]) => wr === r && wc === c),
    [winCells]
  );

  // ── Event handlers ────────────────────────────────────────────────────────

  /** Forward the column click to the parent controller. */
  const handleCellClick = (col) => {
    if (isInteractive) onColumnClick(col);
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <>
      {/* Inject keyframe animations into the document head once. */}
      <style>{ANIMATION_CSS}</style>

      {/* Outer board frame ─────────────────────────────────────────────── */}
      <div
        style={{
          background:    "rgba(30,58,138,0.75)",
          backdropFilter: "blur(16px)",
          borderRadius:  "16px",
          padding:       "14px",
          border:        "1px solid rgba(99,130,246,0.25)",
          boxShadow:     "0 20px 60px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.08)",
        }}
      >

        {/* Drop-preview indicators (one per column) ──────────────────────── */}
        <div
          style={{
            display:             "grid",
            gridTemplateColumns: `repeat(${COLS}, ${CELL_SIZE})`,
            gap:                 "6px",
            marginBottom:        "4px",
          }}
        >
          {Array.from({ length: COLS }, (_, c) => {
            const showIndicator =
              isInteractive &&
              hoverCol === c &&
              board[0][c] === EMPTY; // column is not full

            return (
              <div
                key={c}
                style={{
                  height:         "16px",
                  display:        "flex",
                  alignItems:     "center",
                  justifyContent: "center",
                  opacity:        showIndicator ? 1 : 0,
                  transition:     "opacity 0.15s",
                }}
              >
                {/* Small red dot indicating where the piece will drop */}
                <div
                  style={{
                    width:        "10px",
                    height:       "10px",
                    borderRadius: "50%",
                    background:   "#f87171",
                    boxShadow:    "0 0 10px #f87171",
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* The 7×6 grid ────────────────────────────────────────────────────── */}
        <div
          style={{
            display:             "grid",
            gridTemplateColumns: `repeat(${COLS}, ${CELL_SIZE})`,
            gridTemplateRows:    `repeat(${ROWS}, ${CELL_SIZE})`,
            gap:                 "6px",
          }}
        >
          {board.map((row, r) =>
            row.map((cell, c) => {
              const isEmpty    = cell === EMPTY;
              const isWin      = isWinCell(r, c);
              const isDropping = droppingCell?.row === r && droppingCell?.col === c;
              const isHovered  = isInteractive && hoverCol === c;

              return (
                <BoardCell
                  key={`${r}-${c}`}
                  cell={cell}
                  isEmpty={isEmpty}
                  isWin={isWin}
                  isDropping={isDropping}
                  isHovered={isHovered}
                  isInteractive={isInteractive}
                  onClick={() => handleCellClick(c)}
                  onMouseEnter={() => setHoverCol(c)}
                  onMouseLeave={() => setHoverCol(null)}
                />
              );
            })
          )}
        </div>
      </div>

      {/* Piece legend ─────────────────────────────────────────────────────── */}
      <Legend />
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SUB-COMPONENT — Single cell
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Renders one circular cell in the grid.
 * When the cell is occupied it renders the coloured piece token inside.
 */
function BoardCell({
  cell, isEmpty, isWin, isDropping, isHovered, isInteractive,
  onClick, onMouseEnter, onMouseLeave,
}) {
  // ── Cell (the "hole" in the board) ────────────────────────────────────────
  const cellStyle = {
    width:          CELL_SIZE,
    height:         CELL_SIZE,
    borderRadius:   "50%",
    background: isEmpty
      ? isHovered
        ? "rgba(248,113,113,0.12)"
        : "rgba(10,20,50,0.8)"
      : "transparent",
    border: isEmpty
      ? `1px solid ${isHovered ? "rgba(248,113,113,0.25)" : "rgba(30,58,138,0.5)"}`
      : "none",
    boxShadow: isEmpty ? "inset 0 3px 10px rgba(0,0,0,0.5)" : "none",
    transition: "background 0.15s, border 0.15s",
    display:        "flex",
    alignItems:     "center",
    justifyContent: "center",
    cursor:         isInteractive ? "pointer" : "default",
    position:       "relative",
    overflow:       "visible",
  };

  return (
    <div
      style={cellStyle}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {!isEmpty && (
        <Piece cell={cell} isWin={isWin} isDropping={isDropping} />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SUB-COMPONENT — Piece token
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The coloured disc placed inside a cell.
 * Applies the drop animation on `isDropping` and the pulse animation on `isWin`.
 */
function Piece({ cell, isWin, isDropping }) {
  const isPlayer = cell === PLAYER;

  const gradient = isPlayer
    ? "radial-gradient(circle at 35% 35%, #fca5a5, #ef4444 50%, #b91c1c)"
    : "radial-gradient(circle at 35% 35%, #fef08a, #eab308 50%, #a16207)";

  const glowColor = isPlayer ? "#f87171" : "#facc15";

  const boxShadow = isWin
    ? `0 0 20px ${glowColor}, 0 4px 12px rgba(0,0,0,0.5)`
    : `0 4px 12px rgba(0,0,0,0.5), 0 0 6px ${glowColor}50`;

  return (
    <div
      className={[
        isDropping ? "piece-drop" : "",
        isWin      ? "win-pulse"  : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        width:        "100%",
        height:       "100%",
        borderRadius: "50%",
        background:   gradient,
        boxShadow,
        // `color` is read by the `win-pulse` animation for `currentColor`
        color: glowColor,
      }}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SUB-COMPONENT — Legend
// ─────────────────────────────────────────────────────────────────────────────

function Legend() {
  const items = [
    {
      label: "YOU (RED)",
      gradient: "radial-gradient(circle at 35% 35%, #fca5a5, #ef4444)",
      glow: "#f87171",
    },
    {
      label: "AI (YELLOW)",
      gradient: "radial-gradient(circle at 35% 35%, #fef08a, #eab308)",
      glow: "#facc15",
    },
  ];

  return (
    <div
      style={{
        display:    "flex",
        gap:        "20px",
        fontSize:   "12px",
        color:      "#64748b",
        fontFamily: "'Rajdhani', monospace",
        letterSpacing: "0.05em",
        marginTop:  "8px",
      }}
    >
      {items.map(({ label, gradient, glow }) => (
        <span
          key={label}
          style={{ display: "flex", alignItems: "center", gap: "6px" }}
        >
          <span
            style={{
              width:        "12px",
              height:       "12px",
              borderRadius: "50%",
              background:   gradient,
              display:      "inline-block",
              boxShadow:    `0 0 6px ${glow}`,
              flexShrink:   0,
            }}
          />
          {label}
        </span>
      ))}
    </div>
  );
}
