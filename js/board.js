/**
 * Chessboard UI Component
 * Handles rendering, SVG pieces, drag-and-drop, legal move highlights,
 * SVG arrows for blunder analysis, and captured pieces display.
 */

class ChessBoardUI {
  constructor(containerId, options = {}) {
    this.container = document.getElementById(containerId);
    this.options = Object.assign({
      orientation: 'w', // 'w' or 'b'
      theme: 'emerald', // 'emerald', 'slate', 'walnut', 'neon'
      onMove: null, // callback (source, target, promotion)
      interactive: true
    }, options);

    this.selectedSquare = null;
    this.legalMovesForSelected = [];
    this.draggedSquare = null;
    this.lastMove = null;
    this.checkedKingSquare = null;
    this.arrows = []; // [{ from, to, color, opacity }]
    this.game = null; // reference to chess.js instance

    this.initDOM();
  }

  setGame(game) {
    this.game = game;
  }

  initDOM() {
    this.container.innerHTML = '';
    this.container.className = `chess-board-wrapper theme-${this.options.theme}`;

    // Main board grid
    this.boardEl = document.createElement('div');
    this.boardEl.className = 'chess-board-grid';

    // SVG overlay for arrows
    this.svgOverlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svgOverlay.setAttribute('class', 'chess-arrow-overlay');
    this.svgOverlay.setAttribute('viewBox', '0 0 800 800');

    // Marker defs for arrow heads
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    defs.innerHTML = `
      <marker id="arrowhead-best" markerWidth="6" markerHeight="6" refX="4" refY="3" orient="auto">
        <path d="M 0 0 L 6 3 L 0 6 z" fill="#10b981" />
      </marker>
      <marker id="arrowhead-blunder" markerWidth="6" markerHeight="6" refX="4" refY="3" orient="auto">
        <path d="M 0 0 L 6 3 L 0 6 z" fill="#ef4444" />
      </marker>
      <marker id="arrowhead-alt" markerWidth="6" markerHeight="6" refX="4" refY="3" orient="auto">
        <path d="M 0 0 L 6 3 L 0 6 z" fill="#3b82f6" />
      </marker>
    `;
    this.svgOverlay.appendChild(defs);

    this.container.appendChild(this.boardEl);
    this.container.appendChild(this.svgOverlay);

    this.render();
  }

  setOrientation(color) {
    this.options.orientation = color;
    this.render();
    this.renderArrows();
  }

  setTheme(themeName) {
    this.options.theme = themeName;
    this.container.className = `chess-board-wrapper theme-${themeName}`;
  }

  render() {
    this.boardEl.innerHTML = '';
    if (!this.game) return;

    const board = this.game.board();
    const isFlipped = this.options.orientation === 'b';

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const row = isFlipped ? 7 - r : r;
        const col = isFlipped ? 7 - c : c;
        const square = String.fromCharCode(97 + col) + (8 - row);
        const isLight = (row + col) % 2 === 0;

        const sqEl = document.createElement('div');
        sqEl.className = `board-square ${isLight ? 'light' : 'dark'}`;
        sqEl.dataset.square = square;

        // Coordinate labels
        if (c === 0) {
          const rankLabel = document.createElement('span');
          rankLabel.className = 'coord coord-rank';
          rankLabel.textContent = (8 - row);
          sqEl.appendChild(rankLabel);
        }
        if (r === 7) {
          const fileLabel = document.createElement('span');
          fileLabel.className = 'coord coord-file';
          fileLabel.textContent = String.fromCharCode(97 + col);
          sqEl.appendChild(fileLabel);
        }

        // Highlight last move
        if (this.lastMove && (square === this.lastMove.from || square === this.lastMove.to)) {
          sqEl.classList.add('last-move-highlight');
        }

        // Highlight selected
        if (this.selectedSquare === square) {
          sqEl.classList.add('selected-highlight');
        }

        // Check highlight
        if (this.checkedKingSquare === square) {
          sqEl.classList.add('in-check-highlight');
        }

        // Legal move indicators
        const isLegal = this.legalMovesForSelected.find(m => m.to === square);
        if (isLegal) {
          const indicator = document.createElement('div');
          indicator.className = isLegal.captured ? 'move-target-ring' : 'move-target-dot';
          sqEl.appendChild(indicator);
        }

        // Piece rendering
        const piece = board[row][col];
        if (piece) {
          const pieceKey = `${piece.color}${piece.type.toUpperCase()}`;
          const pieceEl = document.createElement('div');
          pieceEl.className = `chess-piece ${piece.color === 'w' ? 'white-piece' : 'black-piece'}`;
          pieceEl.dataset.piece = pieceKey;
          pieceEl.dataset.square = square;

          // Inline SVG
          if (window.CHESS_PIECES_SVG && window.CHESS_PIECES_SVG[pieceKey]) {
            pieceEl.innerHTML = window.CHESS_PIECES_SVG[pieceKey];
          } else {
            pieceEl.innerHTML = `<img src="assets/pieces/${pieceKey}.svg" alt="${pieceKey}">`;
          }

          if (this.options.interactive) {
            pieceEl.draggable = true;
            this.bindDragEvents(pieceEl, square);
          }

          sqEl.appendChild(pieceEl);
        }

        // Square click
        if (this.options.interactive) {
          sqEl.addEventListener('click', (e) => this.handleSquareClick(square, e));
          this.bindDropEvents(sqEl, square);
        }

        this.boardEl.appendChild(sqEl);
      }
    }

    this.renderArrows();
  }

  handleSquareClick(square, event) {
    if (!this.options.interactive || !this.game) return;

    // If already selected and clicking another square
    if (this.selectedSquare) {
      if (this.selectedSquare === square) {
        // Deselect
        this.selectedSquare = null;
        this.legalMovesForSelected = [];
        this.render();
        return;
      }

      // Check if clicked square is a valid legal move destination
      const validMove = this.legalMovesForSelected.find(m => m.to === square);
      if (validMove) {
        this.executeMove(this.selectedSquare, square);
        this.selectedSquare = null;
        this.legalMovesForSelected = [];
        return;
      }
    }

    // Otherwise select square if it has a friendly piece
    const piece = this.game.get(square);
    if (piece && piece.color === this.game.turn()) {
      this.selectedSquare = square;
      this.legalMovesForSelected = this.game.moves({ square: square, verbose: true });
      this.render();
    } else {
      this.selectedSquare = null;
      this.legalMovesForSelected = [];
      this.render();
    }
  }

  bindDragEvents(pieceEl, square) {
    pieceEl.addEventListener('dragstart', (e) => {
      const piece = this.game.get(square);
      if (!piece || piece.color !== this.game.turn()) {
        e.preventDefault();
        return;
      }
      this.draggedSquare = square;
      this.selectedSquare = square;
      this.legalMovesForSelected = this.game.moves({ square: square, verbose: true });
      this.render();
      e.dataTransfer.setData('text/plain', square);
      e.dataTransfer.effectAllowed = 'move';
    });

    pieceEl.addEventListener('dragend', () => {
      this.draggedSquare = null;
    });
  }

  bindDropEvents(squareEl, square) {
    squareEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    });

    squareEl.addEventListener('drop', (e) => {
      e.preventDefault();
      const fromSquare = e.dataTransfer.getData('text/plain') || this.draggedSquare;
      if (fromSquare && fromSquare !== square) {
        const validMove = this.legalMovesForSelected.find(m => m.to === square);
        if (validMove) {
          this.executeMove(fromSquare, square);
        }
      }
      this.draggedSquare = null;
      this.selectedSquare = null;
      this.legalMovesForSelected = [];
      this.render();
    });
  }

  executeMove(from, to) {
    const piece = this.game.get(from);
    // Pawn promotion detection
    const isPawn = piece && piece.type === 'p';
    const isPromotionRank = (piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1');

    if (isPawn && isPromotionRank) {
      this.showPromotionDialog(piece.color, (promotedPiece) => {
        if (this.options.onMove) {
          this.options.onMove(from, to, promotedPiece);
        }
      });
    } else {
      if (this.options.onMove) {
        this.options.onMove(from, to, null);
      }
    }
  }

  showPromotionDialog(color, callback) {
    const modal = document.getElementById('promotion-modal');
    const container = document.getElementById('promotion-choices');
    if (!modal || !container) {
      callback('q');
      return;
    }

    container.innerHTML = '';
    const pieces = ['q', 'r', 'b', 'n'];
    pieces.forEach(p => {
      const btn = document.createElement('button');
      btn.className = 'promotion-btn';
      const key = `${color}${p.toUpperCase()}`;
      if (window.CHESS_PIECES_SVG && window.CHESS_PIECES_SVG[key]) {
        btn.innerHTML = window.CHESS_PIECES_SVG[key];
      } else {
        btn.innerHTML = `<img src="assets/pieces/${key}.svg">`;
      }
      btn.onclick = () => {
        modal.classList.add('hidden');
        callback(p);
      };
      container.appendChild(btn);
    });

    modal.classList.remove('hidden');
  }

  setLastMove(move) {
    this.lastMove = move;
    this.updateCheckState();
    this.render();
  }

  updateCheckState() {
    this.checkedKingSquare = null;
    if (this.game && this.game.in_check()) {
      const turn = this.game.turn();
      const board = this.game.board();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const piece = board[r][c];
          if (piece && piece.type === 'k' && piece.color === turn) {
            this.checkedKingSquare = String.fromCharCode(97 + c) + (8 - r);
            break;
          }
        }
      }
    }
  }

  clearHighlights() {
    this.selectedSquare = null;
    this.legalMovesForSelected = [];
    this.render();
  }

  // Visual SVG Arrows for Blunder Analysis & Coach recommendations
  clearArrows() {
    this.arrows = [];
    this.renderArrows();
  }

  addArrow(from, to, type = 'best') {
    this.arrows.push({ from, to, type });
    this.renderArrows();
  }

  renderArrows() {
    if (!this.svgOverlay) return;

    // Clear existing paths (keep defs)
    const defs = this.svgOverlay.querySelector('defs');
    this.svgOverlay.innerHTML = '';
    if (defs) this.svgOverlay.appendChild(defs);

    if (!this.arrows.length) return;

    const isFlipped = this.options.orientation === 'b';
    const squareToCoords = (sq) => {
      const col = sq.charCodeAt(0) - 97;
      const row = 8 - parseInt(sq[1]);
      const x = (isFlipped ? 7 - col : col) * 100 + 50;
      const y = (isFlipped ? 7 - row : row) * 100 + 50;
      return { x, y };
    };

    for (const arrow of this.arrows) {
      const start = squareToCoords(arrow.from);
      const end = squareToCoords(arrow.to);

      // Shorten the end a bit so the arrow head sits cleanly on the square center
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0) continue;

      const shorten = 26;
      const targetX = end.x - (dx / dist) * shorten;
      const targetY = end.y - (dy / dist) * shorten;

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M ${start.x} ${start.y} L ${targetX} ${targetY}`);

      if (arrow.type === 'blunder') {
        path.setAttribute('stroke', '#ef4444');
        path.setAttribute('stroke-width', '16');
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('opacity', '0.85');
        path.setAttribute('marker-end', 'url(#arrowhead-blunder)');
      } else if (arrow.type === 'best') {
        path.setAttribute('stroke', '#10b981');
        path.setAttribute('stroke-width', '18');
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('opacity', '0.9');
        path.setAttribute('marker-end', 'url(#arrowhead-best)');
      } else {
        path.setAttribute('stroke', '#3b82f6');
        path.setAttribute('stroke-width', '16');
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('opacity', '0.85');
        path.setAttribute('marker-end', 'url(#arrowhead-alt)');
      }

      this.svgOverlay.appendChild(path);
    }
  }
}

window.ChessBoardUI = ChessBoardUI;
