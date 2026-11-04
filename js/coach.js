/**
 * Chess Coach & Post-Game Blunder Analysis System
 * Automatically analyzes every move of the match, detects blunders, mistakes,
 * inaccuracies, explains root causes in plain English, and provides
 * actionable improvement takeaways and interactive puzzle practice.
 */

class ChessCoach {
  constructor(engine) {
    this.engine = engine;
    this.analysisResults = null;
    this.isAnalyzing = false;
  }

  /**
   * Run full game review on a completed or active game
   * @param {Array} history Detailed move history from chess.js moves({ verbose: true })
   * @param {string} playerColor 'w' or 'b'
   * @param {Function} onProgress Callback for progress bar (0 - 100)
   */
  async analyzeGame(history, playerColor, onProgress) {
    this.isAnalyzing = true;
    const tempGame = new Chess();
    const positions = [];

    // Capture initial position
    positions.push({
      fen: tempGame.fen(),
      move: null,
      moveNumber: 0,
      turn: 'w'
    });

    // Step through each move in the game
    for (let i = 0; i < history.length; i++) {
      const move = history[i];
      tempGame.move(move);
      positions.push({
        fen: tempGame.fen(),
        move: move,
        moveNumber: Math.floor(i / 2) + 1,
        turn: move.color,
        isHuman: move.color === playerColor
      });
    }

    const movesAnalysis = [];
    const totalMoves = history.length;

    // Evaluate each position
    for (let i = 0; i < totalMoves; i++) {
      if (onProgress) {
        onProgress(Math.round(((i + 1) / totalMoves) * 100));
      }

      // Small delay to allow UI to breathe
      await new Promise(r => setTimeout(r, 20));

      const beforePos = positions[i];
      const afterPos = positions[i + 1];
      const move = afterPos.move;
      const isHuman = afterPos.isHuman;

      // Evaluate position BEFORE move with depth 3
      const evalBefore = this.engine.evaluatePosition(beforePos.fen, 3);
      // Evaluate position AFTER move with depth 3
      const evalAfter = this.engine.evaluatePosition(afterPos.fen, 3);

      const scoreBefore = evalBefore.score;
      const scoreAfter = evalAfter.score;
      const bestMove = evalBefore.bestMove;

      // Delta from perspective of player who moved:
      // If White moved: delta = scoreAfter - scoreBefore
      // If Black moved: delta = -(scoreAfter - scoreBefore) = scoreBefore - scoreAfter
      const delta = move.color === 'w' ? (scoreAfter - scoreBefore) : (scoreBefore - scoreAfter);

      // Classify the move
      const classification = this.classifyMove(delta, move, bestMove, scoreBefore);

      // Diagnose why it was a blunder/mistake and how to improve
      let diagnosis = null;
      if (['BLUNDER', 'MISTAKE', 'INACCURACY', 'MISSED_WIN'].includes(classification.type)) {
        diagnosis = this.diagnoseBlunder(beforePos.fen, afterPos.fen, move, bestMove, classification.type);
      }

      movesAnalysis.push({
        index: i,
        moveNumber: afterPos.moveNumber,
        turn: move.color,
        isHuman: isHuman,
        move: move,
        san: move.san,
        fenBefore: beforePos.fen,
        fenAfter: afterPos.fen,
        scoreBefore: scoreBefore,
        scoreAfter: scoreAfter,
        delta: delta,
        bestMove: bestMove,
        classification: classification,
        diagnosis: diagnosis
      });
    }

    // Compute player and AI accuracies
    const summary = this.computeSummary(movesAnalysis, playerColor);

    this.analysisResults = {
      moves: movesAnalysis,
      summary: summary,
      playerColor: playerColor,
      humanBlunders: movesAnalysis.filter(m => m.isHuman && (m.classification.type === 'BLUNDER' || m.classification.type === 'MISTAKE' || m.classification.type === 'MISSED_WIN')),
      humanInaccuracies: movesAnalysis.filter(m => m.isHuman && m.classification.type === 'INACCURACY')
    };

    this.isAnalyzing = false;
    return this.analysisResults;
  }

  /**
   * Classify move based on evaluation drop
   */
  classifyMove(delta, move, bestMove, scoreBefore) {
    const isPlayedBestMove = bestMove && move && 
      (bestMove.from === move.from && bestMove.to === move.to);

    // Brilliant move: sharp tactical sacrifice with high positive eval
    if (move.captured && isPlayedBestMove && ['n', 'b', 'r', 'q'].includes(move.piece) && delta >= 15) {
      if (Math.abs(scoreBefore) < 300) {
        return {
          type: 'BRILLIANT',
          label: 'Brilliant',
          icon: '🔥',
          badgeClass: 'badge-brilliant',
          color: '#06b6d4',
          description: 'A stellar tactical move that found the only winning breakthrough!'
        };
      }
    }

    if (isPlayedBestMove || delta >= 0) {
      return {
        type: 'BEST',
        label: 'Best Move',
        icon: '⭐',
        badgeClass: 'badge-best',
        color: '#10b981',
        description: 'The top engine move in this position.'
      };
    }

    if (delta >= -35) {
      return {
        type: 'EXCELLENT',
        label: 'Excellent',
        icon: '✨',
        badgeClass: 'badge-excellent',
        color: '#22c55e',
        description: 'A very strong and natural continuation.'
      };
    }

    if (delta >= -80) {
      return {
        type: 'GOOD',
        label: 'Good',
        icon: '🟢',
        badgeClass: 'badge-good',
        color: '#84cc16',
        description: 'A playable, solid move.'
      };
    }

    if (delta >= -150) {
      return {
        type: 'INACCURACY',
        label: 'Inaccuracy',
        icon: '🟡',
        badgeClass: 'badge-inaccuracy',
        color: '#eab308',
        description: 'A slight slip that gives up a fraction of your advantage.'
      };
    }

    if (delta >= -280) {
      return {
        type: 'MISTAKE',
        label: 'Mistake',
        icon: '🟠',
        badgeClass: 'badge-mistake',
        color: '#f97316',
        description: 'A clear tactical or strategic mistake that shifts momentum.'
      };
    }

    // Critical blunders
    return {
      type: 'BLUNDER',
      label: 'Blunder',
      icon: '🔴',
      badgeClass: 'badge-blunder',
      color: '#ef4444',
      description: 'A critical blunder that seriously harms your position or loses material.'
    };
  }

  /**
   * Plain English tactical & strategic diagnostics
   */
  diagnoseBlunder(fenBefore, fenAfter, move, bestMove, classificationType) {
    const gameBefore = new Chess(fenBefore);
    const gameAfter = new Chess(fenAfter);

    const pieceNames = {
      p: 'Pawn',
      n: 'Knight',
      b: 'Bishop',
      r: 'Rook',
      q: 'Queen',
      k: 'King'
    };

    const movedPieceName = pieceNames[move.piece] || 'Piece';
    const playedMoveSan = move.san;
    const bestMoveSan = bestMove ? (bestMove.san || `${bestMove.from}-${bestMove.to}`) : 'N/A';

    let whatWentWrong = '';
    let whyAlternativeBetter = '';
    let tacticalPattern = '';
    let actionableTip = '';

    // Check 1: Did the player hang a piece (leave it undefended or move into attack)?
    const isEnPrise = this.checkIfSquareAttacked(gameAfter, move.to, move.color);
    
    // Check 2: Was a friendly piece left hanging elsewhere by moving this defender?
    const abandonedPieces = this.findHangingPieces(gameAfter, move.color);

    // Check 3: Allowed checkmate or check
    const allowsCheck = gameAfter.in_check();

    // Check 4: Opening development violation (early moves)
    const isEarlyGame = gameBefore.history().length < 14;

    if (allowsCheck && classificationType === 'BLUNDER') {
      whatWentWrong = `Playing ${playedMoveSan} exposed your King to an immediate check or dangerous attacking battery.`;
      whyAlternativeBetter = bestMove ? `Playing ${bestMoveSan} maintains a solid defensive shield and prevents opponent pieces from infiltrating.` : '';
      tacticalPattern = 'Exposed King & Unsafe Check';
      actionableTip = 'King safety takes top priority. Before moving, check if your opponent has forcing checks against your king.';
    } else if (isEnPrise) {
      whatWentWrong = `Your ${movedPieceName} moved to ${move.to}, where it is unprotected or under-defended and can be captured for free.`;
      whyAlternativeBetter = bestMove ? `Instead, ${bestMoveSan} keeps your pieces coordinated and maintains tactical stability.` : '';
      tacticalPattern = 'Hanging Piece (En Prise)';
      actionableTip = "Remember the LPDO rule: 'Loose Pieces Drop Off'. Always verify that the square you are moving to has more defenders than attackers.";
    } else if (abandonedPieces.length > 0) {
      const p = abandonedPieces[0];
      whatWentWrong = `By moving your ${movedPieceName} away, your ${pieceNames[p.type]} on ${p.square} was left undefended and vulnerable to capture.`;
      whyAlternativeBetter = bestMove ? `Playing ${bestMoveSan} would have preserved defensive coverage of key pieces.` : '';
      tacticalPattern = 'Removing the Guard (Overburdened Defender)';
      actionableTip = 'When moving a piece that was guarding another friendly unit, ensure the remaining piece is safe or protected by another piece.';
    } else if (isEarlyGame && move.piece === 'q' && classificationType === 'MISTAKE') {
      whatWentWrong = `Bringing the Queen out early with ${playedMoveSan} allowed the opponent to develop minor pieces while gaining tempos by attacking her.`;
      whyAlternativeBetter = bestMove ? `Developing a minor piece with ${bestMoveSan} or preparing castling is far more principled.` : '';
      tacticalPattern = 'Premature Queen Attack';
      actionableTip = "Don't bring your queen out too early in the opening. Develop knights and bishops first, and castle your king to safety.";
    } else if (isEarlyGame && ['BLUNDER', 'MISTAKE'].includes(classificationType) && !gameBefore.has_castled && move.piece !== 'k') {
      whatWentWrong = `Delayed development and kept your King stranded in the center of the board where lines can be opened quickly.`;
      whyAlternativeBetter = bestMove ? `Playing ${bestMoveSan} accelerates piece coordination or castles the king.` : '';
      tacticalPattern = 'Delayed King Castling';
      actionableTip = 'Strive to castle your king within the first 10 moves before launching central or flank attacks.';
    } else {
      // General tactical/positional mistake
      whatWentWrong = `Playing ${playedMoveSan} gave up valuable board control or missed a stronger tactical continuation.`;
      whyAlternativeBetter = bestMove ? `The engine prefers ${bestMoveSan}, which exerts immediate pressure and maximizes piece activity.` : '';
      tacticalPattern = 'Loss of Initiative / Suboptimal Plan';
      actionableTip = "Before committing to a move, scan for 'Checks, Captures, and Threats' (CCT) for both you and your opponent.";
    }

    return {
      playedMove: playedMoveSan,
      bestMove: bestMoveSan,
      bestMoveObj: bestMove,
      whatWentWrong: whatWentWrong,
      whyAlternativeBetter: whyAlternativeBetter,
      tacticalPattern: tacticalPattern,
      actionableTip: actionableTip
    };
  }

  /**
   * Helper: Check if a square is attacked by opponent
   */
  checkIfSquareAttacked(game, square, friendlyColor) {
    const opponentColor = friendlyColor === 'w' ? 'b' : 'w';
    const moves = game.moves({ verbose: true });
    // If it's opponent's turn, see if they can capture on that square
    if (game.turn() === opponentColor) {
      return moves.some(m => m.to === square && m.captured);
    }
    return false;
  }

  /**
   * Helper: Find any undefended friendly pieces
   */
  findHangingPieces(game, friendlyColor) {
    const opponentColor = friendlyColor === 'w' ? 'b' : 'w';
    const board = game.board();
    const hanging = [];

    if (game.turn() !== opponentColor) return hanging;

    const opponentMoves = game.moves({ verbose: true });
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece && piece.color === friendlyColor && piece.type !== 'k') {
          const square = String.fromCharCode(97 + c) + (8 - r);
          const isAttacked = opponentMoves.some(m => m.to === square && m.captured);
          if (isAttacked) {
            hanging.push({ type: piece.type, square: square });
          }
        }
      }
    }
    return hanging;
  }

  /**
   * Compute performance statistics & accuracy score (CAPS formula)
   */
  computeSummary(moves, playerColor) {
    const humanMoves = moves.filter(m => m.isHuman);
    const aiMoves = moves.filter(m => !m.isHuman);

    const calcAccuracy = (moveList) => {
      if (!moveList.length) return 0;
      let totalAcc = 0;
      for (const m of moveList) {
        const d = m.delta;
        // Exponential model similar to Lichess / Chess.com CAPS
        let acc = 100 * Math.exp(-0.004 * Math.max(0, -d));
        if (m.classification.type === 'BEST' || m.classification.type === 'BRILLIANT') acc = 100;
        totalAcc += Math.min(100, Math.max(0, acc));
      }
      return Math.round(totalAcc / moveList.length);
    };

    const countByClass = (moveList) => {
      const counts = {
        BRILLIANT: 0,
        BEST: 0,
        EXCELLENT: 0,
        GOOD: 0,
        INACCURACY: 0,
        MISTAKE: 0,
        BLUNDER: 0
      };
      for (const m of moveList) {
        if (counts[m.classification.type] !== undefined) {
          counts[m.classification.type]++;
        }
      }
      return counts;
    };

    const humanCounts = countByClass(humanMoves);
    const aiCounts = countByClass(aiMoves);

    // Identify primary human weakness
    let primaryWeakness = 'Balanced play with minor tactical slips';
    let studyFocus = 'Tactical puzzles and board vision';

    if (humanCounts.BLUNDER >= 2) {
      primaryWeakness = 'Hanging Pieces & Severe Tactical Oversights';
      studyFocus = 'Practice tactical motifs (pins, forks, loose pieces) and calculate checks before every move.';
    } else if (humanCounts.MISTAKE >= 3) {
      primaryWeakness = 'Middlegame Inaccuracies & Plan Execution';
      studyFocus = 'Focus on piece coordination and maintaining central control.';
    } else if (humanCounts.INACCURACY >= 4) {
      primaryWeakness = 'Subtle Positional Drift';
      studyFocus = 'Work on active piece placement, avoiding passive defensive squares.';
    } else if (humanMoves.length > 5 && humanCounts.BLUNDER === 0 && humanCounts.MISTAKE === 0) {
      primaryWeakness = 'Masterful precision! Very few identifiable flaws.';
      studyFocus = 'Challenge a higher engine difficulty to test complex endgame and calculation skills.';
    }

    return {
      humanAccuracy: calcAccuracy(humanMoves),
      aiAccuracy: calcAccuracy(aiMoves),
      humanCounts: humanCounts,
      aiCounts: aiCounts,
      totalHumanMoves: humanMoves.length,
      primaryWeakness: primaryWeakness,
      studyFocus: studyFocus
    };
  }
}

window.ChessCoach = ChessCoach;
