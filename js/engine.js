/**
 * Chess AI Engine & Evaluation System
 * Features: Minimax with Alpha-Beta Pruning, MVV-LVA Move Ordering,
 * Quiescence Search, Piece-Square Tables (PST), and Tactical Analysis.
 */

class ChessEngine {
  constructor() {
    this.difficulty = 'club'; // 'novice', 'casual', 'club', 'master'
    this.depthConfig = {
      novice: 1,
      casual: 2,
      club: 3,
      master: 4
    };
    this.tt = new Map(); // Transposition table
    this.nodesEvaluated = 0;
  }

  setDifficulty(level) {
    if (this.depthConfig[level]) {
      this.difficulty = level;
    }
  }

  getDepth() {
    return this.depthConfig[this.difficulty] || 3;
  }

  // Piece Base Values in Centipawns
  static PIECE_VALUES = {
    p: 100,
    n: 320,
    b: 335,
    r: 500,
    q: 950,
    k: 20000
  };

  // Piece-Square Tables (White's perspective from rank 8 to 1, a to h)
  static PST = {
    p: [
      [  0,   0,   0,   0,   0,   0,   0,   0],
      [ 50,  50,  50,  50,  50,  50,  50,  50],
      [ 10,  10,  20,  30,  30,  20,  10,  10],
      [  5,   5,  10,  27,  27,  10,   5,   5],
      [  0,   0,   0,  25,  25,   0,   0,   0],
      [  5,  -5, -10,   0,   0, -10,  -5,   5],
      [  5,  10,  10, -25, -25,  10,  10,   5],
      [  0,   0,   0,   0,   0,   0,   0,   0]
    ],
    n: [
      [-50, -40, -30, -30, -30, -30, -40, -50],
      [-40, -20,   0,   5,   5,   0, -20, -40],
      [-30,   5,  15,  20,  20,  15,   5, -30],
      [-30,   0,  20,  25,  25,  20,   0, -30],
      [-30,   5,  20,  25,  25,  20,   5, -30],
      [-30,   0,  15,  20,  20,  15,   0, -30],
      [-40, -20,   0,   0,   0,   0, -20, -40],
      [-50, -40, -30, -30, -30, -30, -40, -50]
    ],
    b: [
      [-20, -10, -10, -10, -10, -10, -10, -20],
      [-10,   5,   0,   0,   0,   0,   5, -10],
      [-10,  10,  10,  10,  10,  10,  10, -10],
      [-10,   0,  15,  15,  15,  15,   0, -10],
      [-10,   5,  10,  15,  15,  10,   5, -10],
      [-10,   0,   5,  10,  10,   5,   0, -10],
      [-10,   5,   0,   0,   0,   0,   5, -10],
      [-20, -10, -10, -10, -10, -10, -10, -20]
    ],
    r: [
      [  0,   0,   0,   5,   5,   0,   0,   0],
      [ 15,  15,  15,  15,  15,  15,  15,  15],
      [ -5,   0,   0,   0,   0,   0,   0,  -5],
      [ -5,   0,   0,   0,   0,   0,   0,  -5],
      [ -5,   0,   0,   0,   0,   0,   0,  -5],
      [ -5,   0,   0,   0,   0,   0,   0,  -5],
      [ -5,   0,   0,   0,   0,   0,   0,  -5],
      [  0,   0,   0,   5,   5,   0,   0,   0]
    ],
    q: [
      [-20, -10, -10,  -5,  -5, -10, -10, -20],
      [-10,   0,   5,   0,   0,   0,   0, -10],
      [-10,   5,   5,   5,   5,   5,   0, -10],
      [  0,   0,   5,   5,   5,   5,   0,  -5],
      [ -5,   0,   5,   5,   5,   5,   0,  -5],
      [-10,   0,   5,   5,   5,   5,   0, -10],
      [-10,   0,   0,   0,   0,   0,   0, -10],
      [-20, -10, -10,  -5,  -5, -10, -10, -20]
    ],
    k_mid: [
      [-30, -40, -40, -50, -50, -40, -40, -30],
      [-30, -40, -40, -50, -50, -40, -40, -30],
      [-30, -40, -40, -50, -50, -40, -40, -30],
      [-30, -40, -40, -50, -50, -40, -40, -30],
      [-20, -30, -30, -40, -40, -30, -30, -20],
      [-10, -20, -20, -20, -20, -20, -20, -10],
      [ 20,  20,   0,   0,   0,   0,  20,  20],
      [ 20,  30,  10,   0,   0,  10,  30,  20]
    ],
    k_end: [
      [-50, -30, -30, -30, -30, -30, -30, -50],
      [-30, -10,   0,   0,   0,   0, -10, -30],
      [-30, -10,  20,  25,  25,  20, -10, -30],
      [-30, -10,  25,  30,  30,  25, -10, -30],
      [-30, -10,  25,  30,  30,  25, -10, -30],
      [-30, -10,  20,  25,  25,  20, -10, -30],
      [-30, -20,   0,   0,   0,   0, -20, -30],
      [-50, -40, -30, -20, -20, -30, -40, -50]
    ]
  };

  /**
   * Evaluate a static board state from White's perspective
   * Score > 0: White is winning
   * Score < 0: Black is winning
   */
  evaluate(game) {
    if (game.in_checkmate()) {
      return game.turn() === 'w' ? -25000 : 25000;
    }
    if (game.in_draw() || game.in_stalemate() || game.in_threefold_repetition()) {
      return 0;
    }

    const board = game.board();
    let score = 0;
    let totalMaterial = 0;

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (!piece) continue;

        const val = ChessEngine.PIECE_VALUES[piece.type] || 0;
        if (piece.type !== 'k') {
          totalMaterial += val;
        }

        // PST table lookup
        let pstVal = 0;
        if (piece.type === 'k') {
          // Check endgame transition
          const isEndgame = totalMaterial < 1600;
          const table = isEndgame ? ChessEngine.PST.k_end : ChessEngine.PST.k_mid;
          pstVal = piece.color === 'w' ? table[r][c] : table[7 - r][c];
        } else if (ChessEngine.PST[piece.type]) {
          pstVal = piece.color === 'w' 
            ? ChessEngine.PST[piece.type][r][c] 
            : ChessEngine.PST[piece.type][7 - r][c];
        }

        const pieceScore = val + pstVal;
        if (piece.color === 'w') {
          score += pieceScore;
        } else {
          score -= pieceScore;
        }
      }
    }

    // Small mobility bonus (number of legal moves)
    const currentTurn = game.turn();
    const legalMovesCount = game.moves().length;
    score += (currentTurn === 'w' ? legalMovesCount * 5 : -legalMovesCount * 5);

    return score;
  }

  /**
   * Quiescence search: avoids the horizon effect on captures
   */
  quiesce(game, alpha, beta, isMaximizing, qDepth = 0) {
    this.nodesEvaluated++;
    const standPat = this.evaluate(game);

    if (qDepth >= 3) {
      return standPat;
    }

    if (isMaximizing) {
      if (standPat >= beta) return beta;
      if (standPat > alpha) alpha = standPat;
    } else {
      if (standPat <= alpha) return alpha;
      if (standPat < beta) beta = standPat;
    }

    // Only search captures
    const captureMoves = game.moves({ verbose: true }).filter(m => m.captured);
    this.orderMoves(captureMoves);

    for (const move of captureMoves) {
      game.move(move);
      const score = this.quiesce(game, alpha, beta, !isMaximizing, qDepth + 1);
      game.undo();

      if (isMaximizing) {
        if (score >= beta) return beta;
        if (score > alpha) alpha = score;
      } else {
        if (score <= alpha) return alpha;
        if (score < beta) beta = score;
      }
    }

    return isMaximizing ? alpha : beta;
  }

  /**
   * Move ordering (MVV-LVA: Most Valuable Victim - Least Valuable Attacker)
   */
  orderMoves(moves) {
    moves.sort((a, b) => {
      let scoreA = 0;
      let scoreB = 0;

      if (a.captured) {
        scoreA += (ChessEngine.PIECE_VALUES[a.captured] * 10) - (ChessEngine.PIECE_VALUES[a.piece] || 0);
      }
      if (b.captured) {
        scoreB += (ChessEngine.PIECE_VALUES[b.captured] * 10) - (ChessEngine.PIECE_VALUES[b.piece] || 0);
      }
      if (a.promotion) scoreA += 800;
      if (b.promotion) scoreB += 800;

      return scoreB - scoreA;
    });
  }

  /**
   * Minimax with Alpha-Beta Pruning
   */
  minimax(game, depth, alpha, beta, isMaximizing) {
    this.nodesEvaluated++;

    if (depth === 0 || game.game_over()) {
      return this.quiesce(game, alpha, beta, isMaximizing, 0);
    }

    const moves = game.moves({ verbose: true });
    this.orderMoves(moves);

    if (isMaximizing) {
      let maxEval = -Infinity;
      for (const move of moves) {
        game.move(move);
        const evaluation = this.minimax(game, depth - 1, alpha, beta, false);
        game.undo();
        maxEval = Math.max(maxEval, evaluation);
        alpha = Math.max(alpha, evaluation);
        if (beta <= alpha) break; // Beta cut-off
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (const move of moves) {
        game.move(move);
        const evaluation = this.minimax(game, depth - 1, alpha, beta, true);
        game.undo();
        minEval = Math.min(minEval, evaluation);
        beta = Math.min(beta, evaluation);
        if (beta <= alpha) break; // Alpha cut-off
      }
      return minEval;
    }
  }

  /**
   * Find the best move in the current position
   */
  findBestMove(game, overrideDepth = null) {
    this.nodesEvaluated = 0;
    const isMaximizing = game.turn() === 'w';
    const moves = game.moves({ verbose: true });
    if (!moves.length) return null;

    // Beginner / Casual randomness simulation
    if (this.difficulty === 'novice' && Math.random() < 0.35) {
      return moves[Math.floor(Math.random() * moves.length)];
    }

    const depth = overrideDepth || this.getDepth();
    this.orderMoves(moves);

    let bestMove = null;
    let bestValue = isMaximizing ? -Infinity : Infinity;
    let alpha = -Infinity;
    let beta = Infinity;

    for (const move of moves) {
      game.move(move);
      const moveValue = this.minimax(game, depth - 1, alpha, beta, !isMaximizing);
      game.undo();

      if (isMaximizing) {
        if (moveValue > bestValue) {
          bestValue = moveValue;
          bestMove = move;
        }
        alpha = Math.max(alpha, bestValue);
      } else {
        if (moveValue < bestValue) {
          bestValue = moveValue;
          bestMove = move;
        }
        beta = Math.min(beta, bestValue);
      }
    }

    return {
      move: bestMove || moves[0],
      score: bestValue,
      nodes: this.nodesEvaluated
    };
  }

  /**
   * Evaluates an arbitrary position (FEN) and returns score and best move
   * Used by the Coaching Engine to review game moves
   */
  evaluatePosition(fen, depth = 3) {
    const tempGame = new Chess(fen);
    if (tempGame.game_over()) {
      const score = this.evaluate(tempGame);
      return { score, bestMove: null };
    }

    const result = this.findBestMove(tempGame, depth);
    return {
      score: result ? result.score : this.evaluate(tempGame),
      bestMove: result ? result.move : null
    };
  }
}

window.chessEngine = new ChessEngine();
