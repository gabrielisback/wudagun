class WuDaGunChess {
    constructor() {
        this.canvas = document.getElementById('game-board');
        this.ctx = this.canvas.getContext('2d');
        this.cellSize = 100;
        this.padding = 50;
        this.boardSize = 5;

        this.pieces = [];
        this.capturedBlack = [];
        this.capturedWhite = [];
        this.currentPlayer = 'black';
        this.gamePhase = 'placement';
        this.selectedPiece = null;
        this.placedCount = { black: 0, white: 0 };
        this.totalPieces = { black: 13, white: 12 };
        this.pendingCaptures = [];
        this.gameOver = false;
        this.history = [];
        this.lastMove = null;

        this.init();
    }

    init() {
        this.resizeCanvas();
        this.bindEvents();
        this.resetGame();
        this.draw();
    }

    resizeCanvas() {
        const container = this.canvas.parentElement;
        const maxSize = Math.min(container.clientWidth - 40, 500);
        this.canvas.width = maxSize;
        this.canvas.height = maxSize;
        this.cellSize = (maxSize - 2 * this.padding) / (this.boardSize - 1);
    }

    bindEvents() {
        this.canvas.addEventListener('click', (e) => this.handleClick(e));
        window.addEventListener('resize', () => {
            this.resizeCanvas();
            this.draw();
        });

        document.getElementById('btn-new-game').addEventListener('click', () => this.resetGame());
        document.getElementById('btn-play-again').addEventListener('click', () => this.resetGame());
        document.getElementById('btn-rules').addEventListener('click', () => this.showRules());
        document.getElementById('btn-close-rules').addEventListener('click', () => this.hideRules());
        document.getElementById('btn-undo').addEventListener('click', () => this.undo());

        document.getElementById('rules-modal').addEventListener('click', (e) => {
            if (e.target.id === 'rules-modal') this.hideRules();
        });
        document.getElementById('game-over-modal').addEventListener('click', (e) => {
            if (e.target.id === 'game-over-modal') this.hideGameOver();
        });
    }

    resetGame() {
        this.pieces = [];
        this.capturedBlack = [];
        this.capturedWhite = [];
        this.currentPlayer = 'black';
        this.gamePhase = 'placement';
        this.selectedPiece = null;
        this.placedCount = { black: 0, white: 0 };
        this.pendingCaptures = [];
        this.gameOver = false;
        this.history = [];
        this.lastMove = null;

        this.updateUI();
        this.draw();
        this.hideGameOver();
        this.updateCapturedDisplay();
    }

    getPoint(x, y) {
        return {
            x: this.padding + x * this.cellSize,
            y: this.padding + y * this.cellSize
        };
    }

    getGridPoint(canvasX, canvasY) {
        const rect = this.canvas.getBoundingClientRect();
        const x = canvasX - rect.left;
        const y = canvasY - rect.top;

        for (let row = 0; row < this.boardSize; row++) {
            for (let col = 0; col < this.boardSize; col++) {
                const point = this.getPoint(col, row);
                const dist = Math.sqrt((x - point.x) ** 2 + (y - point.y) ** 2);
                if (dist < this.cellSize * 0.4) {
                    return { x: col, y: row };
                }
            }
        }
        return null;
    }

    getPieceAt(x, y, includePending = false) {
        return this.pieces.find(p => p.x === x && p.y === y && (includePending || !p.pendingCapture));
    }

    isValidPlacement(x, y) {
        return !this.getPieceAt(x, y, true);
    }

    isValidMove(fromX, fromY, toX, toY) {
        const dx = Math.abs(toX - fromX);
        const dy = Math.abs(toY - fromY);

        if (dx + dy !== 1) return false;

        if (this.getPieceAt(toX, toY)) return false;

        return true;
    }

    getAdjacentPoints(x, y) {
        const adjacent = [];
        const directions = [[0, 1], [0, -1], [1, 0], [-1, 0]];

        for (const [dx, dy] of directions) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && nx < this.boardSize && ny >= 0 && ny < this.boardSize) {
                adjacent.push({ x: nx, y: ny });
            }
        }
        return adjacent;
    }

    canCaptureAt(x, y, attackerColor) {
        const piece = this.getPieceAt(x, y);
        if (!piece) return false;
        if (piece.color === attackerColor) return false;

        const opponentColor = attackerColor === 'black' ? 'white' : 'black';
        const opponentFormations = this.getAllFormations(opponentColor);

        const isInFormation = opponentFormations.some(f =>
            f.pieces.some(p => p.x === x && p.y === y)
        );

        if (isInFormation) {
            const opponentPieces = this.pieces.filter(p => p.color === opponentColor && !p.pendingCapture);
            const allPiecesInFormations = opponentPieces.every(p =>
                opponentFormations.some(f =>
                    f.pieces.some(fp => fp.x === p.x && fp.y === p.y)
                )
            );

            if (!allPiecesInFormations) {
                return false;
            }
        }

        return true;
    }

    saveState() {
        this.history.push({
            pieces: JSON.parse(JSON.stringify(this.pieces)),
            capturedBlack: [...this.capturedBlack],
            capturedWhite: [...this.capturedWhite],
            currentPlayer: this.currentPlayer,
            gamePhase: this.gamePhase,
            placedCount: { ...this.placedCount },
            pendingCaptures: [...this.pendingCaptures],
            gameOver: this.gameOver
        });

        if (this.history.length > 10) {
            this.history.shift();
        }

        document.getElementById('btn-undo').disabled = this.history.length === 0;
    }

    undo() {
        if (this.history.length === 0 || this.gameOver) return;

        const state = this.history.pop();
        this.pieces = state.pieces;
        this.capturedBlack = state.capturedBlack;
        this.capturedWhite = state.capturedWhite;
        this.currentPlayer = state.currentPlayer;
        this.gamePhase = state.gamePhase;
        this.placedCount = state.placedCount;
        this.pendingCaptures = state.pendingCaptures;
        this.gameOver = state.gameOver;
        this.selectedPiece = null;

        this.updateUI();
        this.draw();
        this.updateCapturedDisplay();

        document.getElementById('btn-undo').disabled = this.history.length === 0;
    }

    handleClick(e) {
        if (this.gameOver) return;

        const gridPoint = this.getGridPoint(e.clientX, e.clientY);
        if (!gridPoint) return;

        const { x, y } = gridPoint;

        if (this.gamePhase === 'placement') {
            this.handlePlacement(x, y);
        } else if (this.gamePhase === 'forced') {
            this.handleForcedRemoval(x, y);
        } else if (this.gamePhase === 'movement') {
            this.handleMovement(x, y);
        }
    }

    handlePlacement(x, y) {
        if (this.pendingCaptures.length > 0) {
            const captureInfo = this.pendingCaptures[0];
            if (this.canCaptureAt(x, y, captureInfo.color)) {
                this.executeCapture(x, y, captureInfo.color, true);
            } else {
                this.showMessage('请选择可吃的对方棋子');
            }
            return;
        }

        if (!this.isValidPlacement(x, y)) {
            this.showMessage('该位置已有棋子');
            return;
        }

        this.saveState();

        const piece = {
            x,
            y,
            color: this.currentPlayer,
            pendingCapture: false
        };
        this.pieces.push(piece);
        this.placedCount[this.currentPlayer]++;

        const formations = this.checkFormations(x, y, this.currentPlayer);
        if (formations.length > 0) {
            this.showMessage(`成项: ${formations.join(', ')}！请选择吃子`);
            this.pendingCaptures.push({
                x,
                y,
                color: this.currentPlayer,
                formations: formations
            });
        }

        this.switchTurn();
        this.checkPhaseTransition();
        this.updateUI();
        this.draw();
    }

    handleForcedRemoval(x, y) {
        const piece = this.getPieceAt(x, y);
        if (!piece || piece.color !== 'black') {
            this.showMessage('请选择黑方棋子移除');
            return;
        }

        this.saveState();

        this.capturedBlack.push(piece);
        this.pieces = this.pieces.filter(p => !(p.x === x && p.y === y));

        this.gamePhase = 'movement';
        this.currentPlayer = 'white';
        this.showMessage('');
        this.updateUI();
        this.draw();
        this.updateCapturedDisplay();
        this.checkWinCondition();
    }

    handleMovement(x, y) {
        if (this.pendingCaptures.length > 0) {
            const captureInfo = this.pendingCaptures[0];
            if (this.canCaptureAt(x, y, captureInfo.color)) {
                this.executeCapture(x, y, captureInfo.color, false);
            } else {
                this.showMessage('请选择可吃的对方棋子');
            }
            return;
        }

        const clickedPiece = this.getPieceAt(x, y);

        if (this.selectedPiece) {
            if (clickedPiece && clickedPiece.color === this.currentPlayer) {
                this.selectedPiece = clickedPiece;
                this.draw();
                return;
            }

            if (this.isValidMove(this.selectedPiece.x, this.selectedPiece.y, x, y)) {
                this.saveState();

                const oldX = this.selectedPiece.x;
                const oldY = this.selectedPiece.y;
                
                this.selectedPiece.x = x;
                this.selectedPiece.y = y;

                const formations = this.checkFormationsWithLastMoveRule(x, y, this.currentPlayer, oldX, oldY);
                if (formations.length > 0) {
                    this.showMessage(`成项: ${formations.join(', ')}！请吃子`);
                    this.pendingCaptures.push({
                        x,
                        y,
                        color: this.currentPlayer,
                        formations: formations
                    });
                    this.selectedPiece = null;
                    this.draw();
                    return;
                }

                this.selectedPiece = null;
                this.lastMove = { fromX: oldX, fromY: oldY, toX: x, toY: y, color: this.currentPlayer };
                this.switchTurn();
                this.checkWinCondition();
                this.updateUI();
                this.draw();
            } else {
                this.showMessage('无效的移动');
            }
        } else {
            if (clickedPiece && clickedPiece.color === this.currentPlayer) {
                this.selectedPiece = clickedPiece;
                this.draw();
            } else if (clickedPiece) {
                this.showMessage('当前是' + (this.currentPlayer === 'black' ? '黑方' : '白方') + '回合');
            }
        }
    }

    executeCapture(x, y, attackerColor, isPlacementPhase) {
        const piece = this.getPieceAt(x, y);
        if (!piece) return false;

        this.saveState();

        if (isPlacementPhase) {
            piece.pendingCapture = true;
            if (piece.color === 'black') {
                this.capturedBlack.push({ ...piece });
            } else {
                this.capturedWhite.push({ ...piece });
            }
        } else {
            if (piece.color === 'black') {
                this.capturedBlack.push(piece);
            } else {
                this.capturedWhite.push(piece);
            }
            this.pieces = this.pieces.filter(p => !(p.x === x && p.y === y));
        }

        this.pendingCaptures.shift();

        this.showMessage('');
        this.updateUI();
        this.draw();
        this.updateCapturedDisplay();

        if (!isPlacementPhase) {
            this.switchTurn();
            this.checkWinCondition();
        }

        return true;
    }

    switchTurn() {
        this.currentPlayer = this.currentPlayer === 'black' ? 'white' : 'black';
    }

    checkPhaseTransition() {
        const totalPlaced = this.placedCount.black + this.placedCount.white;
        const maxPieces = this.totalPieces.black + this.totalPieces.white;

        if (totalPlaced >= maxPieces) {
            if (this.pendingCaptures.length > 0) {
                this.showMessage('请先处理成项吃子');
            } else {
                this.removePendingCaptures();

                const canBlackMove = this.canPlayerMove('black');
                const canWhiteMove = this.canPlayerMove('white');

                if (!canBlackMove || !canWhiteMove) {
                    this.gamePhase = 'forced';
                    this.currentPlayer = 'white';
                    this.showMessage('逼子阶段：白方请选择一枚黑子移除');
                } else {
                    this.gamePhase = 'movement';
                    this.currentPlayer = 'white';
                    this.showMessage('走子阶段：白方先行');
                }
            }
        }
    }

    checkFormationsWithLastMoveRule(x, y, color, fromX, fromY) {
        if (this.lastMove && this.lastMove.color === color) {
            if (this.lastMove.toX === fromX && this.lastMove.toY === fromY &&
                this.lastMove.fromX === x && this.lastMove.fromY === y) {
                return [];
            }
        }
        return this.checkFormations(x, y, color);
    }

    removePendingCaptures() {
        this.pieces = this.pieces.filter(p => !p.pendingCapture);
    }

    checkFormations(x, y, color) {
        const formations = [];
        const directions = [
            { name: 'horizontal', dx: 1, dy: 0 },
            { name: 'vertical', dx: 0, dy: 1 },
            { name: 'diagonal1', dx: 1, dy: 1 },
            { name: 'diagonal2', dx: 1, dy: -1 }
        ];

        for (const dir of directions) {
            const line = this.getLine(x, y, dir.dx, dir.dy, color);

            if (dir.name === 'diagonal1' && line.length === 5) {
                const isCornerToCorner = this.isCornerToCorner(line);
                if (isCornerToCorner) {
                    formations.push('通天');
                }
            }

            if ((dir.name === 'horizontal' || dir.name === 'vertical') && line.length === 5) {
                formations.push('大棍');
            }

            if (dir.name.startsWith('diagonal')) {
                if (line.length === 4 && this.isEdgeToEdge(line)) {
                    formations.push('四斜');
                }
                if (line.length === 3 && this.isEdgeToEdge(line)) {
                    formations.push('三斜');
                }
            }
        }

        const smallSquare = this.checkSmallSquare(x, y, color);
        if (smallSquare) {
            formations.push('小方');
        }

        return formations;
    }

    getLine(x, y, dx, dy, color) {
        const line = [{ x, y }];

        for (let i = 1; i < this.boardSize; i++) {
            const nx = x + dx * i;
            const ny = y + dy * i;
            if (nx >= 0 && nx < this.boardSize && ny >= 0 && ny < this.boardSize) {
                const piece = this.getPieceAt(nx, ny);
                if (piece && piece.color === color && !piece.pendingCapture) {
                    line.push({ x: nx, y: ny });
                } else {
                    break;
                }
            } else {
                break;
            }
        }

        for (let i = 1; i < this.boardSize; i++) {
            const nx = x - dx * i;
            const ny = y - dy * i;
            if (nx >= 0 && nx < this.boardSize && ny >= 0 && ny < this.boardSize) {
                const piece = this.getPieceAt(nx, ny);
                if (piece && piece.color === color && !piece.pendingCapture) {
                    line.unshift({ x: nx, y: ny });
                } else {
                    break;
                }
            } else {
                break;
            }
        }

        return line;
    }

    isCornerToCorner(line) {
        if (line.length !== 5) return false;

        const corners = [
            { x: 0, y: 0 }, { x: 4, y: 0 },
            { x: 0, y: 4 }, { x: 4, y: 4 }
        ];

        const start = line[0];
        const end = line[line.length - 1];

        const startIsCorner = corners.some(c => c.x === start.x && c.y === start.y);
        const endIsCorner = corners.some(c => c.x === end.x && c.y === end.y);

        return startIsCorner && endIsCorner;
    }

    isEdgeToEdge(line) {
        if (line.length < 2) return false;

        const start = line[0];
        const end = line[line.length - 1];

        const startOnEdge = start.x === 0 || start.x === 4 || start.y === 0 || start.y === 4;
        const endOnEdge = end.x === 0 || end.x === 4 || end.y === 0 || end.y === 4;

        return startOnEdge && endOnEdge;
    }

    checkSmallSquare(x, y, color) {
        const squares = [
            [{ x: x, y: y }, { x: x + 1, y: y }, { x: x, y: y + 1 }, { x: x + 1, y: y + 1 }],
            [{ x: x - 1, y: y }, { x: x, y: y }, { x: x - 1, y: y + 1 }, { x: x, y: y + 1 }],
            [{ x: x, y: y - 1 }, { x: x + 1, y: y - 1 }, { x: x, y: y }, { x: x + 1, y: y }],
            [{ x: x - 1, y: y - 1 }, { x: x, y: y - 1 }, { x: x - 1, y: y }, { x: x, y: y }]
        ];

        for (const square of squares) {
            if (square.every(p =>
                p.x >= 0 && p.x < this.boardSize &&
                p.y >= 0 && p.y < this.boardSize &&
                this.getPieceAt(p.x, p.y)?.color === color
            )) {
                return true;
            }
        }

        return false;
    }

    getAllFormations(color) {
        const formations = [];
        const checked = new Set();

        for (const piece of this.pieces) {
            if (piece.color !== color) continue;

            const key = `${piece.x},${piece.y}`;
            if (checked.has(key)) continue;

            const pieceFormations = this.checkFormations(piece.x, piece.y, color);

            for (const formationName of pieceFormations) {
                const line = this.getFormationPieces(piece.x, piece.y, color, formationName);
                formations.push({
                    name: formationName,
                    pieces: line
                });
                line.forEach(p => checked.add(`${p.x},${p.y}`));
            }
        }

        return formations;
    }

    getFormationPieces(x, y, color, formationName) {
        if (formationName === '小方') {
            return this.getSmallSquarePieces(x, y, color);
        }

        const directions = [
            { name: 'horizontal', dx: 1, dy: 0 },
            { name: 'vertical', dx: 0, dy: 1 },
            { name: 'diagonal1', dx: 1, dy: 1 },
            { name: 'diagonal2', dx: 1, dy: -1 }
        ];

        for (const dir of directions) {
            const line = this.getLine(x, y, dir.dx, dir.dy, color);

            if (formationName === '通天' && dir.name === 'diagonal1' && line.length === 5) {
                if (this.isCornerToCorner(line)) return line;
            }
            if (formationName === '大棍' && (dir.name === 'horizontal' || dir.name === 'vertical') && line.length === 5) {
                return line;
            }
            if (formationName === '四斜' && dir.name.startsWith('diagonal') && line.length === 4) {
                if (this.isEdgeToEdge(line)) return line;
            }
            if (formationName === '三斜' && dir.name.startsWith('diagonal') && line.length === 3) {
                if (this.isEdgeToEdge(line)) return line;
            }
        }

        return [{ x, y }];
    }

    getSmallSquarePieces(x, y, color) {
        const squares = [
            [{ x: x, y: y }, { x: x + 1, y: y }, { x: x, y: y + 1 }, { x: x + 1, y: y + 1 }],
            [{ x: x - 1, y: y }, { x: x, y: y }, { x: x - 1, y: y + 1 }, { x: x, y: y + 1 }],
            [{ x: x, y: y - 1 }, { x: x + 1, y: y - 1 }, { x: x, y: y }, { x: x + 1, y: y }],
            [{ x: x - 1, y: y - 1 }, { x: x, y: y - 1 }, { x: x - 1, y: y }, { x: x, y: y }]
        ];

        for (const square of squares) {
            if (square.every(p =>
                p.x >= 0 && p.x < this.boardSize &&
                p.y >= 0 && p.y < this.boardSize &&
                this.getPieceAt(p.x, p.y)?.color === color
            )) {
                return square;
            }
        }

        return [{ x, y }];
    }

    checkWinCondition() {
        const blackPieces = this.pieces.filter(p => p.color === 'black').length;
        const whitePieces = this.pieces.filter(p => p.color === 'white').length;

        if (blackPieces <= 2) {
            this.endGame('white', '黑方棋子不足，白方获胜！');
            return;
        }
        if (whitePieces <= 2) {
            this.endGame('black', '白方棋子不足，黑方获胜！');
            return;
        }

        if (this.gamePhase === 'movement') {
            const canBlackMove = this.canPlayerMove('black');
            const canWhiteMove = this.canPlayerMove('white');

            if (!canBlackMove && !canWhiteMove) {
                this.endGame('draw', '双方都无法移动，和棋！');
            } else if (!canBlackMove) {
                this.endGame('white', '黑方无法移动，白方获胜！');
            } else if (!canWhiteMove) {
                this.endGame('black', '白方无法移动，黑方获胜！');
            }
        }
    }

    canPlayerMove(color) {
        const playerPieces = this.pieces.filter(p => p.color === color);

        for (const piece of playerPieces) {
            const adjacent = this.getAdjacentPoints(piece.x, piece.y);
            for (const adj of adjacent) {
                if (!this.getPieceAt(adj.x, adj.y)) {
                    return true;
                }
            }
        }

        return false;
    }

    endGame(winner, message) {
        this.gameOver = true;
        const modal = document.getElementById('game-over-modal');
        const resultTitle = document.getElementById('game-result');
        const resultMessage = document.getElementById('game-result-message');

        if (winner === 'draw') {
            resultTitle.textContent = '和棋';
            resultTitle.style.color = '#666';
        } else if (winner === 'black') {
            resultTitle.textContent = '黑方获胜！';
            resultTitle.style.color = '#333';
        } else {
            resultTitle.textContent = '白方获胜！';
            resultTitle.style.color = '#666';
        }

        resultMessage.textContent = message;
        modal.classList.add('show');
    }

    showRules() {
        document.getElementById('rules-modal').classList.add('show');
    }

    hideRules() {
        document.getElementById('rules-modal').classList.remove('show');
    }

    hideGameOver() {
        document.getElementById('game-over-modal').classList.remove('show');
    }

    showMessage(msg) {
        document.getElementById('message').textContent = msg;
    }

    updateUI() {
        const blackCount = this.pieces.filter(p => p.color === 'black').length;
        const whiteCount = this.pieces.filter(p => p.color === 'white').length;

        document.getElementById('black-count').textContent = blackCount;
        document.getElementById('white-count').textContent = whiteCount;

        const phaseNames = {
            'placement': '放子阶段',
            'forced': '逼子阶段',
            'movement': '走子阶段'
        };
        document.getElementById('phase-indicator').textContent = phaseNames[this.gamePhase];
        document.getElementById('turn-indicator').textContent =
            (this.currentPlayer === 'black' ? '黑方' : '白方') + '回合';

        document.querySelector('.black-player').classList.toggle('active', this.currentPlayer === 'black');
        document.querySelector('.white-player').classList.toggle('active', this.currentPlayer === 'white');
    }

    updateCapturedDisplay() {
        const blackContainer = document.getElementById('captured-black');
        const whiteContainer = document.getElementById('captured-white');

        blackContainer.innerHTML = this.capturedBlack.map(() =>
            '<div class="captured-piece">🍃</div>'
        ).join('');

        whiteContainer.innerHTML = this.capturedWhite.map(() =>
            '<div class="captured-piece">🥜</div>'
        ).join('');
    }

    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        this.ctx.fillStyle = '#deb887';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        this.drawGrid();
        this.drawPieces();
        this.drawHighlights();
    }

    drawGrid() {
        this.ctx.strokeStyle = '#4a3728';
        this.ctx.lineWidth = 2;

        for (let i = 0; i < this.boardSize; i++) {
            const start = this.getPoint(0, i);
            const end = this.getPoint(this.boardSize - 1, i);

            this.ctx.beginPath();
            this.ctx.moveTo(start.x, start.y);
            this.ctx.lineTo(end.x, end.y);
            this.ctx.stroke();
        }

        for (let i = 0; i < this.boardSize; i++) {
            const start = this.getPoint(i, 0);
            const end = this.getPoint(i, this.boardSize - 1);

            this.ctx.beginPath();
            this.ctx.moveTo(start.x, start.y);
            this.ctx.lineTo(end.x, end.y);
            this.ctx.stroke();
        }

        this.ctx.fillStyle = '#4a3728';
        for (let row = 0; row < this.boardSize; row++) {
            for (let col = 0; col < this.boardSize; col++) {
                const point = this.getPoint(col, row);
                this.ctx.beginPath();
                this.ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
                this.ctx.fill();
            }
        }
    }

    drawPieces() {
        const pieceRadius = this.cellSize * 0.35;

        for (const piece of this.pieces) {
            const point = this.getPoint(piece.x, piece.y);

            if (piece.pendingCapture) {
                this.ctx.strokeStyle = '#c41e3a';
                this.ctx.lineWidth = 3;
                this.ctx.beginPath();
                this.ctx.arc(point.x, point.y, pieceRadius + 5, 0, Math.PI * 2);
                this.ctx.stroke();
            }

            // 绘制棋子背景圆形
            const gradient = this.ctx.createRadialGradient(
                point.x - pieceRadius * 0.3,
                point.y - pieceRadius * 0.3,
                0,
                point.x,
                point.y,
                pieceRadius
            );

            if (piece.color === 'black') {
                gradient.addColorStop(0, '#e8f5e9');
                gradient.addColorStop(1, '#c8e6c9');
            } else {
                gradient.addColorStop(0, '#fff8e1');
                gradient.addColorStop(1, '#ffecb3');
            }

            this.ctx.fillStyle = gradient;
            this.ctx.beginPath();
            this.ctx.arc(point.x, piece.y, pieceRadius, 0, Math.PI * 2);
            this.ctx.fill();

            this.ctx.strokeStyle = '#333';
            this.ctx.lineWidth = 1.5;
            this.ctx.stroke();

            // 绘制emoji
            this.ctx.font = `${pieceRadius * 1.5}px Arial`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            
            if (piece.color === 'black') {
                // 黑子使用树叶 🍃
                this.ctx.fillText('🍃', point.x, point.y + pieceRadius * 0.1);
            } else {
                // 白子使用花生 🥜
                this.ctx.fillText('🥜', point.x, point.y + pieceRadius * 0.1);
            }
        }
    }

    drawHighlights() {
        if (this.selectedPiece) {
            const point = this.getPoint(this.selectedPiece.x, this.selectedPiece.y);
            const radius = this.cellSize * 0.4;

            this.ctx.strokeStyle = '#ffc107';
            this.ctx.lineWidth = 4;
            this.ctx.beginPath();
            this.ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
            this.ctx.stroke();

            const adjacent = this.getAdjacentPoints(this.selectedPiece.x, this.selectedPiece.y);
            this.ctx.fillStyle = 'rgba(255, 193, 7, 0.3)';

            for (const adj of adjacent) {
                if (!this.getPieceAt(adj.x, adj.y)) {
                    const adjPoint = this.getPoint(adj.x, adj.y);
                    this.ctx.beginPath();
                    this.ctx.arc(adjPoint.x, adjPoint.y, this.cellSize * 0.15, 0, Math.PI * 2);
                    this.ctx.fill();
                }
            }
        }

        if (this.pendingCaptures.length > 0) {
            this.ctx.strokeStyle = '#c41e3a';
            this.ctx.lineWidth = 3;

            for (const capture of this.pendingCaptures) {
                const point = this.getPoint(capture.x, capture.y);
                this.ctx.beginPath();
                this.ctx.arc(point.x, point.y, this.cellSize * 0.45, 0, Math.PI * 2);
                this.ctx.stroke();
            }
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new WuDaGunChess();
});
