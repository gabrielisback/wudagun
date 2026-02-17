/**
 * 五大棍棋 - 在线对战游戏逻辑
 * 使用 WebRTC 实现点对点连接
 */

// 常量定义（放在最前面避免TDZ问题）
const boardSize = 5;
const canvasWidth = 450;
const canvasHeight = 450;
const padding = 40;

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
    myColor: null,
    isMyTurn: false
};

// WebRTC 管理器
const webrtc = new WebRTCManager();

// Canvas 相关
let canvas, ctx;
let cellSize = 0;

// 初始化
function init() {
    // 检查 URL 参数
    const urlParams = new URLSearchParams(window.location.search);
    const mode = urlParams.get('mode');
    const roomData = urlParams.get('room');
    const answerData = urlParams.get('answer');
    
    if (mode === 'join' && roomData) {
        // 加入者通过链接进入
        joinFromLink(roomData);
    } else if (mode === 'host' && answerData) {
        // 房主接收加入者的 answer
        completeConnectionFromLink(answerData);
    }
    
    // 设置 WebRTC 回调
    setupWebRTCCallbacks();
}

// 设置 WebRTC 回调
function setupWebRTCCallbacks() {
    webrtc.onConnection(() => {
        console.log('连接成功');
        updateConnectionStatus('connected');
        updateOpponentInfo();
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
        
        // 生成分享链接（包含 offer）
        const baseUrl = window.location.origin + window.location.pathname;
        const roomData = webrtc.serializeRoomInfo({
            roomId: roomInfo.roomId,
            offer: roomInfo.offer
        });
        const shareUrl = `${baseUrl}?mode=join&room=${encodeURIComponent(roomData)}`;
        document.getElementById('shareLink').textContent = shareUrl;
        
        // 设置我的颜色
        gameState.myColor = 'black';
        updatePlayerInfo();
        
        // 显示等待状态
        updateConnectionStatus('connecting');
        
        // 显示粘贴返回链接的输入框
        showAnswerInputSection();
        
    } catch (error) {
        console.error('创建房间失败:', error);
        alert('创建房间失败，请检查浏览器是否支持 WebRTC');
        backToMenu();
    }
}

// 显示粘贴 answer 链接的输入区域
function showAnswerInputSection() {
    // 检查是否已存在
    if (document.getElementById('answerInputSection')) {
        return;
    }
    
    const answerSection = document.createElement('div');
    answerSection.id = 'answerInputSection';
    answerSection.className = 'share-section';
    answerSection.style.marginTop = '20px';
    answerSection.innerHTML = `
        <div style="color: #c41e3a; font-weight: bold; margin-bottom: 10px;">
            等待加入者返回链接...
        </div>
        <div style="margin-bottom: 10px; font-size: 0.9rem; color: #666;">
            加入者会生成一个返回链接，请将其粘贴到下方：
        </div>
        <textarea 
            id="answerLinkInput" 
            placeholder="粘贴加入者发回的链接"
            rows="3"
            style="width: 100%; padding: 10px; font-size: 0.85rem; border: 2px solid #d4c4a8; border-radius: 8px; resize: none; font-family: monospace; margin-bottom: 10px;"
        ></textarea>
        <button class="copy-btn" onclick="completeConnectionFromInput()">
            完成连接
        </button>
    `;
    document.getElementById('createRoomPanel').appendChild(answerSection);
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
    document.getElementById('joinRoomLink').value = '';
    backToMenu();
}

// 加入房间（通过粘贴链接）
async function joinRoom() {
    const linkInput = document.getElementById('joinRoomLink');
    const link = linkInput.value.trim();
    
    if (!link) {
        alert('请输入房主分享的链接');
        return;
    }
    
    try {
        // 从链接中提取 room 参数
        const url = new URL(link);
        const roomData = url.searchParams.get('room');
        
        if (!roomData) {
            alert('链接格式无效，请检查是否复制完整');
            return;
        }
        
        // 清空输入框
        linkInput.value = '';
        
        // 使用提取的数据加入房间
        await joinFromLink(roomData);
        
    } catch (error) {
        console.error('解析链接失败:', error);
        alert('链接格式无效，请检查是否复制完整');
    }
}

// 从链接加入房间
async function joinFromLink(roomData) {
    try {
        const roomInfo = webrtc.deserializeRoomInfo(decodeURIComponent(roomData));
        
        if (!roomInfo || !roomInfo.offer) {
            alert('房间链接无效');
            backToMenu();
            return;
        }
        
        // 设置我的颜色（必须在连接建立前设置）
        gameState.myColor = 'white';
        updatePlayerInfo();
        
        // 显示界面
        document.getElementById('mainMenu').classList.add('hidden');
        document.getElementById('createRoomPanel').classList.remove('hidden');
        document.getElementById('roomId').textContent = roomInfo.roomId;
        document.querySelector('.share-section').classList.add('hidden');
        
        // 更新状态
        updateConnectionStatus('connecting');
        
        // 加入房间并创建 answer
        const answerInfo = await webrtc.joinRoom(roomInfo);
        
        // 显示对手信息
        updateOpponentInfo();
        
        // 生成返回给房主的链接（包含 answer 和房主的 offer，这样房主可以重建连接）
        const baseUrl = window.location.origin + window.location.pathname;
        const answerData = webrtc.serializeRoomInfo({
            roomId: roomInfo.roomId,
            answer: answerInfo.answer,
            offer: roomInfo.offer  // 包含房主的 offer，让房主可以重建连接
        });
        const returnUrl = `${baseUrl}?mode=host&answer=${encodeURIComponent(answerData)}`;
        
        // 显示返回链接
        const returnSection = document.createElement('div');
        returnSection.className = 'share-section';
        returnSection.innerHTML = `
            <div style="color: #c41e3a; font-weight: bold; margin-bottom: 10px;">
                ⚠️ 请将此链接发送回给房主以完成连接：
            </div>
            <div class="share-link" style="font-size: 12px;">${returnUrl}</div>
            <button class="copy-btn" onclick="navigator.clipboard.writeText('${returnUrl}').then(() => alert('已复制'))">
                复制链接发给房主
            </button>
        `;
        document.getElementById('createRoomPanel').appendChild(returnSection);
        
    } catch (error) {
        console.error('加入房间失败:', error);
        alert('加入房间失败: ' + error.message);
        backToMenu();
    }
}

// 房主从输入框粘贴 answer 链接完成连接
async function completeConnectionFromInput() {
    const input = document.getElementById('answerLinkInput');
    const link = input.value.trim();
    
    if (!link) {
        alert('请输入加入者发回的链接');
        return;
    }
    
    try {
        // 从链接中提取 answer 参数
        const url = new URL(link);
        const answerData = url.searchParams.get('answer');
        
        if (!answerData) {
            alert('链接格式无效，请检查是否复制完整');
            return;
        }
        
        const answerInfo = webrtc.deserializeRoomInfo(decodeURIComponent(answerData));
        
        if (!answerInfo || !answerInfo.answer) {
            alert('连接信息无效');
            return;
        }
        
        // 清空输入框
        input.value = '';
        
        // 更新状态
        updateConnectionStatus('connecting');
        
        // 完成连接（直接使用当前页面的 webrtc 实例）
        await webrtc.completeConnection(answerInfo.answer);
        
        // 更新状态
        updateConnectionStatus('connected');
        updateOpponentInfo();
        
        // 隐藏输入区域
        const answerSection = document.getElementById('answerInputSection');
        if (answerSection) {
            answerSection.innerHTML = '<div style="color: green; font-weight: bold;">✓ 连接成功！游戏即将开始</div>';
        }
        
        setTimeout(() => {
            alert('连接成功！游戏即将开始');
        }, 100);
        
    } catch (error) {
        console.error('完成连接失败:', error);
        alert('连接失败: ' + error.message);
    }
}

// 房主接收 answer 完成连接（通过链接点击，需要恢复状态）
async function completeConnectionFromLink(answerData) {
    try {
        const answerInfo = webrtc.deserializeRoomInfo(decodeURIComponent(answerData));
        
        if (!answerInfo || !answerInfo.answer) {
            alert('连接信息无效');
            return;
        }
        
        // 显示界面
        document.getElementById('mainMenu').classList.add('hidden');
        document.getElementById('createRoomPanel').classList.remove('hidden');
        document.getElementById('roomId').textContent = answerInfo.roomId;
        
        // 设置我的颜色
        gameState.myColor = 'black';
        updatePlayerInfo();
        
        // 显示对手信息
        updateOpponentInfo();
        
        // 更新状态
        updateConnectionStatus('connecting');
        
        // 从 localStorage 恢复连接状态并完成连接
        await webrtc.restoreFromStorageAndComplete(answerInfo.roomId, answerInfo.answer);
        
        // 更新状态
        updateConnectionStatus('connected');
        
        alert('连接成功！游戏即将开始');
        
    } catch (error) {
        console.error('完成连接失败:', error);
        alert('连接失败: ' + error.message);
        backToMenu();
    }
}

// 更新对手信息显示
function updateOpponentInfo() {
    const opponentInfo = document.getElementById('opponentInfo');
    if (opponentInfo) {
        opponentInfo.style.opacity = '1';
        if (gameState.myColor === 'black') {
            opponentInfo.innerHTML = `
                <div class="player-avatar">?</div>
                <div>等待加入...</div>
            `;
        } else {
            opponentInfo.innerHTML = `
                <div class="player-avatar">房</div>
                <div>房主（黑方）</div>
            `;
        }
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
    
    const localEl = document.getElementById('localColor');
    const remoteEl = document.getElementById('remoteColor');
    
    if (localEl) localEl.textContent = localColor === 'black' ? '黑方' : '白方';
    if (remoteEl) remoteEl.textContent = remoteColor === 'black' ? '黑方' : '白方';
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
    if (!canvas) return;
    
    ctx = canvas.getContext('2d');
    
    // 计算格子大小
    cellSize = (canvasWidth - 2 * padding) / (boardSize - 1);
    
    // 绑定点击事件（同时支持鼠标和触摸）
    canvas.addEventListener('click', onCanvasClick);
    canvas.addEventListener('touchstart', onCanvasTouch, { passive: false });
    
    // 绑定按钮事件
    const btnUndo = document.getElementById('btn-undo');
    const btnSurrender = document.getElementById('btn-surrender');
    const btnExit = document.getElementById('btn-exit');
    
    if (btnUndo) btnUndo.addEventListener('click', undoMove);
    if (btnSurrender) btnSurrender.addEventListener('click', surrender);
    if (btnExit) btnExit.addEventListener('click', exitGame);
}

// Canvas 触摸事件（移动端支持）
function onCanvasTouch(e) {
    e.preventDefault(); // 防止默认触摸行为
    if (e.touches.length > 0) {
        const touch = e.touches[0];
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const x = (touch.clientX - rect.left) * scaleX;
        const y = (touch.clientY - rect.top) * scaleY;
        handleCanvasInput(x, y);
    }
}

// Canvas 点击事件
function onCanvasClick(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    handleCanvasInput(x, y);
}

// 统一的画布输入处理
function handleCanvasInput(x, y) {
    // 检查是否有待吃子任务
    const hasPendingCapture = gameState.pendingCaptures.length > 0;

    // 如果有待吃子，检查当前玩家是否有权选择
    if (hasPendingCapture) {
        const captureInfo = gameState.pendingCaptures[0];
        const opponentColor = captureInfo.color === 'black' ? 'white' : 'black';
        const opponentFormations = getAllFormations(opponentColor);
        const opponentPieces = gameState.pieces.filter(p => p.color === opponentColor && !p.pendingCapture);
        const allPiecesInFormations = opponentPieces.every(p =>
            opponentFormations.some(f =>
                f.pieces.some(fp => fp.x === p.x && fp.y === p.y)
            )
        );
        const isSelfSelection = allPiecesInFormations && gameState.myColor === opponentColor;
        const isCaptureOwner = gameState.myColor === captureInfo.color;
        const canSelect = isSelfSelection || isCaptureOwner;

        if (!canSelect) {
            showMessage('等待对方选择吃哪颗棋子');
            return;
        }
    } else if (!gameState.isMyTurn) {
        // 没有待吃子时，正常检查回合
        showMessage('请等待对方走棋');
        return;
    }

    // 转换为棋盘坐标
    const boardPos = screenToBoard(x, y);
    if (!boardPos) return;

    // 处理游戏逻辑
    handleGameAction(boardPos.x, boardPos.y);
}

// 处理游戏动作
function handleGameAction(x, y) {
    // 保存状态时排除 history 字段，防止循环引用和内存爆炸
    const stateToSave = { ...gameState };
    delete stateToSave.history;
    const previousState = JSON.parse(JSON.stringify(stateToSave));
    
    let actionResult = null;
    
    if (gameState.gamePhase === 'placement') {
        actionResult = handlePlacement(x, y);
    } else if (gameState.gamePhase === 'forced') {
        actionResult = handleForcedRemoval(x, y);
    } else {
        actionResult = handleMovement(x, y);
    }
    
    if (actionResult) {
        gameState.history.push(previousState);
        // 限制历史记录大小，防止内存溢出
        if (gameState.history.length > 50) {
            gameState.history.shift();
        }
        webrtc.sendGameAction(actionResult.action, actionResult.data);
        drawBoard();
        updateTurnDisplay();
        checkGameOver();
    }
}

// 处理放子
function handlePlacement(x, y) {
    // 如果有待吃子，优先处理吃子
    if (gameState.pendingCaptures.length > 0) {
        const captureInfo = gameState.pendingCaptures[0];

        // 检查是否是"全成项由对方指定"的情况
        const opponentColor = captureInfo.color === 'black' ? 'white' : 'black';
        const opponentFormations = getAllFormations(opponentColor);
        const opponentPieces = gameState.pieces.filter(p => p.color === opponentColor && !p.pendingCapture);
        const allPiecesInFormations = opponentPieces.every(p =>
            opponentFormations.some(f =>
                f.pieces.some(fp => fp.x === p.x && fp.y === p.y)
            )
        );

        // 如果是全成项情况，且当前玩家是被吃方（对方），允许指定吃哪颗
        const isSelfSelection = allPiecesInFormations && gameState.myColor === opponentColor;

        if (canCaptureAt(x, y, captureInfo.color, isSelfSelection)) {
            return handleCapture(x, y, isSelfSelection);
        } else {
            if (allPiecesInFormations && gameState.myColor === opponentColor) {
                showMessage('请指定让对方吃你的哪颗棋子');
            } else {
                showMessage('请选择可吃的对方棋子');
            }
            return null;
        }
    }

    if (gameState.pieces.some(p => p.x === x && p.y === y)) {
        showMessage('该位置已有棋子');
        return null;
    }

    // 保存当前玩家颜色（放子前）
    const currentColor = gameState.currentPlayer;

    const piece = { x, y, color: currentColor };
    gameState.pieces.push(piece);
    gameState.placedCount[currentColor]++;

    const formations = checkFormations(x, y, currentColor);

    if (formations.length > 0) {
        gameState.pendingCaptures.push({ x, y, color: currentColor, formations });
        showMessage(`成项: ${formations.join(', ')}！请选择对方棋子`);
    }

    // 无论是否成项，都切换回合并检查阶段转换（与本地版本一致）
    switchTurn();
    checkPhaseTransition();

    return { action: 'place', data: { x, y, color: currentColor, formations } };
}

// 处理逼子
function handleForcedRemoval(x, y) {
    // 逼子阶段只有白方可以操作
    if (gameState.myColor !== 'white') {
        showMessage('逼子阶段：等待白方选择黑子移除');
        return null;
    }

    const piece = gameState.pieces.find(p => p.x === x && p.y === y);

    // 白方需要移除黑方棋子
    if (!piece || piece.color !== 'black') {
        showMessage('请选择黑方棋子移除');
        return null;
    }

    removePiece(x, y);
    gameState.gamePhase = 'movement';
    gameState.currentPlayer = 'white';  // 逼子后白方先行（与本地版本一致）
    gameState.isMyTurn = gameState.myColor === 'white';
    showMessage('逼子完成，进入走子阶段');

    return { action: 'forced', data: { x, y } };
}

// 处理走子
function handleMovement(x, y) {
    // 保存当前玩家颜色
    const currentColor = gameState.currentPlayer;

    // 如果有待吃子，优先处理吃子
    if (gameState.pendingCaptures.length > 0) {
        const captureInfo = gameState.pendingCaptures[0];

        // 检查是否是"全成项由对方指定"的情况
        const opponentColor = captureInfo.color === 'black' ? 'white' : 'black';
        const opponentFormations = getAllFormations(opponentColor);
        const opponentPieces = gameState.pieces.filter(p => p.color === opponentColor && !p.pendingCapture);
        const allPiecesInFormations = opponentPieces.every(p =>
            opponentFormations.some(f =>
                f.pieces.some(fp => fp.x === p.x && fp.y === p.y)
            )
        );

        // 如果是全成项情况，且当前玩家是被吃方（对方），允许指定吃哪颗
        const isSelfSelection = allPiecesInFormations && gameState.myColor === opponentColor;

        if (canCaptureAt(x, y, captureInfo.color, isSelfSelection)) {
            return handleCapture(x, y, isSelfSelection);
        } else {
            if (allPiecesInFormations && gameState.myColor === opponentColor) {
                showMessage('请指定让对方吃你的哪颗棋子');
            } else {
                showMessage('请选择可吃的对方棋子');
            }
            return null;
        }
    }

    const clickedPiece = gameState.pieces.find(p => p.x === x && p.y === y);

    if (gameState.selectedPiece) {
        // 先检查是否选中了己方其他棋子（切换选中）
        if (clickedPiece && clickedPiece.color === currentColor) {
            gameState.selectedPiece = clickedPiece;
            drawBoard();
            return null;
        }

        if (isValidMove(gameState.selectedPiece.x, gameState.selectedPiece.y, x, y)) {
            const oldX = gameState.selectedPiece.x;
            const oldY = gameState.selectedPiece.y;

            gameState.selectedPiece.x = x;
            gameState.selectedPiece.y = y;

            const formations = checkFormationsWithLastMoveRule(x, y, currentColor, oldX, oldY);

            if (formations.length > 0) {
                gameState.pendingCaptures.push({ x, y, color: currentColor, formations });
                gameState.selectedPiece = null;
                gameState.lastMove = { fromX: oldX, fromY: oldY, toX: x, toY: y, color: currentColor };
                showMessage(`成项: ${formations.join(', ')}！请选择对方棋子`);
                // 成项后先发送移动消息，让对方看到移动，然后处理吃子
                return { action: 'move', data: { fromX: oldX, fromY: oldY, toX: x, toY: y, formations, hasPendingCapture: true } };
            } else {
                gameState.selectedPiece = null;
                gameState.lastMove = { fromX: oldX, fromY: oldY, toX: x, toY: y, color: currentColor };
                switchTurn();
                return { action: 'move', data: { fromX: oldX, fromY: oldY, toX: x, toY: y, formations } };
            }
        } else {
            showMessage('无效的移动');
            return null;
        }
    } else {
        if (clickedPiece && clickedPiece.color === currentColor) {
            gameState.selectedPiece = clickedPiece;
            drawBoard();
            return null;
        } else if (clickedPiece) {
            showMessage('当前是' + (currentColor === 'black' ? '黑方' : '白方') + '回合');
            return null;
        }
    }

    return null;
}

// 处理吃子
function handleCapture(x, y, isSelfSelection = false) {
    const piece = gameState.pieces.find(p => p.x === x && p.y === y);
    const capture = gameState.pendingCaptures[0];

    // 检查是否是"全成项由对方指定"的情况
    const opponentColor = capture.color === 'black' ? 'white' : 'black';
    const opponentFormations = getAllFormations(opponentColor);
    const opponentPieces = gameState.pieces.filter(p => p.color === opponentColor && !p.pendingCapture);
    const allPiecesInFormations = opponentPieces.every(p =>
        opponentFormations.some(f =>
            f.pieces.some(fp => fp.x === p.x && fp.y === p.y)
        )
    );

    // 使用 canCaptureAt 检查是否可以吃子
    if (!piece || !canCaptureAt(x, y, capture.color, isSelfSelection)) {
        if (allPiecesInFormations && !isSelfSelection && piece && piece.color === opponentColor) {
            showMessage('对方所有棋子都成项，请等待对方指定吃哪颗');
        } else {
            showMessage('请选择对方未成项的棋子');
        }
        return null;
    }

    // 放子阶段：只做标记，不移除棋子；走子阶段：直接移除
    const isPlacementPhase = gameState.gamePhase === 'placement';

    if (isPlacementPhase) {
        // 放子阶段：标记为待捕获，并更新已吃棋子显示
        piece.pendingCapture = true;
        updateCapturedDisplay();
    } else {
        // 走子阶段：直接移除
        removePiece(x, y);
    }

    gameState.pendingCaptures.shift();

    if (gameState.pendingCaptures.length === 0) {
        // 所有吃子处理完毕
        if (!isPlacementPhase) {
            // 只有走子阶段吃子后才切换回合并检查胜负
            // 放子阶段吃子后不切换回合（与本地版本一致）
            switchTurn();
            checkGameOver();
        }
    }

    return { action: 'capture', data: { x, y, isSelfSelection } };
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
    // 保存当前状态到 history（用于来回溜检测）
    const stateToSave = { ...gameState };
    delete stateToSave.history;
    const previousState = JSON.parse(JSON.stringify(stateToSave));

    switch (data.action) {
        case 'place':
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
            }

            // 无论是否成项，都切换回合并检查阶段转换（与本地版本一致）
            switchTurn();
            checkPhaseTransition();

            // 保存状态到 history
            gameState.history.push(previousState);
            if (gameState.history.length > 50) {
                gameState.history.shift();
            }
            break;

        case 'move':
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
                gameState.lastMove = data.payload;
                // 如果有待吃子，不切换回合，等待吃子完成
                if (!data.payload.hasPendingCapture) {
                    switchTurn();
                }
            } else {
                gameState.lastMove = data.payload;
                switchTurn();
            }

            // 保存状态到 history
            gameState.history.push(previousState);
            if (gameState.history.length > 50) {
                gameState.history.shift();
            }
            break;
            
        case 'capture':
            // 放子阶段：标记为待捕获；走子阶段：直接移除
            const isPlacement = gameState.gamePhase === 'placement';
            if (isPlacement) {
                const piece = gameState.pieces.find(p => p.x === data.payload.x && p.y === data.payload.y);
                if (piece) {
                    piece.pendingCapture = true;
                }
            } else {
                removePiece(data.payload.x, data.payload.y);
            }
            gameState.pendingCaptures.shift();

            if (gameState.pendingCaptures.length === 0) {
                // 所有吃子处理完毕
                if (!isPlacement) {
                    // 只有走子阶段吃子后才切换回合并检查胜负
                    // 放子阶段吃子后不切换回合（与本地版本一致）
                    switchTurn();
                    checkGameOver();
                }
            }
            break;
            
        case 'forced':
            removePiece(data.payload.x, data.payload.y);
            gameState.gamePhase = 'movement';
            // 逼子完成后，进入走子阶段，白方先行
            gameState.currentPlayer = 'white';
            gameState.isMyTurn = gameState.myColor === 'white';
            break;
            
        case 'undo':
            if (gameState.history.length > 0) {
                const previousState = gameState.history.pop();
                restoreGameState(previousState);
            }
            break;
            
        case 'surrender':
            endGame(gameState.myColor, '对方认输');
            return;

        case 'rematch_request':
            // 对方请求重开一局
            showRematchModal();
            return;

        case 'rematch_accept':
            // 对方同意重开一局
            rematchRequestPending = false;
            const rematchStatusEl = document.getElementById('rematchStatus');
            if (rematchStatusEl) rematchStatusEl.textContent = '对方已同意，即将开始...';
            setTimeout(() => {
                startRematch();
            }, 1000);
            return;

        case 'rematch_decline':
            // 对方拒绝重开一局
            rematchRequestPending = false;
            const statusEl = document.getElementById('rematchStatus');
            if (statusEl) statusEl.textContent = '对方拒绝了重开请求';
            setTimeout(() => {
                if (statusEl) statusEl.textContent = '';
            }, 3000);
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
    
    const phaseEl = document.getElementById('phaseIndicator');
    const turnEl = document.getElementById('turnIndicator');
    
    if (phaseEl) phaseEl.textContent = phaseText[gameState.gamePhase];
    if (turnEl) turnEl.textContent = gameState.currentPlayer === 'black' ? '黑方回合' : '白方回合';
    
    const localPlayer = document.getElementById('localPlayer');
    const remotePlayer = document.getElementById('remotePlayer');
    
    if (localPlayer) localPlayer.classList.toggle('active', gameState.currentPlayer === gameState.myColor);
    if (remotePlayer) remotePlayer.classList.toggle('active', gameState.currentPlayer !== gameState.myColor);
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
    const linkEl = document.getElementById('shareLink');
    if (!linkEl) return;
    
    const link = linkEl.textContent;
    navigator.clipboard.writeText(link).then(() => {
        alert('链接已复制到剪贴板');
    }).catch(() => {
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
    const resultEl = document.getElementById('gameResult');
    const messageEl = document.getElementById('gameResultMessage');
    const modalEl = document.getElementById('gameOverModal');
    const rematchStatusEl = document.getElementById('rematchStatus');

    if (resultEl) resultEl.textContent = winner === gameState.myColor ? '您赢了！' : '您输了！';
    if (messageEl) messageEl.textContent = message;
    if (modalEl) modalEl.classList.remove('hidden');
    if (rematchStatusEl) rematchStatusEl.textContent = '';
}

// 重开一局相关变量
let rematchRequestPending = false;

// 请求重开一局
function requestRematch() {
    if (rematchRequestPending) return;

    rematchRequestPending = true;
    const rematchStatusEl = document.getElementById('rematchStatus');
    if (rematchStatusEl) rematchStatusEl.textContent = '等待对方同意...';

    webrtc.sendGameAction('rematch_request', {});
}

// 接受重开一局
function acceptRematch() {
    webrtc.sendGameAction('rematch_accept', {});
    hideRematchModal();
    startRematch();
}

// 拒绝重开一局
function declineRematch() {
    webrtc.sendGameAction('rematch_decline', {});
    hideRematchModal();
}

// 隐藏重开确认弹窗
function hideRematchModal() {
    const modalEl = document.getElementById('rematchModal');
    if (modalEl) modalEl.classList.add('hidden');
}

// 开始重开一局
function startRematch() {
    // 重置游戏状态
    resetGame();

    // 交换颜色（上一局的先手方变为后手方）
    gameState.myColor = gameState.myColor === 'black' ? 'white' : 'black';

    // 更新显示
    const localColorEl = document.getElementById('localColor');
    const remoteColorEl = document.getElementById('remoteColor');
    if (localColorEl) localColorEl.textContent = gameState.myColor === 'black' ? '黑方' : '白方';
    if (remoteColorEl) remoteColorEl.textContent = gameState.myColor === 'black' ? '白方' : '黑方';

    // 隐藏游戏结束弹窗
    const gameOverModalEl = document.getElementById('gameOverModal');
    if (gameOverModalEl) gameOverModalEl.classList.add('hidden');

    // 重置重开请求状态
    rematchRequestPending = false;
    const rematchStatusEl = document.getElementById('rematchStatus');
    if (rematchStatusEl) rematchStatusEl.textContent = '';

    // 更新回合显示
    updateTurnDisplay();
    drawBoard();

    showMessage('新的一局开始！');
}

// 显示重开请求弹窗
function showRematchModal() {
    const modalEl = document.getElementById('rematchModal');
    if (modalEl) modalEl.classList.remove('hidden');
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

        // 放子阶段结束，移除被标记为待捕获的棋子
        removePendingCaptures();

        const canBlackMove = canPlayerMove('black');
        const canWhiteMove = canPlayerMove('white');

        if (!canBlackMove || !canWhiteMove) {
            // 逼子阶段：白方操作
            gameState.gamePhase = 'forced';
            gameState.currentPlayer = 'white';
            gameState.isMyTurn = gameState.myColor === 'white';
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

// ==================== Canvas 绘制函数 ====================

function drawBoard() {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);
    ctx.fillStyle = '#deb887';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    drawGrid();
    drawPieces();
    drawHighlights();
}

function drawGrid() {
    ctx.strokeStyle = '#4a3728';
    ctx.lineWidth = 2;
    
    for (let i = 0; i < boardSize; i++) {
        const start = getPoint(0, i);
        const end = getPoint(boardSize - 1, i);
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
    }
    
    for (let i = 0; i < boardSize; i++) {
        const start = getPoint(i, 0);
        const end = getPoint(i, boardSize - 1);
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
    }
    
    ctx.fillStyle = '#4a3728';
    for (let row = 0; row < boardSize; row++) {
        for (let col = 0; col < boardSize; col++) {
            const point = getPoint(col, row);
            ctx.beginPath();
            ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

function drawPieces() {
    const pieceRadius = cellSize * 0.35;

    for (const piece of gameState.pieces) {
        const point = getPoint(piece.x, piece.y);

        // 只有被标记为 pendingCapture 的棋子才显示红色标记
        if (piece.pendingCapture) {
            ctx.strokeStyle = '#c41e3a';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(point.x, point.y, pieceRadius + 5, 0, Math.PI * 2);
            ctx.stroke();
        }
        
        const gradient = ctx.createRadialGradient(
            point.x - pieceRadius * 0.3,
            point.y - pieceRadius * 0.3,
            0,
            point.x,
            point.y,
            pieceRadius
        );
        
        // 根据玩家视角确定显示颜色
        // 如果我是黑方，black棋子是我的，显示为黑色；white是对手的，显示为白色
        // 如果我是白方，white棋子是我的，显示为黑色；black是对手的，显示为白色
        // 如果 myColor 未设置（本地模式），直接显示原始颜色
        const isMyPiece = gameState.myColor ? piece.color === gameState.myColor : piece.color === 'black';
        
        if (isMyPiece) {
            // 我的棋子 - 使用深色（树叶/绿色系）
            gradient.addColorStop(0, '#e8f5e9');
            gradient.addColorStop(1, '#c8e6c9');
        } else {
            // 对手的棋子 - 使用浅色（花生/黄色系）
            gradient.addColorStop(0, '#fff8e1');
            gradient.addColorStop(1, '#ffecb3');
        }
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(point.x, point.y, pieceRadius, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        
        ctx.font = `${pieceRadius * 1.5}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        // 根据是否自己的棋子显示不同emoji
        if (isMyPiece) {
            ctx.fillText('🍃', point.x, point.y + pieceRadius * 0.1);
        } else {
            ctx.fillText('🥜', point.x, point.y + pieceRadius * 0.1);
        }
    }
}

function drawHighlights() {
    if (gameState.selectedPiece) {
        const point = getPoint(gameState.selectedPiece.x, gameState.selectedPiece.y);
        ctx.strokeStyle = '#FFD700';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(point.x, point.y, cellSize * 0.4, 0, Math.PI * 2);
        ctx.stroke();
    }
    
    if (gameState.lastMove) {
        const fromPoint = getPoint(gameState.lastMove.fromX, gameState.lastMove.fromY);
        const toPoint = getPoint(gameState.lastMove.toX, gameState.lastMove.toY);
        
        ctx.strokeStyle = 'rgba(255, 215, 0, 0.5)';
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(fromPoint.x, fromPoint.y);
        ctx.lineTo(toPoint.x, toPoint.y);
        ctx.stroke();
        ctx.setLineDash([]);
    }
}

// ==================== 辅助函数 ====================

function getPoint(x, y) {
    return {
        x: padding + x * cellSize,
        y: padding + y * cellSize
    };
}

function screenToBoard(screenX, screenY) {
    for (let row = 0; row < boardSize; row++) {
        for (let col = 0; col < boardSize; col++) {
            const point = getPoint(col, row);
            const dist = Math.sqrt((screenX - point.x) ** 2 + (screenY - point.y) ** 2);
            if (dist < cellSize * 0.4) {
                return { x: col, y: row };
            }
        }
    }
    return null;
}

function getPieceAt(x, y) {
    return gameState.pieces.find(p => p.x === x && p.y === y);
}

function removePiece(x, y) {
    const index = gameState.pieces.findIndex(p => p.x === x && p.y === y);
    if (index !== -1) {
        gameState.pieces.splice(index, 1);
        updateCapturedDisplay();
    }
}

function markCapturablePieces() {
    gameState.pieces.forEach(p => {
        p.pendingCapture = (p.color !== gameState.currentPlayer) && !isPieceInFormation(p);
    });
}

function removePendingCaptures() {
    // 真正移除被标记为待捕获的棋子
    gameState.pieces = gameState.pieces.filter(p => !p.pendingCapture);
}

function isPieceInFormation(piece) {
    const formations = checkFormations(piece.x, piece.y, piece.color);
    return formations.length > 0;
}

function canCaptureAt(x, y, attackerColor, isSelfSelection = false) {
    const piece = getPieceAt(x, y);
    if (!piece) return false;

    const opponentColor = attackerColor === 'black' ? 'white' : 'black';

    // 如果是对方指定吃哪颗（全成项情况），允许点击自己的棋子
    if (isSelfSelection) {
        return piece.color === attackerColor;
    }

    // 正常情况：不能吃自己的棋子
    if (piece.color === attackerColor) return false;

    const opponentFormations = getAllFormations(opponentColor);

    const isInFormation = opponentFormations.some(f =>
        f.pieces.some(p => p.x === x && p.y === y)
    );

    if (isInFormation) {
        const opponentPieces = gameState.pieces.filter(p => p.color === opponentColor && !p.pendingCapture);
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

function getAllFormations(color) {
    const formations = [];
    const playerPieces = gameState.pieces.filter(p => p.color === color && !p.pendingCapture);

    for (const piece of playerPieces) {
        const pieceFormations = checkFormations(piece.x, piece.y, color);
        if (pieceFormations.length > 0) {
            formations.push({
                x: piece.x,
                y: piece.y,
                color: color,
                formations: pieceFormations,
                pieces: getFormationPieces(piece.x, piece.y, color, pieceFormations)
            });
        }
    }

    return formations;
}

function getFormationPieces(x, y, color, formations) {
    const pieces = [{ x, y }];
    const directions = [
        { name: 'horizontal', dx: 1, dy: 0 },
        { name: 'vertical', dx: 0, dy: 1 },
        { name: 'diagonal1', dx: 1, dy: 1 },
        { name: 'diagonal2', dx: 1, dy: -1 }
    ];

    for (const formation of formations) {
        for (const dir of directions) {
            const line = getLine(x, y, dir.dx, dir.dy, color);

            if (formation === '通天' && dir.name === 'diagonal1' && line.length === 5) {
                pieces.push(...line);
            }
            if (formation === '大棍' && (dir.name === 'horizontal' || dir.name === 'vertical') && line.length === 5) {
                pieces.push(...line);
            }
            if ((formation === '四斜' || formation === '三斜') && dir.name.startsWith('diagonal') &&
                ((formation === '四斜' && line.length === 4) || (formation === '三斜' && line.length === 3))) {
                if (isEdgeToEdge(line)) {
                    pieces.push(...line);
                }
            }
        }

        if (formation === '小方') {
            // 小方由4个棋子组成，需要找到包含(x,y)的小方
            const smallSquarePieces = getSmallSquarePieces(x, y, color);
            if (smallSquarePieces) {
                pieces.push(...smallSquarePieces);
            }
        }
    }

    // 去重
    return pieces.filter((p, index, self) =>
        index === self.findIndex(t => t.x === p.x && t.y === p.y)
    );
}

function isValidMove(fromX, fromY, toX, toY) {
    const piece = getPieceAt(fromX, fromY);
    if (!piece || piece.color !== gameState.currentPlayer) return false;
    if (getPieceAt(toX, toY)) return false;
    
    const dx = Math.abs(toX - fromX);
    const dy = Math.abs(toY - fromY);
    
    return (dx === 1 && dy === 0) || (dx === 0 && dy === 1);
}

function canPlayerMove(color) {
    const playerPieces = gameState.pieces.filter(p => p.color === color);
    for (const piece of playerPieces) {
        const directions = [[0, 1], [0, -1], [1, 0], [-1, 0]];
        for (const [dx, dy] of directions) {
            const newX = piece.x + dx;
            const newY = piece.y + dy;
            if (newX >= 0 && newX < boardSize && newY >= 0 && newY < boardSize) {
                if (!getPieceAt(newX, newY)) {
                    return true;
                }
            }
        }
    }
    return false;
}

function showMessage(text) {
    const messageEl = document.getElementById('message');
    if (messageEl) {
        messageEl.textContent = text;
        messageEl.style.opacity = '1';
        setTimeout(() => {
            messageEl.style.opacity = '0';
        }, 3000);
    }
}

function updateCapturedDisplay() {
    const blackCount = gameState.pieces.filter(p => p.color === 'black').length;
    const whiteCount = gameState.pieces.filter(p => p.color === 'white').length;
    
    const capturedBlack = 13 - blackCount;
    const capturedWhite = 12 - whiteCount;
    
    const capturedBlackEl = document.getElementById('captured-black');
    const capturedWhiteEl = document.getElementById('captured-white');
    
    if (capturedBlackEl) {
        capturedBlackEl.innerHTML = '🥜'.repeat(capturedBlack) || '<span style="opacity:0.3">无</span>';
    }
    if (capturedWhiteEl) {
        capturedWhiteEl.innerHTML = '🍃'.repeat(capturedWhite) || '<span style="opacity:0.3">无</span>';
    }
}

// ==================== 成项检查函数 ====================

function checkFormations(x, y, color) {
    const formations = [];
    
    if (checkTongtian(x, y, color)) formations.push('通天');
    if (checkBigGun(x, y, color)) formations.push('大棍');
    if (checkFourDiagonal(x, y, color)) formations.push('四斜');
    if (checkThreeDiagonal(x, y, color)) formations.push('三斜');
    if (checkSmallSquare(x, y, color)) formations.push('小方');
    
    return formations;
}

function checkFormationsWithLastMoveRule(x, y, color, fromX, fromY) {
    const formations = checkFormations(x, y, color);

    // 检查"来回溜"规则：当前玩家上一次从 A 走到 B，这一次不能从 B 走回 A 成项
    // 注意：需要找到当前玩家（color）的上一次移动，而不是任意玩家的上一次移动
    const myLastMove = findLastMoveByColor(color);
    if (myLastMove &&
        myLastMove.fromX === x && myLastMove.fromY === y &&  // 当前位置是上一次的起始点
        myLastMove.toX === fromX && myLastMove.toY === fromY) {  // 当前起始点是上一次的终点
        return [];
    }

    return formations;
}

// 查找指定颜色的玩家上一次移动
function findLastMoveByColor(color) {
    // 从 history 中倒序查找该玩家的上一次移动
    // 注意：history 中保存的是移动前的状态，所以 lastMove 是更早的移动
    for (let i = gameState.history.length - 1; i >= 0; i--) {
        const state = gameState.history[i];
        if (state.lastMove && state.lastMove.color === color) {
            return state.lastMove;
        }
    }
    return null;
}

function checkTongtian(x, y, color) {
    const directions = [
        [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4]],
        [[0, 4], [1, 3], [2, 2], [3, 1], [4, 0]]
    ];

    for (const line of directions) {
        if (line.some(([px, py]) => px === x && py === y)) {
            if (line.every(([px, py]) => {
                const piece = getPieceAt(px, py);
                return piece && piece.color === color && !piece.pendingCapture;
            })) {
                return true;
            }
        }
    }
    return false;
}

function checkBigGun(x, y, color) {
    for (let i = 0; i < boardSize; i++) {
        let horizontal = true;
        let vertical = true;

        for (let j = 0; j < boardSize; j++) {
            const hPiece = getPieceAt(j, i);
            const vPiece = getPieceAt(i, j);
            if (!hPiece || hPiece.color !== color || hPiece.pendingCapture) horizontal = false;
            if (!vPiece || vPiece.color !== color || vPiece.pendingCapture) vertical = false;
        }

        if (horizontal && y === i) return true;
        if (vertical && x === i) return true;
    }
    return false;
}

function checkFourDiagonal(x, y, color) {
    // 四斜：四枚棋子以斜方向排列，且两端的两颗子都落在边线上
    // 使用与本地版本相同的逻辑：从落子点向两边延伸检测
    const directions = [
        { dx: 1, dy: 1 },   // 主对角线方向
        { dx: 1, dy: -1 }   // 副对角线方向
    ];

    for (const dir of directions) {
        const line = getLine(x, y, dir.dx, dir.dy, color);
        if (line.length === 4 && isEdgeToEdge(line)) {
            return true;
        }
    }
    return false;
}

function checkThreeDiagonal(x, y, color) {
    // 三斜：三枚棋子以斜方向排列，且两端的两颗子都落在边线上
    // 使用与本地版本相同的逻辑：从落子点向两边延伸检测
    const directions = [
        { dx: 1, dy: 1 },   // 主对角线方向
        { dx: 1, dy: -1 }   // 副对角线方向
    ];

    for (const dir of directions) {
        const line = getLine(x, y, dir.dx, dir.dy, color);
        if (line.length === 3 && isEdgeToEdge(line)) {
            return true;
        }
    }
    return false;
}

// 从指定点向两边延伸获取连线（与本地版本一致）
function getLine(x, y, dx, dy, color) {
    const line = [{ x, y }];

    // 向正方向延伸
    for (let i = 1; i < boardSize; i++) {
        const nx = x + dx * i;
        const ny = y + dy * i;
        if (nx >= 0 && nx < boardSize && ny >= 0 && ny < boardSize) {
            const piece = getPieceAt(nx, ny);
            if (piece && piece.color === color && !piece.pendingCapture) {
                line.push({ x: nx, y: ny });
            } else {
                break;
            }
        } else {
            break;
        }
    }

    // 向反方向延伸
    for (let i = 1; i < boardSize; i++) {
        const nx = x - dx * i;
        const ny = y - dy * i;
        if (nx >= 0 && nx < boardSize && ny >= 0 && ny < boardSize) {
            const piece = getPieceAt(nx, ny);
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

// 检查连线的两端是否都在边线上（与本地版本一致）
function isEdgeToEdge(line) {
    if (line.length < 2) return false;

    const start = line[0];
    const end = line[line.length - 1];

    const startOnEdge = start.x === 0 || start.x === 4 || start.y === 0 || start.y === 4;
    const endOnEdge = end.x === 0 || end.x === 4 || end.y === 0 || end.y === 4;

    return startOnEdge && endOnEdge;
}

function checkSmallSquare(x, y, color) {
    const squares = [
        [[0, 0], [1, 0], [0, 1], [1, 1]],
        [[1, 0], [2, 0], [1, 1], [2, 1]],
        [[2, 0], [3, 0], [2, 1], [3, 1]],
        [[3, 0], [4, 0], [3, 1], [4, 1]],
        [[0, 1], [1, 1], [0, 2], [1, 2]],
        [[1, 1], [2, 1], [1, 2], [2, 2]],
        [[2, 1], [3, 1], [2, 2], [3, 2]],
        [[3, 1], [4, 1], [3, 2], [4, 2]],
        [[0, 2], [1, 2], [0, 3], [1, 3]],
        [[1, 2], [2, 2], [1, 3], [2, 3]],
        [[2, 2], [3, 2], [2, 3], [3, 3]],
        [[3, 2], [4, 2], [3, 3], [4, 3]],
        [[0, 3], [1, 3], [0, 4], [1, 4]],
        [[1, 3], [2, 3], [1, 4], [2, 4]],
        [[2, 3], [3, 3], [2, 4], [3, 4]],
        [[3, 3], [4, 3], [3, 4], [4, 4]]
    ];

    for (const square of squares) {
        if (square.some(([px, py]) => px === x && py === y)) {
            if (square.every(([px, py]) => {
                const piece = getPieceAt(px, py);
                return piece && piece.color === color && !piece.pendingCapture;
            })) {
                return true;
            }
        }
    }
    return false;
}

function getSmallSquarePieces(x, y, color) {
    const squares = [
        [[0, 0], [1, 0], [0, 1], [1, 1]],
        [[1, 0], [2, 0], [1, 1], [2, 1]],
        [[2, 0], [3, 0], [2, 1], [3, 1]],
        [[3, 0], [4, 0], [3, 1], [4, 1]],
        [[0, 1], [1, 1], [0, 2], [1, 2]],
        [[1, 1], [2, 1], [1, 2], [2, 2]],
        [[2, 1], [3, 1], [2, 2], [3, 2]],
        [[3, 1], [4, 1], [3, 2], [4, 2]],
        [[0, 2], [1, 2], [0, 3], [1, 3]],
        [[1, 2], [2, 2], [1, 3], [2, 3]],
        [[2, 2], [3, 2], [2, 3], [3, 3]],
        [[3, 2], [4, 2], [3, 3], [4, 3]],
        [[0, 3], [1, 3], [0, 4], [1, 4]],
        [[1, 3], [2, 3], [1, 4], [2, 4]],
        [[2, 3], [3, 3], [2, 4], [3, 4]],
        [[3, 3], [4, 3], [3, 4], [4, 4]]
    ];

    for (const square of squares) {
        if (square.some(([px, py]) => px === x && py === y)) {
            if (square.every(([px, py]) => {
                const piece = getPieceAt(px, py);
                return piece && piece.color === color;
            })) {
                return square.map(([px, py]) => ({ x: px, y: py }));
            }
        }
    }
    return null;
}
