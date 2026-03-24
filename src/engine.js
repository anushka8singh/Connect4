// =============================================================================
// src/engine.js  —  Connect Four "Brain"
// Pure JavaScript. Zero React dependencies. Fully unit-testable in isolation.
//
// Exports (public API):
//   Constants : ROWS, COLS, EMPTY, PLAYER, AI
//   Utilities : createBoard, dropPiece, isValidMove, getValidCols, isBoardFull
//   Logic     : checkWinner, evaluateBoard
//   AI        : getBestMove
// =============================================================================

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 1 — CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────

/** Number of rows on the board. */
export const ROWS = 6;

/** Number of columns on the board. */
export const COLS = 7;

/** Sentinel value for an empty cell. Using `null` keeps JSON-serialisable state. */
export const EMPTY = null;

/** Token identifier for the human player. */
export const PLAYER = "player";

/** Token identifier for the AI player. */
export const AI = "ai";

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 2 — BOARD UTILITIES
// These are pure functions: given the same input they always return the same
// output and never mutate anything they receive.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Creates a fresh, empty ROWS×COLS board.
 * Each cell is initialised to EMPTY (null).
 *
 * @returns {Array<Array<null>>} 2-D array [row][col]
 */
export function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(EMPTY));
}

/**
 * Attempts to drop a piece for `player` into `col`.
 * Gravity is simulated by filling from the bottom row upward.
 *
 * @param {Array}  board  - Current board state (not mutated).
 * @param {number} col    - Column index (0-based).
 * @param {string} player - PLAYER or AI constant.
 * @returns {{ board: Array, row: number } | null}
 *   A new board with the piece placed and the row it landed on,
 *   or null if the column is full.
 */
export function dropPiece(board, col, player) {
  // Deep-copy only the rows (shallow copy of each row array is enough because
  // cells are primitives / null).
  const newBoard = board.map((r) => [...r]);

  for (let row = ROWS - 1; row >= 0; row--) {
    if (newBoard[row][col] === EMPTY) {
      newBoard[row][col] = player;
      return { board: newBoard, row };
    }
  }

  return null; // Column is full — caller must validate before calling.
}

/**
 * Returns true when column `col` has at least one empty cell.
 *
 * @param {Array}  board
 * @param {number} col
 * @returns {boolean}
 */
export function isValidMove(board, col) {
  return board[0][col] === EMPTY;
}

/**
 * Returns an array of column indices that currently accept a move.
 * Sorted center-outward so the minimax tree explores the most promising
 * moves first, which dramatically improves alpha-beta pruning efficiency.
 *
 * @param {Array} board
 * @returns {number[]}
 */
export function getValidCols(board) {
  return Array.from({ length: COLS }, (_, c) => c)
    .filter((c) => isValidMove(board, c))
    .sort((a, b) => Math.abs(a - Math.floor(COLS / 2)) - Math.abs(b - Math.floor(COLS / 2)));
}

/**
 * Returns true when every cell in the top row is occupied (board is full).
 *
 * @param {Array} board
 * @returns {boolean}
 */
export function isBoardFull(board) {
  return board[0].every((cell) => cell !== EMPTY);
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 3 — WIN DETECTION
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Scans all four directions (horizontal, vertical, two diagonals) for four
 * consecutive identical, non-empty tokens.
 *
 * @param {Array} board
 * @returns {{ winner: string, cells: Array<[number,number]> } | null}
 *   The winning player and the four winning cell coordinates,
 *   or null if there is no winner yet.
 */
export function checkWinner(board) {
  // ── Horizontal ──────────────────────────────────────────────────────────
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      const p = board[r][c];
      if (p && p === board[r][c + 1] && p === board[r][c + 2] && p === board[r][c + 3]) {
        return {
          winner: p,
          cells: [[r, c], [r, c + 1], [r, c + 2], [r, c + 3]],
        };
      }
    }
  }

  // ── Vertical ────────────────────────────────────────────────────────────
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p && p === board[r + 1][c] && p === board[r + 2][c] && p === board[r + 3][c]) {
        return {
          winner: p,
          cells: [[r, c], [r + 1, c], [r + 2, c], [r + 3, c]],
        };
      }
    }
  }

  // ── Diagonal ↘ (top-left → bottom-right) ────────────────────────────────
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      const p = board[r][c];
      if (p && p === board[r + 1][c + 1] && p === board[r + 2][c + 2] && p === board[r + 3][c + 3]) {
        return {
          winner: p,
          cells: [[r, c], [r + 1, c + 1], [r + 2, c + 2], [r + 3, c + 3]],
        };
      }
    }
  }

  // ── Diagonal ↗ (bottom-left → top-right) ────────────────────────────────
  for (let r = 3; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      const p = board[r][c];
      if (p && p === board[r - 1][c + 1] && p === board[r - 2][c + 2] && p === board[r - 3][c + 3]) {
        return {
          winner: p,
          cells: [[r, c], [r - 1, c + 1], [r - 2, c + 2], [r - 3, c + 3]],
        };
      }
    }
  }

  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 4 — HEURISTIC BOARD EVALUATION
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Scores a single "window" of 4 consecutive cells from the perspective of
 * `piece`.  Windows that mix both players' tokens score 0 (neither side can
 * complete a four-in-a-row through them).
 *
 * Point table (per window):
 *   +1000  four matching pieces          (winning sequence)
 *   +  50  three matching + one empty    (open three)
 *   +  10  two matching + two empty      (open two)
 *   -  80  opponent has three + one empty (must block!)
 *   -1000  opponent has four             (terminal loss — should never reach here)
 *
 * @param {Array}  window  - Array of exactly 4 cell values.
 * @param {string} piece   - The AI token (AI constant).
 * @returns {number}
 */
function scoreWindow(window, piece) {
  const opp = piece === AI ? PLAYER : AI;

  const pieceCount = window.filter((c) => c === piece).length;
  const emptyCount = window.filter((c) => c === EMPTY).length;
  const oppCount   = window.filter((c) => c === opp).length;

  if (pieceCount === 4)                        return  1000;
  if (pieceCount === 3 && emptyCount === 1)    return    50;
  if (pieceCount === 2 && emptyCount === 2)    return    10;
  if (oppCount   === 3 && emptyCount === 1)    return   -80;
  if (oppCount   === 4)                        return -1000;
  return 0;
}

/**
 * Evaluates the entire board from the AI's perspective using a sliding-window
 * approach across all four directions plus a center-column bias.
 *
 * Higher positive scores favour the AI; negative scores favour the player.
 *
 * @param {Array}  board
 * @param {string} piece - AI constant.
 * @returns {number}
 */
export function evaluateBoard(board, piece) {
  let score = 0;

  // Center-column bias: pieces in the middle column participate in more
  // potential windows than edge pieces, so reward them accordingly.
  const centerCol = Math.floor(COLS / 2);
  const centerCount = board
    .map((r) => r[centerCol])
    .filter((c) => c === piece).length;
  score += centerCount * 6;

  // ── Horizontal windows ────────────────────────────────────────────────────
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      const window = [board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3]];
      score += scoreWindow(window, piece);
    }
  }

  // ── Vertical windows ──────────────────────────────────────────────────────
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r <= ROWS - 4; r++) {
      const window = [board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c]];
      score += scoreWindow(window, piece);
    }
  }

  // ── Diagonal ↘ windows ────────────────────────────────────────────────────
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      const window = [
        board[r][c], board[r + 1][c + 1],
        board[r + 2][c + 2], board[r + 3][c + 3],
      ];
      score += scoreWindow(window, piece);
    }
  }

  // ── Diagonal ↗ windows ────────────────────────────────────────────────────
  for (let r = 3; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      const window = [
        board[r][c], board[r - 1][c + 1],
        board[r - 2][c + 2], board[r - 3][c + 3],
      ];
      score += scoreWindow(window, piece);
    }
  }

  return score;
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 5 — MINIMAX WITH ALPHA-BETA PRUNING
// ─────────────────────────────────────────────────────────────────────────────

// Module-level counters.  They are reset at the start of each getBestMove call
// so they represent stats for the most recent AI turn only.
let _nodesEvaluated = 0;
let _pruneCount     = 0;

/**
 * Recursive Minimax search with Alpha-Beta pruning.
 *
 * Alpha-Beta pruning:
 *   - `alpha` tracks the best score the MAXIMISING player (AI) can guarantee.
 *   - `beta`  tracks the best score the MINIMISING player (Human) can guarantee.
 *   - When beta ≤ alpha the current subtree cannot affect the final decision,
 *     so we cut it off (prune) and avoid evaluating those nodes entirely.
 *
 * Terminal conditions (in priority order):
 *   1. A winner exists on this board state  →  return a large win/loss score.
 *   2. Board is full (draw) OR depth is 0   →  return heuristic evaluation.
 *
 * The depth bonus/penalty in the win score (+depth / -depth) causes the AI to:
 *   - Prefer winning sooner rather than later.
 *   - Prefer losing later rather than sooner.
 *
 * @param {Array}   board       - Current board state.
 * @param {number}  depth       - Remaining search depth.
 * @param {number}  alpha       - Current alpha (best AI guarantee).
 * @param {number}  beta        - Current beta (best Human guarantee).
 * @param {boolean} maximizing  - true = AI's turn, false = Human's turn.
 * @returns {number} Heuristic score of this node.
 */
function minimax(board, depth, alpha, beta, maximizing) {
  _nodesEvaluated++;

  // ── Terminal state check ─────────────────────────────────────────────────
  const result = checkWinner(board);
  if (result) {
    return result.winner === AI
      ? 100000 + depth    // AI wins — earlier is better
      : -100000 - depth;  // Player wins — delay it as long as possible
  }
  if (isBoardFull(board) || depth === 0) {
    return evaluateBoard(board, AI);
  }

  const validCols = getValidCols(board); // Already center-sorted

  // ── Maximising node (AI's turn) ──────────────────────────────────────────
  if (maximizing) {
    let maxEval = -Infinity;
    for (const col of validCols) {
      const res = dropPiece(board, col, AI);
      if (!res) continue;

      const evalScore = minimax(res.board, depth - 1, alpha, beta, false);
      maxEval = Math.max(maxEval, evalScore);
      alpha   = Math.max(alpha, evalScore);

      if (beta <= alpha) {
        _pruneCount++; // Cut-off: this node won't be chosen by the minimiser
        break;
      }
    }
    return maxEval;
  }

  // ── Minimising node (Human's turn) ───────────────────────────────────────
  let minEval = Infinity;
  for (const col of validCols) {
    const res = dropPiece(board, col, PLAYER);
    if (!res) continue;

    const evalScore = minimax(res.board, depth - 1, alpha, beta, true);
    minEval = Math.min(minEval, evalScore);
    beta    = Math.min(beta, evalScore);

    if (beta <= alpha) {
      _pruneCount++; // Cut-off: this node won't be chosen by the maximiser
      break;
    }
  }
  return minEval;
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 6 — PUBLIC AI ENTRY POINT
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Finds the best column for the AI to play using iterative minimax search.
 *
 * WHY setTimeout IS NEEDED FOR UI RESPONSIVENESS
 * ───────────────────────────────────────────────
 * JavaScript is single-threaded.  A synchronous minimax call at depth 7 can
 * take 200–800 ms, during which the browser's rendering pipeline is completely
 * blocked — the "Thinking…" state set just before this call would never
 * actually render, and the UI would appear frozen.
 *
 * The fix used in App.jsx:
 *
 *   // 1. Set isThinking = true  ← React re-renders, "Thinking…" appears
 *   setIsThinking(true);
 *
 *   // 2. Defer the heavy work until AFTER the render flush
 *   setTimeout(() => {
 *     const result = getBestMove(board, depth);   // ← heavy, synchronous
 *     applyAiMove(result);                        // ← updates board
 *     setIsThinking(false);
 *   }, 0);  // delay = 0 is enough; it pushes work behind the paint task
 *
 * For truly non-blocking behaviour at deeper search levels, wrap getBestMove
 * inside a Web Worker.  The pattern is documented in App.jsx's comments.
 *
 * @param {Array}  board - Current board state.
 * @param {number} depth - Search depth (2 = Easy, 5 = Medium, 7 = Hard).
 * @returns {{
 *   col:    number,   // Best column index (0-based)
 *   score:  number,   // Minimax score assigned to that column
 *   nodes:  number,   // Total nodes evaluated during this search
 *   prunes: number,   // Total alpha-beta cut-offs triggered
 *   time:   number,   // Wall-clock time in milliseconds (integer)
 * }}
 */
export function getBestMove(board, depth) {
  // Reset per-call counters.
  _nodesEvaluated = 0;
  _pruneCount     = 0;

  const t0       = performance.now();
  const validCols = getValidCols(board); // Center-sorted
  let bestCol     = validCols[0]; // Fallback to first valid (center-most)
  let bestScore   = -Infinity;

  for (const col of validCols) {
    const res = dropPiece(board, col, AI);
    if (!res) continue;

    // Evaluate this move: opponent plays next → minimising = false
    const score = minimax(res.board, depth - 1, -Infinity, Infinity, false);

    if (score > bestScore) {
      bestScore = score;
      bestCol   = col;
    }
  }

  const t1 = performance.now();

  return {
    col:    bestCol,
    score:  bestScore,
    nodes:  _nodesEvaluated,
    prunes: _pruneCount,
    time:   Math.round(t1 - t0),
  };
}
