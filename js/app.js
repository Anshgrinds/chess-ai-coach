/**
 * Main Application Controller
 * Coordinates Chess Game, AI Engine, Coach, Board UI, Timers, and Audio
 */

class ChessApp {
  constructor() {
    this.game = new Chess();
    this.engine = window.chessEngine;
    this.coach = new ChessCoach(this.engine);
    this.sound = window.chessSound;

    this.playerColor = 'w';
    this.isAiTurn = false;
    this.gameActive = true;
    this.moveHistory = [];
    this.currentViewIndex = -1; // -1 means live current position
    this.practiceMode = null; // { blunderIndex, targetMove, fenBefore }

    // Clocks
    this.timeControl = '10+0'; // 'unlimited', '5+0', '10+0'
    this.whiteTime = 600;
    this.blackTime = 600;
    this.clockInterval = null;

    this.initElements();
    this.initBoard();
    this.bindEvents();
    this.updateUI();
  }

  initElements() {
    this.evalFillEl = document.getElementById('eval-bar-fill');
    this.evalTextEl = document.getElementById('eval-score-text');
    this.movesListEl = document.getElementById('moves-list');
    this.gameStatusEl = document.getElementById('game-status-badge');
    this.aiThinkingIndicator = document.getElementById('ai-thinking');
    
    // Captured pieces trays
    this.whiteCapturedEl = document.getElementById('white-captured');
    this.blackCapturedEl = document.getElementById('black-captured');
    this.whiteAdvantageEl = document.getElementById('white-advantage');
    this.blackAdvantageEl = document.getElementById('black-advantage');

    // Clocks
    this.whiteTimerEl = document.getElementById('white-timer');
    this.blackTimerEl = document.getElementById('black-timer');

    // Modals
    this.reviewModal = document.getElementById('review-modal');
    this.gameOverModal = document.getElementById('game-over-modal');
  }

  initBoard() {
    this.boardUI = new ChessBoardUI('chessboard-container', {
      orientation: this.playerColor,
      theme: 'emerald',
      onMove: (from, to, promotion) => this.handleHumanMove(from, to, promotion)
    });
    this.boardUI.setGame(this.game);
    this.boardUI.render();
  }

  bindEvents() {
    // New Game button
    document.getElementById('btn-new-game').addEventListener('click', () => this.startNewGame());
    document.getElementById('btn-restart-game')?.addEventListener('click', () => this.startNewGame());

    // Flip board
    document.getElementById('btn-flip-board').addEventListener('click', () => {
      this.playerColor = this.playerColor === 'w' ? 'b' : 'w';
      this.boardUI.setOrientation(this.playerColor);
      this.updatePlayerLabels();
    });

    // Undo move (undos human and AI moves together)
    document.getElementById('btn-undo-move').addEventListener('click', () => this.undoMove());

    // Resign
    document.getElementById('btn-resign').addEventListener('click', () => this.handleResign());

    // Analyze Game Now
    document.getElementById('btn-analyze-now').addEventListener('click', () => this.triggerGameReview());
    document.getElementById('btn-gameover-review')?.addEventListener('click', () => {
      this.gameOverModal.classList.add('hidden');
      this.triggerGameReview();
    });

    // Close review modal
    document.getElementById('btn-close-review')?.addEventListener('click', () => {
      this.reviewModal.classList.add('hidden');
    });

    // Theme Selector
    document.getElementById('theme-select')?.addEventListener('change', (e) => {
      this.boardUI.setTheme(e.target.value);
    });

    // AI Difficulty Selector
    document.getElementById('difficulty-select')?.addEventListener('change', (e) => {
      this.engine.setDifficulty(e.target.value);
    });

    // Play As Color
    document.getElementById('color-select')?.addEventListener('change', (e) => {
      const val = e.target.value;
      this.playerColor = val === 'random' ? (Math.random() > 0.5 ? 'w' : 'b') : val;
      this.boardUI.setOrientation(this.playerColor);
      this.startNewGame();
    });

    // Audio toggle
    const audioBtn = document.getElementById('btn-toggle-sound');
    if (audioBtn) {
      audioBtn.addEventListener('click', () => {
        const enabled = this.sound.toggle();
        audioBtn.textContent = enabled ? '🔊 Sound On' : '🔇 Muted';
        audioBtn.classList.toggle('opacity-60', !enabled);
      });
    }

    // Navigation buttons in move history
    document.getElementById('btn-nav-start')?.addEventListener('click', () => this.goToMove(-1));
    document.getElementById('btn-nav-prev')?.addEventListener('click', () => this.goToMove(this.currentViewIndex - 1));
    document.getElementById('btn-nav-next')?.addEventListener('click', () => this.goToMove(this.currentViewIndex + 1));
    document.getElementById('btn-nav-end')?.addEventListener('click', () => this.goToLivePosition());

    // Practice exit button
    document.getElementById('btn-exit-practice')?.addEventListener('click', () => this.exitPracticeMode());
  }

  startNewGame() {
    this.game = new Chess();
    this.boardUI.setGame(this.game);
    this.moveHistory = [];
    this.gameActive = true;
    this.isAiTurn = false;
    this.currentViewIndex = -1;
    this.practiceMode = null;

    this.boardUI.lastMove = null;
    this.boardUI.clearArrows();
    this.boardUI.updateCheckState();
    this.boardUI.render();

    this.resetClocks();
    this.updateUI();
    this.updatePlayerLabels();

    document.getElementById('practice-banner')?.classList.add('hidden');
    this.gameOverModal?.classList.add('hidden');
    this.reviewModal?.classList.add('hidden');

    // If human chose Black, AI (White) moves first
    if (this.playerColor === 'b') {
      this.makeAiMove();
    }
  }

  handleHumanMove(from, to, promotion) {
    if (!this.gameActive && !this.practiceMode) return;
    if (this.isAiTurn && !this.practiceMode) return;

    // In practice mode, handle puzzle attempt
    if (this.practiceMode) {
      this.handlePracticeAttempt(from, to, promotion);
      return;
    }

    // Standard play mode
    const move = this.game.move({
      from: from,
      to: to,
      promotion: promotion || 'q'
    });

    if (!move) return; // illegal move

    // Play sound
    if (this.game.in_check()) {
      this.sound.playCheck();
    } else if (move.captured) {
      this.sound.playCapture();
    } else if (move.flags.includes('k') || move.flags.includes('q')) {
      this.sound.playCastle();
    } else {
      this.sound.playMove();
    }

    this.moveHistory.push(move);
    this.boardUI.setLastMove({ from: move.from, to: move.to });
    this.updateUI();

    if (this.checkGameOver()) return;

    // Trigger AI move
    this.makeAiMove();
  }

  async makeAiMove() {
    if (!this.gameActive) return;
    this.isAiTurn = true;
    this.aiThinkingIndicator?.classList.remove('hidden');

    // Delay slightly to feel natural
    const thinkDelay = this.engine.difficulty === 'novice' ? 300 : 500;
    await new Promise(r => setTimeout(r, thinkDelay));

    const result = this.engine.findBestMove(this.game);
    this.aiThinkingIndicator?.classList.add('hidden');

    if (!result || !result.move) {
      this.isAiTurn = false;
      this.checkGameOver();
      return;
    }

    const aiMove = this.game.move(result.move);
    this.isAiTurn = false;

    if (aiMove) {
      if (this.game.in_check()) {
        this.sound.playCheck();
      } else if (aiMove.captured) {
        this.sound.playCapture();
      } else if (aiMove.flags.includes('k') || aiMove.flags.includes('q')) {
        this.sound.playCastle();
      } else {
        this.sound.playMove();
      }

      this.moveHistory.push(aiMove);
      this.boardUI.setLastMove({ from: aiMove.from, to: aiMove.to });
      this.updateUI();

      this.checkGameOver();
    }
  }

  undoMove() {
    if (!this.gameActive || this.practiceMode) return;
    if (this.moveHistory.length === 0) return;

    // If it's human's turn, undo both AI and human moves
    if (this.game.turn() === this.playerColor) {
      this.game.undo();
      this.moveHistory.pop();
      if (this.moveHistory.length > 0) {
        this.game.undo();
        this.moveHistory.pop();
      }
    } else {
      // Just undo human's move
      this.game.undo();
      this.moveHistory.pop();
    }

    const lastMove = this.moveHistory[this.moveHistory.length - 1];
    this.boardUI.setLastMove(lastMove ? { from: lastMove.from, to: lastMove.to } : null);
    this.boardUI.clearArrows();
    this.updateUI();
  }

  handleResign() {
    if (!this.gameActive) return;
    this.gameActive = false;
    this.stopClocks();
    this.sound.playDefeat();
    this.showGameOver('Resignation', this.playerColor === 'w' ? 'Black (AI) wins by resignation' : 'White (AI) wins by resignation');
  }

  checkGameOver() {
    if (this.game.in_checkmate()) {
      this.gameActive = false;
      this.stopClocks();
      const winner = this.game.turn() === 'w' ? 'Black' : 'White';
      const isHumanWinner = (winner === 'White' && this.playerColor === 'w') || (winner === 'Black' && this.playerColor === 'b');
      if (isHumanWinner) {
        this.sound.playVictory();
      } else {
        this.sound.playDefeat();
      }
      this.showGameOver('Checkmate', `${winner} wins by checkmate!`);
      return true;
    }

    if (this.game.in_stalemate()) {
      this.gameActive = false;
      this.stopClocks();
      this.showGameOver('Stalemate', 'Draw by stalemate');
      return true;
    }

    if (this.game.in_threefold_repetition()) {
      this.gameActive = false;
      this.stopClocks();
      this.showGameOver('Repetition', 'Draw by threefold repetition');
      return true;
    }

    if (this.game.in_draw()) {
      this.gameActive = false;
      this.stopClocks();
      this.showGameOver('Draw', 'Draw by 50-move rule or insufficient material');
      return true;
    }

    return false;
  }

  showGameOver(reason, message) {
    document.getElementById('game-over-title').textContent = reason;
    document.getElementById('game-over-msg').textContent = message;
    this.gameOverModal?.classList.remove('hidden');

    // Automatically highlight the Game Review invitation
    const reviewBtn = document.getElementById('btn-gameover-review');
    if (reviewBtn) {
      reviewBtn.focus();
    }
  }

  // --- Evaluation Bar & UI Updates ---
  updateUI() {
    this.boardUI.updateCheckState();
    this.boardUI.render();
    this.updateMoveLog();
    this.updateCapturedPieces();
    this.updateEvalBar();
    this.updateTurnIndicator();
  }

  updateEvalBar() {
    const score = this.engine.evaluate(this.game);
    // Score is from White's perspective in centipawns
    // Map -1000..+1000 to 5%..95% height for white
    const clampedScore = Math.max(-1200, Math.min(1200, score));
    // Logistic curve for realistic smooth transition
    const whitePercentage = 50 + ( clappedRatio => {
      return 50 * (2 / (1 + Math.exp(-clampedScore / 350)) - 1);
    })();

    if (this.evalFillEl) {
      this.evalFillEl.style.height = `${whitePercentage}%`;
    }

    if (this.evalTextEl) {
      const pawnVal = (score / 100).toFixed(1);
      const sign = score > 0 ? '+' : '';
      this.evalTextEl.textContent = this.game.in_checkmate() ? '#M' : `${sign}${pawnVal}`;
    }
  }

  updateTurnIndicator() {
    if (!this.gameStatusEl) return;
    if (!this.gameActive) {
      this.gameStatusEl.textContent = 'Game Over';
      this.gameStatusEl.className = 'status-badge status-ended';
      return;
    }

    const turn = this.game.turn();
    const isHumanTurn = turn === this.playerColor;
    if (isHumanTurn) {
      this.gameStatusEl.textContent = 'Your Turn';
      this.gameStatusEl.className = 'status-badge status-human';
    } else {
      this.gameStatusEl.textContent = 'AI Thinking...';
      this.gameStatusEl.className = 'status-badge status-ai';
    }
  }

  updatePlayerLabels() {
    const isHumanWhite = this.playerColor === 'w';
    document.getElementById('bottom-player-name').textContent = isHumanWhite ? 'You (Human)' : 'Stockfish AI';
    document.getElementById('top-player-name').textContent = isHumanWhite ? 'Stockfish AI' : 'You (Human)';
    document.getElementById('bottom-player-badge').textContent = isHumanWhite ? 'White' : 'Black';
    document.getElementById('top-player-badge').textContent = isHumanWhite ? 'Black' : 'White';
  }

  updateCapturedPieces() {
    const history = this.game.history({ verbose: true });
    const whiteCaptured = [];
    const blackCaptured = [];
    let whiteScore = 0;
    let blackScore = 0;

    const values = ChessEngine.PIECE_VALUES;

    history.forEach(m => {
      if (m.captured) {
        if (m.color === 'w') {
          // White captured Black's piece
          whiteCaptured.push({ type: m.captured, color: 'b' });
          whiteScore += values[m.captured] || 0;
        } else {
          // Black captured White's piece
          blackCaptured.push({ type: m.captured, color: 'w' });
          blackScore += values[m.captured] || 0;
        }
      }
    });

    const renderPieceIcons = (container, pieces) => {
      if (!container) return;
      container.innerHTML = '';
      pieces.forEach(p => {
        const key = `${p.color}${p.type.toUpperCase()}`;
        const span = document.createElement('span');
        span.className = 'captured-piece-icon';
        if (window.CHESS_PIECES_SVG && window.CHESS_PIECES_SVG[key]) {
          span.innerHTML = window.CHESS_PIECES_SVG[key];
        }
        container.appendChild(span);
      });
    };

    renderPieceIcons(this.whiteCapturedEl, whiteCaptured);
    renderPieceIcons(this.blackCapturedEl, blackCaptured);

    const diff = (whiteScore - blackScore) / 100;
    if (this.whiteAdvantageEl) {
      this.whiteAdvantageEl.textContent = diff > 0 ? `+${diff}` : '';
    }
    if (this.blackAdvantageEl) {
      this.blackAdvantageEl.textContent = diff < 0 ? `+${Math.abs(diff)}` : '';
    }
  }

  updateMoveLog() {
    if (!this.movesListEl) return;
    this.movesListEl.innerHTML = '';

    const history = this.game.history({ verbose: true });
    const turns = [];

    for (let i = 0; i < history.length; i += 2) {
      turns.push({
        moveNum: Math.floor(i / 2) + 1,
        white: history[i],
        black: history[i + 1] || null,
        whiteIndex: i,
        blackIndex: i + 1
      });
    }

    turns.forEach(turn => {
      const row = document.createElement('div');
      row.className = 'move-row';

      const numSpan = document.createElement('span');
      numSpan.className = 'move-num';
      numSpan.textContent = `${turn.moveNum}.`;
      row.appendChild(numSpan);

      const wSpan = document.createElement('span');
      wSpan.className = `move-san ${this.currentViewIndex === turn.whiteIndex ? 'active-move' : ''}`;
      wSpan.textContent = turn.white.san;
      wSpan.onclick = () => this.goToMove(turn.whiteIndex);
      row.appendChild(wSpan);

      if (turn.black) {
        const bSpan = document.createElement('span');
        bSpan.className = `move-san ${this.currentViewIndex === turn.blackIndex ? 'active-move' : ''}`;
        bSpan.textContent = turn.black.san;
        bSpan.onclick = () => this.goToMove(turn.blackIndex);
        row.appendChild(bSpan);
      }

      this.movesListEl.appendChild(row);
    });

    // Auto scroll to bottom
    this.movesListEl.scrollTop = this.movesListEl.scrollHeight;
  }

  goToMove(index) {
    const history = this.game.history({ verbose: true });
    if (index < -1 || index >= history.length) return;

    this.currentViewIndex = index;
    const tempGame = new Chess();
    for (let i = 0; i <= index; i++) {
      tempGame.move(history[i]);
    }

    this.boardUI.setGame(tempGame);
    const lastMove = index >= 0 ? history[index] : null;
    this.boardUI.setLastMove(lastMove ? { from: lastMove.from, to: lastMove.to } : null);
    this.boardUI.clearArrows();
    this.boardUI.render();
    this.updateMoveLog();
  }

  goToLivePosition() {
    this.currentViewIndex = -1;
    this.boardUI.setGame(this.game);
    const history = this.game.history({ verbose: true });
    const lastMove = history[history.length - 1];
    this.boardUI.setLastMove(lastMove ? { from: lastMove.from, to: lastMove.to } : null);
    this.boardUI.clearArrows();
    this.boardUI.render();
    this.updateMoveLog();
  }

  // --- Post-Game Analysis & Blunder Coach Dashboard ---
  async triggerGameReview() {
    const history = this.game.history({ verbose: true });
    if (history.length === 0) {
      alert("Please play at least a few moves before analyzing!");
      return;
    }

    this.reviewModal.classList.remove('hidden');
    const progressEl = document.getElementById('review-progress-bar');
    const statusTextEl = document.getElementById('review-progress-text');
    document.getElementById('review-content').classList.add('hidden');
    document.getElementById('review-loading').classList.remove('hidden');

    const analysis = await this.coach.analyzeGame(history, this.playerColor, (pct) => {
      if (progressEl) progressEl.style.width = `${pct}%`;
      if (statusTextEl) statusTextEl.textContent = `Analyzing positions with Chess AI... ${pct}%`;
    });

    document.getElementById('review-loading').classList.add('hidden');
    document.getElementById('review-content').classList.remove('hidden');

    this.renderReviewDashboard(analysis);
  }

  renderReviewDashboard(analysis) {
    const { summary, humanBlunders, humanInaccuracies, moves } = analysis;

    // Accuracy circles
    document.getElementById('human-acc-score').textContent = `${summary.humanAccuracy}%`;
    document.getElementById('ai-acc-score').textContent = `${summary.aiAccuracy}%`;

    // Counts
    document.getElementById('cnt-blunders').textContent = summary.humanCounts.BLUNDER;
    document.getElementById('cnt-mistakes').textContent = summary.humanCounts.MISTAKE;
    document.getElementById('cnt-inaccuracies').textContent = summary.humanCounts.INACCURACY;
    document.getElementById('cnt-best').textContent = summary.humanCounts.BEST + summary.humanCounts.BRILLIANT;

    // Coach diagnosis & study takeaways
    document.getElementById('coach-weakness-text').textContent = summary.primaryWeakness;
    document.getElementById('coach-study-text').textContent = summary.studyFocus;

    // Blunders List Container
    const blundersListEl = document.getElementById('blunders-list');
    blundersListEl.innerHTML = '';

    const criticalItems = [...humanBlunders, ...humanInaccuracies];

    if (criticalItems.length === 0) {
      blundersListEl.innerHTML = `
        <div class="empty-blunders-card">
          <span class="text-3xl">🎉</span>
          <h4>Flawless Game! No major blunders detected!</h4>
          <p>You played with surgical precision. Keep challenging yourself at higher difficulty levels!</p>
        </div>
      `;
      return;
    }

    criticalItems.forEach((item, idx) => {
      const card = document.createElement('div');
      card.className = `blunder-card border-type-${item.classification.type.toLowerCase()}`;

      const evalDropVal = Math.round(Math.abs(item.delta) / 10) / 10;
      const diag = item.diagnosis || {};

      card.innerHTML = `
        <div class="blunder-card-header">
          <div class="flex items-center gap-2">
            <span class="badge ${item.classification.badgeClass}">
              ${item.classification.icon} ${item.classification.label}
            </span>
            <span class="blunder-move-num">Move ${item.moveNumber} (${item.turn === 'w' ? 'White' : 'Black'})</span>
          </div>
          <span class="eval-drop-badge">Eval Drop: -${evalDropVal}</span>
        </div>

        <div class="blunder-comparison">
          <div class="blunder-played">
            <span class="label">You Played:</span>
            <span class="move-highlight bad-move">${item.san}</span>
          </div>
          <div class="blunder-arrow-icon">➔</div>
          <div class="blunder-best">
            <span class="label">Best Move:</span>
            <span class="move-highlight good-move">${diag.bestMove || 'N/A'}</span>
          </div>
        </div>

        <div class="blunder-body">
          <div class="reason-block">
            <strong>⚠️ What Went Wrong:</strong>
            <p>${diag.whatWentWrong || 'Inaccurate continuation that ceded advantage.'}</p>
          </div>
          
          <div class="alternative-block">
            <strong>💡 Why ${diag.bestMove || 'the alternative'} is Better:</strong>
            <p>${diag.whyAlternativeBetter || 'Coordinates pieces and exerts active central influence.'}</p>
          </div>

          <div class="takeaway-block">
            <strong>🎯 Rule of Thumb / How to Improve:</strong>
            <p>${diag.actionableTip || 'Always calculate checks, captures, and threats before moving.'}</p>
          </div>
        </div>

        <div class="blunder-card-actions">
          <button class="btn-review-action btn-show-board" data-index="${item.index}">
            👀 Show on Board
          </button>
          <button class="btn-review-action btn-try-puzzle" data-index="${item.index}">
            🧩 Fix This Move (Practice)
          </button>
        </div>
      `;

      // Bind Show on Board
      card.querySelector('.btn-show-board').addEventListener('click', () => {
        this.reviewModal.classList.add('hidden');
        this.displayBlunderOnBoard(item);
      });

      // Bind Practice Puzzle
      card.querySelector('.btn-try-puzzle').addEventListener('click', () => {
        this.reviewModal.classList.add('hidden');
        this.startPracticeMode(item);
      });

      blundersListEl.appendChild(card);
    });
  }

  displayBlunderOnBoard(item) {
    const tempGame = new Chess(item.fenBefore);
    this.boardUI.setGame(tempGame);
    this.boardUI.clearArrows();

    // Red arrow for played blunder
    this.boardUI.addArrow(item.move.from, item.move.to, 'blunder');

    // Green arrow for best move
    if (item.bestMove) {
      this.boardUI.addArrow(item.bestMove.from, item.bestMove.to, 'best');
    }

    this.boardUI.render();

    // Show floating hint toast
    this.showToast(`Move ${item.moveNumber}: You played ${item.san} (Red). Engine recommends ${item.diagnosis?.bestMove || item.bestMove?.san} (Green).`);
  }

  // --- Interactive Practice Trainer from Your Blunder ---
  startPracticeMode(item) {
    this.practiceMode = {
      item: item,
      game: new Chess(item.fenBefore),
      bestMove: item.bestMove,
      attempts: 0
    };

    this.boardUI.setGame(this.practiceMode.game);
    this.boardUI.clearArrows();
    this.boardUI.lastMove = null;
    this.boardUI.render();

    const banner = document.getElementById('practice-banner');
    if (banner) {
      banner.classList.remove('hidden');
      document.getElementById('practice-prompt').textContent = 
        `Move ${item.moveNumber}: You played ${item.san} (${item.classification.label}). Can you find the winning / best move now?`;
    }
  }

  handlePracticeAttempt(from, to, promotion) {
    if (!this.practiceMode) return;

    const attemptedMove = this.practiceMode.game.move({
      from: from,
      to: to,
      promotion: promotion || 'q'
    });

    if (!attemptedMove) return;

    const target = this.practiceMode.bestMove;
    const isCorrect = target && (attemptedMove.from === target.from && attemptedMove.to === target.to);

    if (isCorrect) {
      this.sound.playVictory();
      this.boardUI.addArrow(attemptedMove.from, attemptedMove.to, 'best');
      this.boardUI.render();
      document.getElementById('practice-prompt').innerHTML = `
        <span class="text-emerald-400 font-bold">🎉 Outstanding! You found ${attemptedMove.san}!</span><br>
        <span class="text-sm opacity-90">${this.practiceMode.item.diagnosis?.whyAlternativeBetter}</span>
      `;
    } else {
      this.sound.playBlunder();
      this.practiceMode.attempts++;
      this.practiceMode.game.undo();
      this.boardUI.render();

      const tip = this.practiceMode.item.diagnosis?.actionableTip || 'Look for checks, captures, and threats.';
      document.getElementById('practice-prompt').innerHTML = `
        <span class="text-amber-400 font-semibold">Not quite ${attemptedMove.san}. Try again!</span><br>
        <span class="text-xs opacity-80">Hint: ${tip}</span>
      `;
    }
  }

  exitPracticeMode() {
    this.practiceMode = null;
    document.getElementById('practice-banner')?.classList.add('hidden');
    this.goToLivePosition();
  }

  showToast(msg) {
    let toast = document.getElementById('chess-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'chess-toast';
      toast.className = 'chess-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 5000);
  }

  // --- Clock System ---
  resetClocks() {
    this.whiteTime = 600;
    this.blackTime = 600;
    this.updateClockDisplay();
    this.startClocks();
  }

  startClocks() {
    this.stopClocks();
    this.clockInterval = setInterval(() => {
      if (!this.gameActive) return;
      if (this.game.turn() === 'w') {
        this.whiteTime = Math.max(0, this.whiteTime - 1);
      } else {
        this.blackTime = Math.max(0, this.blackTime - 1);
      }
      this.updateClockDisplay();

      if (this.whiteTime <= 0) {
        this.gameActive = false;
        this.stopClocks();
        this.showGameOver('Time Out', 'Black wins on time!');
      } else if (this.blackTime <= 0) {
        this.gameActive = false;
        this.stopClocks();
        this.showGameOver('Time Out', 'White wins on time!');
      }
    }, 1000);
  }

  stopClocks() {
    if (this.clockInterval) {
      clearInterval(this.clockInterval);
      this.clockInterval = null;
    }
  }

  updateClockDisplay() {
    const fmt = (sec) => {
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return `${m}:${s < 10 ? '0' : ''}${s}`;
    };
    if (this.whiteTimerEl) this.whiteTimerEl.textContent = fmt(this.whiteTime);
    if (this.blackTimerEl) this.blackTimerEl.textContent = fmt(this.blackTime);
  }
}

// Initialize on DOM load
window.addEventListener('DOMContentLoaded', () => {
  window.chessApp = new ChessApp();
});
