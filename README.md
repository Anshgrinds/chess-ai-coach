# ♟️ Chess AI & Post-Game Blunder Coach

[![Live Demo](https://img.shields.io/badge/Play%20Live-GitHub%20Pages-10b981?logo=githubpages&logoColor=white)](https://anshgrinds.github.io/chess-ai-coach/)
[![JavaScript](https://img.shields.io/badge/Vanilla-JS%20%2F%20HTML5%20%2F%20CSS3-f7df1e?logo=javascript&logoColor=black)](index.html)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

![Chess AI Coach Board and Evaluation Bar](docs/preview.png)

A modern, full-featured web-based Chess application featuring a Human vs AI opponent engine and a post-game tactical analysis system. It inspects all human moves, classifies inaccuracies, mistakes, and blunders, explains in plain English why they were wrong, shows what the engine recommended instead, and gives actionable tips on how to improve.

---

## 🌟 Key Features

### 1. Human vs AI Match Engine
- **Configurable AI Skill Levels**:
  - 🤖 **Novice (~800 ELO)**: Fast, shallow search with intentional inaccuracies simulating beginner players.
  - 🤖 **Casual (~1250 ELO)**: Balanced tactical play with occasional oversights.
  - 🤖 **Club Player (~1650 ELO)**: Positional understanding with Piece-Square Tables (PST) and mobility evaluation.
  - 🤖 **Master Coach (~2100+ ELO)**: Deep Minimax search with Alpha-Beta pruning, MVV-LVA move ordering, and Quiescence search.
- **Dynamic Centipawn Evaluation Bar**: Live vertical bar displaying real-time White vs Black advantage smoothly.
- **Synthesized Audio Engine**: Zero-asset Web Audio API sound effects (move clicks, capture thuds, check warning chimes, victory fanfare, defeat notes).
- **Flexible Controls**: Play as White, Black, or Random; Flip board anytime; Undo moves; Resign; Pawn promotion dialog.
- **Themes**: Classic Tournament Emerald, Modern Slate, Walnut Wood, and Cyberpunk Neon.

---

### 2. Post-Game Blunder & Tactical Review
Triggered automatically when the game concludes (Checkmate, Stalemate, Resignation, Draw) or at any time by clicking the **"📊 Review & Blunders"** button:

1. **Accuracy Scorecard (CAPS)**:
   - Measures human move precision vs AI move consistency (0 - 100%).
2. **Move Classification Breakdown**:
   - 🔥 Brilliant (`!!`)
   - ⭐ Best Move (`★`)
   - ✨ Excellent Move
   - 🟢 Good Move (`✓`)
   - 🟡 Inaccuracy (`?!`)
   - 🟠 Mistake (`?`)
   - 🔴 Blunder (`??`)
3. **Itemized Blunder Cards with Plain-English Diagnostics**:
   - **What Went Wrong**: Explains the tactical failure (e.g., hanging a piece, leaving a defender overburdened, premature queen attack, neglecting king safety).
   - **The Engine Alternative**: Displays the best move and why it preserves tactical or positional superiority.
   - **Improvement Takeaway / Rule of Thumb**: Concrete chess principles (e.g., the LPDO rule *"Loose Pieces Drop Off"*, the CCT priority *"Checks, Captures, Threats"*, opening development principles).
4. **Visual Board Arrows**:
   - Click **"👀 Show on Board"** on any blunder card to draw visual arrows directly on the board:
     - 🔴 **Red Arrow**: The move you played that blundered.
     - 🟢 **Green Arrow**: The engine's recommended best move.
5. **Interactive "Fix This Move" Puzzle Trainer**:
   - Click **"🧩 Fix This Move"** to jump back to the exact pre-blunder board state and try finding the best move yourself with real-time feedback and hints!

---

## 🚀 How to Run

### Play Online
Open the live deployment directly in your browser: **[anshgrinds.github.io/chess-ai-coach](https://anshgrinds.github.io/chess-ai-coach/)**

### Run Locally
Zero build step or dependencies required — serve with any static HTTP server or open `index.html`:

```bash
git clone https://github.com/Anshgrinds/chess-ai-coach.git
cd chess-ai-coach
python -m http.server 8000
```

Then visit `http://localhost:8000`.
