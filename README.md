# 🎮 Connect 4 – Minimax & Alpha-Beta Pruning

A high-performance, web-based implementation of the classic **Connect Four** game featuring a custom-built AI engine. This project demonstrates heuristic evaluation, game tree search, and optimization techniques implemented in a modern **React** environment.

---

## 🧠 The Algorithm: Minimax with Alpha-Beta Pruning

The AI engine is powered by the **Minimax Algorithm**, a recursive decision-making algorithm that determines the optimal move by simulating future board states and assuming the opponent also plays optimally.

To ensure real-time performance, **Alpha-Beta Pruning** is used to optimize Minimax by eliminating branches that are guaranteed to be worse than already evaluated moves.
This allows the AI to search **6+ moves ahead** without UI lag.

---

## ✨ Key Features

* **Recursive AI Engine** – Uses Minimax to simulate all possible counter-moves.
* **Strategic Heuristics** – Custom scoring system that evaluates the **7×6 grid**, prioritizing center control and blocking opponent wins.
* **Live Telemetry Dashboard** – Displays:

  * Nodes Evaluated
  * Algorithm Score
  * Execution Time (ms)
* **Modular Architecture** – Clean separation between AI logic and UI components.
* **Modern UI/UX** – Built with Tailwind CSS featuring responsive design and smooth gravity-based animations.

---

## 🛠️ Technical Stack

| Category         | Technology                                 |
| ---------------- | ------------------------------------------ |
| Frontend         | React.js (Vite)                            |
| Styling          | Tailwind CSS                               |
| Algorithm        | Minimax + Alpha-Beta Pruning               |
| Language         | JavaScript                                 |
| State Management | React Hooks (useState, useMemo, useEffect) |

---

## 🚀 How It Works

1. Player makes a move.
2. Board state is passed to the Minimax algorithm.
3. Minimax simulates future game states.
4. Alpha-Beta pruning removes unnecessary branches.
5. AI chooses the best possible move.
6. Board updates and the game continues.

---
