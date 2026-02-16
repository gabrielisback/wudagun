/**
 * 五大棍棋 - 在线对战游戏逻辑
 */

// 游戏状态
const gameState = {
    pieces: [],
    placedCount: { black: 0, white: 0 },
    selectedPiece: null,
    pendingCaptures: [],
    lastMove: null,
    history: [],
    gamePhase: 'placement',
    currentPlayer: 'black',
    myColor: null, // 'black' 或 'white'
    isMyTurn: false
};

// WebRTC 管理器
const webrtc = new WebRTCManager();

// Canvas 相关
let canvas, ctx;
const canvasWidth = 450;
const canvasHeight = 450;
const padding = 40;
const boardSize = 5;
let cellSize = 0;

// 初始化
function init() {
    // 检查 URL 参数
    const urlParams = new URLSearchParams(window.location.search);
    const roomData = urlParams.get('room');
    
    if (roomData) {
        // 从链接加入房间
        joinFromLink(roomData);
    }
    
    // 设置 WebRTC 回调
    setupWebRTCCallbacks();
}

// 设置 WebRTC 回调
function setupWebRTCCallbacks() {
    webrtc.onConnection(() => {
        console.log('连接成功');
        updateConnectionStatus('connected');
        startGame();
    });
    
    webrtc.onDisconnection(() => {
        console.log('连接断开');
        updateConnectionStatus('disconnected');
        showMessage('对方已断开连接');
    });
    
    webrtc.onMessage((message) => {
        handleRemoteMessage(message);
    });
}

// 显示创建房间界面
function showCreateRoom() {
    document.getElementById('mainMenu').classList.add('hidden');
    document.getElementById('createRoomPanel').classList.remove('hidden');
    
    createRoom();
}

// 创建房间
async function createRoom() {
    try {
        const roomInfo = await webrtc.createRoom();
        
        document.getElementById('roomId').textContent = roomInfo.roomId;
        
        // 生成分享链接
        const baseUrl = window.location.origin + window.location.pathname;
        const shareUrl = `${baseUrl}?room=${webrtc.serializeRoomInfo(roomInfo)}`;
        document.getElementById('shareLink').textContent = shareUrl;
        
        // 设置我的颜色
        gameState.myColor = 'black';
        updatePlayerInfo();
        
    } catch (error) {
        console.error('创建房间失败:', error);
        alert('创建房间失败，请检查浏览器是否支持 WebRTC');
        backToMenu();
    }
}

// 取消创建
function cancelCreate() {
    webrtc.close();
    backToMenu();
}

// 显示加入房间界面
function showJoinRoom() {
    document.getElementById('mainMenu').classList.add('hidden');
    document.getElementById('joinRoomPanel').classList.remove('hidden');
}

// 取消加入
function cancelJoin() {
    document.getElementById('joinRoomInput').value = '';
    backToMenu();
}

// 加入房间
async function joinRoom() {
    const roomId = document.getElementById('joinRoomId').value.trim();
    
    if (roomId.length !== 6) {
        alert('请输入6位房间号');
        return;
    }
    
    // 这里简化处理，实际应该通过信令服务器交换 SDP
    alert('功能开发中：需要通过链接加入房间');
}

// 从链接加入房间
async function joinFromLink(roomData) {
    const roomInfo = webrtc.deserializeRoomInfo(roomData);
    
    if (!roomInfo) {
        alert('房间链接无效');
        return;
    }
    
    try {
        // 显示创建房间界面（作为加入者）
        document.getElementById('mainMenu').classList.add('hidden');
        document.getElementById('createRoomPanel').classList.remove('hidden');
        document.getElementById('roomId').textContent = roomInfo.roomId;
        document.querySelector('.share-section').classList.add('hidden');
        
        // 更新状态
        updateConnectionStatus('connecting');
        
        // 加入房间
        const answer = await webrtc.joinRoom(roomInfo);
        
        // 设置我的颜色
        gameState.myColor = 'white';
        updatePlayerInfo();
        
        // 显示对手信息
        document.getElementById('opponentInfo').style.opacity = '1';
        document.getElementById('opponentInfo').innerHTML = `
            <div class="player-avatar">房</div>
            <div>房主（黑方）</div>
        `;
        
        // 发送 answer 给房主（实际应该通过信令服务器）
        // 这里简化处理，直接开始游戏
        setTimeout(() => {
            startGame();
        }, 1000);
        
    } catch (error) {
        console.error('加入房间失败:', error);
        alert('加入房间失败');
        backToMenu();
    }
}

// 更新连接状态显示
function updateConnectionStatus(status) {
    const statusEl = document.getElementById('connectionStatus') || document.getElementById('gameConnectionStatus');
    if (!statusEl) return;
    
    statusEl.className = 'connection-status';
    
    switch (status) {
        case 'connecting':
            statusEl.classList.add('status-connecting');
            statusEl.innerHTML = '<span class="waiting-animation">等待连接...</span>';
            break;
        case 'connected':
            statusEl.classList.add('status-connected');
            statusEl.textContent = '已连接';
            break;
        case 'disconnected':
            statusEl.classList.add('status-disconnected');
            statusEl.textContent = '已断开';
            break;
    }
}

// 更新玩家信息
function updatePlayerInfo() {
    const localColor = gameState.myColor;
    const remoteColor = localColor === 'black' ? 'white' : 'black';
    
    document.getElementById('localColor').textContent = localColor === 'black' ? '黑方' : '白方';
    document.getElementById('remoteColor').textContent = remoteColor === 'black' ? '黑方' : '白方';
}

// 开始游戏
function startGame() {
    document.getElementById('createRoomPanel').classList.add('hidden');
    document.getElementById('joinRoomPanel').classList.add('hidden');
    document.getElementById('gameArea').classList.remove('hidden');
    
    // 初始化 Canvas
    initCanvas();
    
    // 重置游戏状态
    resetGame();
    
    // 绘制棋盘
    drawBoard();
    
    // 更新回合显示
    updateTurnDisplay();
}

// 初始化 Canvas
function initCanvas() {
    canvas = document.getElementById('game-board');
    ctx = canvas.getContext('2d');
    
    // 计算格子大小
    cellSize = (canvasWidth - 2 * padding) / (boardSize - 1);
    
    // 绑定点击事件
    canvas.addEventListener('click', onCanvasClick);
    
    // 绑定按钮事件
    document.getElementById('btn-undo').addEventListener('click', undoMove);
    document.getElementById('btn-surrender').addEventListener('click', surrender);
    document.getElementById('btn-exit').addEventListener('click', exitGame);
}

// Canvas 点击事件
function onCanvasClick(e) {
    if (!gameState.isMyTurn) {
        showMessage('请等待对方走棋');
        return;
    }
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // 转换为棋盘坐标
    const boardPos = screenToBoard(x, y);
    if (!boardPos) return;
    
    // 处理游戏逻辑
    handleGameAction(boardPos.x, boardPos.y);
}

// 处理游戏动作
function handleGameAction(x, y) {
    // 保存当前状态用于悔棋
    const previousState = JSON.parse(JSON.stringify(gameState));
    
    let actionResult = null;
    
    if (gameState.gamePhase === 'placement') {
        actionResult = handlePlacement(x, y);
    } else if (gameState.gamePhase === 'forced') {
        actionResult = handleForcedRemoval(x, y);
    } else {
        actionResult = handleMovement(x, y);
    }
    
    if (actionResult) {
        // 保存历史
        gameState.history.push(previousState);
        
        // 发送给对手
        webrtc.sendGameAction(actionResult.action, actionResult.data);
        
        // 更新显示
        drawBoard();
        updateTurnDisplay();
        
        // 检查游戏结束
        checkGameOver();
    }
}

// 处理放子
function handlePlacement(x, y) {
    // 检查位置是否被占用
    if (gameState.pieces.some(p => p.x === x && p.y === y)) {
        showMessage('该位置已有棋子');
        return null;
    }
    
    // 放置棋子
    const piece = {
        x, y,
        color: gameState.currentPlayer
    };
    gameState.pieces.push(piece);
    gameState.placedCount[gameState.currentPlayer]++;
    
    // 检查成项
    const formations = checkFormations(x, y, gameState.currentPlayer);
    
    if (formations.length > 0) {
        gameState.pendingCaptures.push({
            x, y,
            color: gameState.currentPlayer,
            formations
        });
        markCapturablePieces();
        showMessage(`成项: ${formations.join(', ')}！请选择对方棋子`);
    } else {
        switchTurn();
        checkPhaseTransition();
    }
    
    return {
        action: 'place',
        data: { x, y, color: gameState.currentPlayer, formations }
    };
}

// 处理逼子
function handleForcedRemoval(x, y) {
    const piece = gameState.pieces.find(p => p.x === x && p.y === y);
    
    if (!piece || piece.color !== 'black') {
        showMessage('请选择黑方棋子移除');
        return null;
    }
    
    removePiece(x, y);
    gameState.gamePhase = 'movement';
    showMessage('逼子完成，进入走子阶段');
    
    return {
        action: 'forced',
        data: { x, y }
    };
}

// 处理走子
function handleMovement(x, y) {
    // 吃子阶段
    if (gameState.pendingCaptures.length > 0) {
        return handleCapture(x, y);
    }
    
    const clickedPiece = gameState.pieces.find(p => p.x === x && p.y === y);
    
    if (gameState.selectedPiece) {
        // 尝试移动
        if (isValidMove(gameState.selectedPiece.x, gameState.selectedPiece.y, x, y)) {
            const oldX = gameState.selectedPiece.x;
            const oldY = gameState.selectedPiece.y;
            
            gameState.selectedPiece.x = x;
            gameState.selectedPiece.y = y;
            
            const formations = checkFormationsWithLastMoveRule(x, y, gameState.currentPlayer, oldX, oldY);
            
            if (formations.length > 0) {
                gameState.pendingCaptures.push({
                    x, y,
                    color: gameState.currentPlayer,
                    formations
                });
                gameState.selectedPiece = null;
                markCapturablePieces();
                showMessage(`成项: ${formations.join(', ')}！请选择对方棋子`);
            } else {
                gameState.selectedPiece = null;
                gameState.lastMove = { fromX: oldX, fromY: oldY, toX: x, toY: y, color: gameState.currentPlayer };
                switchTurn();
            }
            
            return {
                action: 'move',
                data: { fromX: oldX, fromY: oldY, toX: x, toY: y, formations }
            };
        } else if (clickedPiece && clickedPiece.color === gameState.currentPlayer) {
            gameState.selectedPiece = clickedPiece;
            return null;
        }
    } else {
        if (clickedPiece && clickedPiece.color === gameState.currentPlayer) {
            gameState.selectedPiece = clickedPiece;
            return null;
        }
    }
    
    return null;
}

// 处理吃子
function handleCapture(x, y) {
    const piece = gameState.pieces.find(p => p.x === x && p.y === y);
    const capture = gameState.pendingCaptures[0];
    
    if (!piece || piece.color === capture.color || !piece.pendingCapture) {
        showMessage('请选择对方未成项的棋子');
        return null;
    }
    
    removePiece(x, y);
    gameState.pendingCaptures.shift();
    removePendingCaptures();
    
    if (gameState.pendingCaptures.length === 0) {
        switchTurn();
    }
    
    return {
        action: 'capture',
        data: { x, y }
    };
}

// 处理远程消息
function handleRemoteMessage(message) {
    switch (message.type) {
        case 'game':
            handleRemoteGameAction(message.data);
            break;
        case 'chat':
            showMessage(`对方: ${message.data.text}`);
            break;
    }
}

// 处理远程游戏动作
function handleRemoteGameAction(data) {
    switch (data.action) {
        case 'place':
            // 对方放子
            gameState.pieces.push({
                x: data.payload.x,
                y: data.payload.y,
                color: data.payload.color
            });
            gameState.placedCount[data.payload.color]++;
            
            if (data.payload.formations && data.payload.formations.length > 0) {
                gameState.pendingCaptures.push({
                    x: data.payload.x,
                    y: data.payload.y,
                    color: data.payload.color,
                    formations: data.payload.formations
                });
                markCapturablePieces();
            } else {
                switchTurn();
                checkPhaseTransition();
            }
            break;
            
        case 'move':
            // 对方走子
            const piece = gameState.pieces.find(p => p.x === data.payload.fromX && p.y === data.payload.fromY);
            if (piece) {
                piece.x = data.payload.toX;
                piece.y = data.payload.toY;
            }
            
            if (data.payload.formations && data.payload.formations.length > 0) {
                gameState.pendingCaptures.push({
                    x: data.payload.toX,
                    y: data.payload.toY,
                    color: gameState.currentPlayer === 'black' ? 'white' : 'black',
                    formations: data.payload.formations
                });
                markCapturablePieces();
            } else {
                gameState.lastMove = data.payload;
                switchTurn();
            }
            break;
            
        case 'capture':
            // 对方吃子
            removePiece(data.payload.x, data.payload.y);
            gameState.pendingCaptures.shift();
            removePendingCaptures();
            
            if (gameState.pendingCaptures.length === 0) {
                switchTurn();
            }
            break;
            
        case 'forced':
            // 对方逼子
            removePiece(data.payload.x, data.payload.y);
            gameState.gamePhase = 'movement';
            break;
            
        case 'undo':
            // 对方悔棋
            if (gameState.history.length > 0) {
                const previousState = gameState.history.pop();
                restoreGameState(previousState);
            }
            break;
            
        case 'surrender':
            // 对方认输
            endGame(gameState.myColor, '对方认输');
            return;
    }
    
    drawBoard();
    updateTurnDisplay();
    checkGameOver();
}

// 切换回合
function switchTurn() {
    gameState.currentPlayer = gameState.currentPlayer === 'black' ? 'white' : 'black';
    gameState.isMyTurn = gameState.currentPlayer === gameState.myColor;
}

// 更新回合显示
function updateTurnDisplay() {
    const phaseText = {
        'placement': '放子阶段',
        'forced': '逼子阶段',
        'movement': '走子阶段'
    };
    
    document.getElementById('phaseIndicator').textContent = phaseText[gameState.gamePhase];
    document.getElementById('turnIndicator').textContent = 
        gameState.currentPlayer === 'black' ? '黑方回合' : '白方回合';
    
    // 高亮当前玩家
    document.getElementById('localPlayer').classList.toggle('active', 
        gameState.currentPlayer === gameState.myColor);
    document.getElementById('remotePlayer').classList.toggle('active', 
        gameState.currentPlayer !== gameState.myColor);
}

// 悔棋
function undoMove() {
    if (gameState.history.length === 0) return;
    
    const previousState = gameState.history.pop();
    restoreGameState(previousState);
    
    webrtc.sendGameAction('undo', {});
    
    drawBoard();
    updateTurnDisplay();
}

// 认输
function surrender() {
    if (confirm('确定要认输吗？')) {
        webrtc.sendGameAction('surrender', {});
        endGame(gameState.myColor === 'black' ? 'white' : 'black', '您已认输');
    }
}

// 退出游戏
function exitGame() {
    if (confirm('确定要退出游戏吗？')) {
        webrtc.close();
        backToMenu();
    }
}

// 返回菜单
function backToMenu() {
    location.href = 'online.html';
}

// 复制链接
function copyLink() {
    const link = document.getElementById('shareLink').textContent;
    navigator.clipboard.writeText(link).then(() => {
        alert('链接已复制到剪贴板');
    }).catch(() => {
        // 降级方案
        const input = document.createElement('input');
        input.value = link;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
        alert('链接已复制到剪贴板');
    });
}

// 游戏结束
function endGame(winner, message) {
    document.getElementById('gameResult').textContent = 
        winner === gameState.myColor ? '您赢了！' : '您输了！';
    document.getElementById('gameResultMessage').textContent = message;
    document.getElementById('gameOverModal').classList.remove('hidden');
}

// 检查游戏结束
function checkGameOver() {
    if (gameState.gamePhase !== 'movement') return;
    
    const blackCount = gameState.pieces.filter(p => p.color === 'black').length;
    const whiteCount = gameState.pieces.filter(p => p.color === 'white').length;
    
    if (blackCount <= 2) {
        endGame('white', '黑方棋子少于3枚');
    } else if (whiteCount <= 2) {
        endGame('black', '白方棋子少于3枚');
    }
}

// 重置游戏
function resetGame() {
    gameState.pieces = [];
    gameState.placedCount = { black: 0, white: 0 };
    gameState.selectedPiece = null;
    gameState.pendingCaptures = [];
    gameState.lastMove = null;
    gameState.history = [];
    gameState.gamePhase = 'placement';
    gameState.currentPlayer = 'black';
    gameState.isMyTurn = gameState.myColor === 'black';
}

// 恢复游戏状态
function restoreGameState(state) {
    gameState.pieces = state.pieces;
    gameState.placedCount = state.placedCount;
    gameState.selectedPiece = state.selectedPiece;
    gameState.pendingCaptures = state.pendingCaptures;
    gameState.lastMove = state.lastMove;
    gameState.gamePhase = state.gamePhase;
    gameState.currentPlayer = state.currentPlayer;
    gameState.isMyTurn = state.currentPlayer === gameState.myColor;
}

// 检查阶段转换
function checkPhaseTransition() {
    const totalPlaced = gameState.placedCount.black + gameState.placedCount.white;
    
    if (totalPlaced >= 25) {
        if (gameState.pendingCaptures.length > 0) return;
        
        removePendingCaptures();
        
        const canBlackMove = canPlayerMove('black');
        const canWhiteMove = canPlayerMove('white');
        
        if (!canBlackMove || !canWhiteMove) {
            gameState.gamePhase = 'forced';
            showMessage('逼子阶段：白方请选择一枚黑子移除');
        } else {
            gameState.gamePhase = 'movement';
            gameState.currentPlayer = 'white';
            gameState.isMyTurn = gameState.myColor === 'white';
            showMessage('走子阶段：白方先行');
        }
    }
}

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', init);
