// pages/game/game.js
const app = getApp()

Page({
  data: {
    roomId: '',
    isSpectator: false,
    creator: {},
    joiner: {},
    spectators: [],
    spectatorCount: 0,
    gamePhase: 'placement',
    currentPlayer: 'black',
    blackCount: 13,
    whiteCount: 12,
    message: '',
    gameOver: false,
    winnerText: '',
    gameOverMessage: '',
    canUndo: false,
    capturedBlack: [],
    capturedWhite: []
  },

  // 游戏状态
  gameState: {
    pieces: [],
    placedCount: { black: 0, white: 0 },
    selectedPiece: null,
    pendingCaptures: [],
    lastMove: null,
    history: []
  },

  // Canvas 相关
  canvas: null,
  ctx: null,
  canvasWidth: 450,
  canvasHeight: 450,
  padding: 40,
  boardSize: 5,
  cellSize: 0,

  onLoad: function (options) {
    const roomId = options.roomId
    const isSpectator = options.spectator === 'true'
    
    this.setData({
      roomId: roomId,
      isSpectator: isSpectator
    })

    // 初始化 Canvas
    this.initCanvas()
    
    // 加载房间数据
    this.loadRoomData(roomId)
    
    // 监听房间变化
    this.watchRoom(roomId)
  },

  onReady: function () {
    // 页面渲染完成后初始化棋盘
    setTimeout(() => {
      this.drawBoard()
    }, 100)
  },

  // 初始化 Canvas
  initCanvas: function () {
    const query = wx.createSelectorQuery()
    query.select('#gameCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (res[0]) {
          this.canvas = res[0].node
          this.ctx = this.canvas.getContext('2d')
          
          // 设置 Canvas 尺寸
          this.canvas.width = this.canvasWidth
          this.canvas.height = this.canvasHeight
          
          // 计算格子大小
          this.cellSize = (this.canvasWidth - 2 * this.padding) / (this.boardSize - 1)
          
          // 绘制棋盘
          this.drawBoard()
        }
      })
  },

  // 绘制棋盘
  drawBoard: function () {
    if (!this.ctx) return
    
    const ctx = this.ctx
    const width = this.canvasWidth
    const height = this.canvasHeight
    const padding = this.padding
    const cellSize = this.cellSize

    // 清空画布
    ctx.fillStyle = '#deb887'
    ctx.fillRect(0, 0, width, height)

    // 绘制边框
    ctx.strokeStyle = '#4a3728'
    ctx.lineWidth = 3
    ctx.strokeRect(padding, padding, width - 2 * padding, height - 2 * padding)

    // 绘制横线
    ctx.lineWidth = 2
    for (let i = 0; i < this.boardSize; i++) {
      const y = padding + i * cellSize
      ctx.beginPath()
      ctx.moveTo(padding, y)
      ctx.lineTo(width - padding, y)
      ctx.stroke()
    }

    // 绘制竖线
    for (let i = 0; i < this.boardSize; i++) {
      const x = padding + i * cellSize
      ctx.beginPath()
      ctx.moveTo(x, padding)
      ctx.lineTo(x, height - padding)
      ctx.stroke()
    }

    // 绘制交叉点
    ctx.fillStyle = '#4a3728'
    for (let row = 0; row < this.boardSize; row++) {
      for (let col = 0; col < this.boardSize; col++) {
        const point = this.getPoint(col, row)
        ctx.beginPath()
        ctx.arc(point.x, point.y, 4, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // 绘制棋子
    this.drawPieces()
  },

  // 获取交叉点坐标
  getPoint: function (col, row) {
    return {
      x: this.padding + col * this.cellSize,
      y: this.padding + row * this.cellSize
    }
  },

  // 绘制棋子
  drawPieces: function () {
    if (!this.ctx) return
    
    const ctx = this.ctx
    const pieceRadius = this.cellSize * 0.35

    for (const piece of this.gameState.pieces) {
      const point = this.getPoint(piece.x, piece.y)

      // 绘制选中高亮
      if (this.gameState.selectedPiece && 
          this.gameState.selectedPiece.x === piece.x && 
          this.gameState.selectedPiece.y === piece.y) {
        ctx.strokeStyle = '#ffc107'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.arc(point.x, point.y, pieceRadius + 5, 0, Math.PI * 2)
        ctx.stroke()
      }

      // 绘制待吃标记
      if (piece.pendingCapture) {
        ctx.strokeStyle = '#c41e3a'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(point.x, point.y, pieceRadius + 5, 0, Math.PI * 2)
        ctx.stroke()
      }

      // 绘制棋子背景
      ctx.fillStyle = piece.color === 'black' ? '#e8f5e9' : '#fff8e1'
      ctx.beginPath()
      ctx.arc(point.x, point.y, pieceRadius, 0, Math.PI * 2)
      ctx.fill()

      ctx.strokeStyle = '#333'
      ctx.lineWidth = 1.5
      ctx.stroke()

      // 绘制 emoji
      ctx.font = `${pieceRadius * 1.5}px Arial`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      
      if (piece.color === 'black') {
        ctx.fillText('🍃', point.x, point.y + pieceRadius * 0.1)
      } else {
        ctx.fillText('🥜', point.x, point.y + pieceRadius * 0.1)
      }
    }

    // 绘制可移动位置提示
    if (this.gameState.selectedPiece && this.data.gamePhase === 'movement') {
      const adjacent = this.getAdjacentPoints(this.gameState.selectedPiece.x, this.gameState.selectedPiece.y)
      ctx.fillStyle = 'rgba(255, 193, 7, 0.5)'
      
      for (const adj of adjacent) {
        if (!this.getPieceAt(adj.x, adj.y)) {
          const adjPoint = this.getPoint(adj.x, adj.y)
          ctx.beginPath()
          ctx.arc(adjPoint.x, adjPoint.y, this.cellSize * 0.15, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
  },

  // 获取相邻点
  getAdjacentPoints: function (x, y) {
    const adjacent = []
    const directions = [
      [-1, -1], [0, -1], [1, -1],
      [-1, 0],           [1, 0],
      [-1, 1],  [0, 1],  [1, 1]
    ]
    
    for (const [dx, dy] of directions) {
      const newX = x + dx
      const newY = y + dy
      if (newX >= 0 && newX < this.boardSize && newY >= 0 && newY < this.boardSize) {
        adjacent.push({ x: newX, y: newY })
      }
    }
    return adjacent
  },

  // 获取指定位置的棋子
  getPieceAt: function (x, y) {
    return this.gameState.pieces.find(p => p.x === x && p.y === y)
  },

  // 处理触摸事件
  onCanvasTouch: function (e) {
    if (this.data.isSpectator || this.data.gameOver) return
    
    // 检查是否轮到当前玩家
    const isMyTurn = this.data.currentPlayer === app.globalData.playerColor
    if (!isMyTurn) {
      this.showMessage('请等待对方走棋')
      return
    }

    const touch = e.touches[0]
    const rect = e.currentTarget.getBoundingClientRect()
    const x = touch.clientX - rect.left
    const y = touch.clientY - rect.top

    // 转换为棋盘坐标
    const boardPos = this.screenToBoard(x, y)
    if (!boardPos) return

    // 根据游戏阶段处理
    if (this.data.gamePhase === 'placement') {
      this.handlePlacement(boardPos.x, boardPos.y)
    } else if (this.data.gamePhase === 'movement' || this.data.gamePhase === 'forced') {
      this.handleMovement(boardPos.x, boardPos.y)
    }
  },

  // 屏幕坐标转棋盘坐标
  screenToBoard: function (screenX, screenY) {
    const scale = this.canvasWidth / 450 // 假设显示宽度为450rpx
    const canvasX = screenX * scale
    const canvasY = screenY * scale
    
    const col = Math.round((canvasX - this.padding) / this.cellSize)
    const row = Math.round((canvasY - this.padding) / this.cellSize)
    
    if (col >= 0 && col < this.boardSize && row >= 0 && row < this.boardSize) {
      return { x: col, y: row }
    }
    return null
  },

  // 处理放子
  handlePlacement: function (x, y) {
    // 检查位置是否已被占用
    if (this.getPieceAt(x, y)) {
      this.showMessage('该位置已有棋子')
      return
    }

    // 保存状态
    this.saveState()

    // 放置棋子
    const piece = {
      x: x,
      y: y,
      color: this.data.currentPlayer
    }
    this.gameState.pieces.push(piece)
    this.gameState.placedCount[this.data.currentPlayer]++

    // 检查成项
    const formations = this.checkFormations(x, y, this.data.currentPlayer)
    if (formations.length > 0) {
      this.showMessage(`成项: ${formations.join(', ')}！请选择对方棋子`)
      this.gameState.pendingCaptures.push({
        x, y,
        color: this.data.currentPlayer,
        formations: formations
      })
      // 标记可吃的棋子
      this.markCapturablePieces()
    } else {
      // 切换回合
      this.switchTurn()
      this.checkPhaseTransition()
    }

    // 更新显示
    this.drawBoard()
    this.updateGameState()
  },

  // 处理走子
  handleMovement: function (x, y) {
    // 逼子阶段
    if (this.data.gamePhase === 'forced') {
      const piece = this.getPieceAt(x, y)
      if (piece && piece.color === 'black') {
        // 移除黑子
        this.removePiece(x, y)
        this.setData({ gamePhase: 'movement' })
        this.showMessage('逼子完成，进入走子阶段')
        this.drawBoard()
        this.updateGameState()
      } else {
        this.showMessage('请选择黑方棋子移除')
      }
      return
    }

    // 吃子阶段
    if (this.gameState.pendingCaptures.length > 0) {
      const capture = this.gameState.pendingCaptures[0]
      const piece = this.getPieceAt(x, y)
      
      if (piece && piece.color !== capture.color && !piece.pendingCapture) {
        if (this.executeCapture(x, y, capture.color, false)) {
          this.gameState.pendingCaptures.shift()
          this.removePendingCaptures()
          
          if (this.gameState.pendingCaptures.length === 0) {
            this.switchTurn()
            this.checkWinCondition()
          }
          
          this.drawBoard()
          this.updateGameState()
        }
      } else {
        this.showMessage('请选择对方未成项的棋子')
      }
      return
    }

    // 正常走子
    const clickedPiece = this.getPieceAt(x, y)

    if (this.gameState.selectedPiece) {
      if (clickedPiece && clickedPiece.color === this.data.currentPlayer) {
        this.gameState.selectedPiece = clickedPiece
        this.drawBoard()
        return
      }

      if (this.isValidMove(this.gameState.selectedPiece.x, this.gameState.selectedPiece.y, x, y)) {
        this.saveState()

        const oldX = this.gameState.selectedPiece.x
        const oldY = this.gameState.selectedPiece.y

        // 移动棋子
        this.gameState.selectedPiece.x = x
        this.gameState.selectedPiece.y = y

        // 检查成项（考虑来回溜规则）
        const formations = this.checkFormationsWithLastMoveRule(x, y, this.data.currentPlayer, oldX, oldY)
        if (formations.length > 0) {
          this.showMessage(`成项: ${formations.join(', ')}！请选择对方棋子`)
          this.gameState.pendingCaptures.push({
            x, y,
            color: this.data.currentPlayer,
            formations: formations
          })
          this.gameState.selectedPiece = null
          this.markCapturablePieces()
        } else {
          this.gameState.selectedPiece = null
          this.gameState.lastMove = { fromX: oldX, fromY: oldY, toX: x, toY: y, color: this.data.currentPlayer }
          this.switchTurn()
          this.checkWinCondition()
        }

        this.drawBoard()
        this.updateGameState()
      } else {
        this.showMessage('无效的移动')
      }
    } else {
      if (clickedPiece && clickedPiece.color === this.data.currentPlayer) {
        this.gameState.selectedPiece = clickedPiece
        this.drawBoard()
      }
    }
  },

  // 检查移动是否有效
  isValidMove: function (fromX, fromY, toX, toY) {
    const dx = Math.abs(toX - fromX)
    const dy = Math.abs(toY - fromY)
    
    // 只能移动到相邻的空白点
    if (dx > 1 || dy > 1 || (dx === 0 && dy === 0)) {
      return false
    }
    
    // 目标位置必须为空
    if (this.getPieceAt(toX, toY)) {
      return false
    }
    
    return true
  },

  // 检查成项（考虑来回溜规则）
  checkFormationsWithLastMoveRule: function (x, y, color, fromX, fromY) {
    if (this.gameState.lastMove && this.gameState.lastMove.color === color) {
      if (this.gameState.lastMove.toX === fromX && this.gameState.lastMove.toY === fromY &&
          this.gameState.lastMove.fromX === x && this.gameState.lastMove.fromY === y) {
        return []
      }
    }
    return this.checkFormations(x, y, color)
  },

  // 检查成项
  checkFormations: function (x, y, color) {
    const formations = []
    
    // 检查通天（对角线）
    if (this.checkTongtian(color)) formations.push('通天')
    
    // 检查大棍（横竖线）
    if (this.checkBigStick(x, y, color)) formations.push('大棍')
    
    // 检查四斜
    if (this.checkFourDiagonal(x, y, color)) formations.push('四斜')
    
    // 检查三斜
    if (this.checkThreeDiagonal(x, y, color)) formations.push('三斜')
    
    // 检查小方
    if (this.checkSmallSquare(x, y, color)) formations.push('小方')
    
    return formations
  },

  // 检查通天
  checkTongtian: function (color) {
    const diag1 = [[0,0], [1,1], [2,2], [3,3], [4,4]]
    const diag2 = [[0,4], [1,3], [2,2], [3,1], [4,0]]
    
    return this.checkLine(diag1, color) || this.checkLine(diag2, color)
  },

  // 检查大棍
  checkBigStick: function (x, y, color) {
    // 检查横向
    const row = []
    for (let i = 0; i < 5; i++) row.push([i, y])
    if (this.checkLine(row, color)) return true
    
    // 检查纵向
    const col = []
    for (let i = 0; i < 5; i++) col.push([x, i])
    if (this.checkLine(col, color)) return true
    
    return false
  },

  // 检查四斜
  checkFourDiagonal: function (x, y, color) {
    const diagonals = [
      [[0,1], [1,2], [2,3], [3,4]],
      [[1,0], [2,1], [3,2], [4,3]],
      [[0,3], [1,2], [2,1], [3,0]],
      [[1,4], [2,3], [3,2], [4,1]]
    ]
    
    for (const diag of diagonals) {
      if (diag.some(([dx, dy]) => dx === x && dy === y)) {
        if (this.checkLine(diag, color)) return true
      }
    }
    return false
  },

  // 检查三斜
  checkThreeDiagonal: function (x, y, color) {
    const diagonals = [
      [[0,2], [1,3], [2,4]],
      [[2,0], [3,1], [4,2]],
      [[0,2], [1,1], [2,0]],
      [[2,4], [3,3], [4,2]]
    ]
    
    for (const diag of diagonals) {
      if (diag.some(([dx, dy]) => dx === x && dy === y)) {
        if (this.checkLine(diag, color)) return true
      }
    }
    return false
  },

  // 检查小方
  checkSmallSquare: function (x, y, color) {
    const squares = [
      [[0,0], [1,0], [0,1], [1,1]],
      [[1,0], [2,0], [1,1], [2,1]],
      [[2,0], [3,0], [2,1], [3,1]],
      [[3,0], [4,0], [3,1], [4,1]],
      [[0,1], [1,1], [0,2], [1,2]],
      [[1,1], [2,1], [1,2], [2,2]],
      [[2,1], [3,1], [2,2], [3,2]],
      [[3,1], [4,1], [3,2], [4,2]],
      [[0,2], [1,2], [0,3], [1,3]],
      [[1,2], [2,2], [1,3], [2,3]],
      [[2,2], [3,2], [2,3], [3,3]],
      [[3,2], [4,2], [3,3], [4,3]],
      [[0,3], [1,3], [0,4], [1,4]],
      [[1,3], [2,3], [1,4], [2,4]],
      [[2,3], [3,3], [2,4], [3,4]],
      [[3,3], [4,3], [3,4], [4,4]]
    ]
    
    for (const square of squares) {
      if (square.some(([sx, sy]) => sx === x && sy === y)) {
        if (this.checkLine(square, color)) return true
      }
    }
    return false
  },

  // 检查一条线上的棋子是否都是指定颜色
  checkLine: function (points, color) {
    return points.every(([x, y]) => {
      const piece = this.getPieceAt(x, y)
      return piece && piece.color === color
    })
  },

  // 标记可吃的棋子
  markCapturablePieces: function () {
    for (const piece of this.gameState.pieces) {
      piece.pendingCapture = false
    }
    
    for (const capture of this.gameState.pendingCaptures) {
      const opponentColor = capture.color === 'black' ? 'white' : 'black'
      const opponentPieces = this.gameState.pieces.filter(p => p.color === opponentColor)
      
      const formations = this.getAllFormations(opponentColor)
      const inFormation = new Set()
      
      for (const f of formations) {
        for (const p of f.pieces) {
          inFormation.add(`${p.x},${p.y}`)
        }
      }
      
      for (const piece of opponentPieces) {
        if (!inFormation.has(`${piece.x},${piece.y}`) || opponentPieces.length === formations.length * 4) {
          piece.pendingCapture = true
        }
      }
    }
  },

  // 获取所有成项
  getAllFormations: function (color) {
    const formations = []
    
    // 通天
    if (this.checkTongtian(color)) {
      formations.push({ type: '通天', pieces: this.getTongtianPieces(color) })
    }
    
    // 其他成项...
    
    return formations
  },

  // 获取通天棋子
  getTongtianPieces: function (color) {
    const diag1 = [[0,0], [1,1], [2,2], [3,3], [4,4]]
    const diag2 = [[0,4], [1,3], [2,2], [3,1], [4,0]]
    
    if (this.checkLine(diag1, color)) {
      return diag1.map(([x, y]) => this.getPieceAt(x, y)).filter(p => p)
    }
    if (this.checkLine(diag2, color)) {
      return diag2.map(([x, y]) => this.getPieceAt(x, y)).filter(p => p)
    }
    return []
  },

  // 执行吃子
  executeCapture: function (x, y, attackerColor, isPlacementPhase) {
    const piece = this.getPieceAt(x, y)
    if (!piece) return false

    if (piece.color === attackerColor) {
      this.showMessage('不能吃自己的棋子')
      return false
    }

    if (isPlacementPhase) {
      piece.pendingCapture = true
      if (attackerColor === 'black') {
        this.setData({ capturedWhite: [...this.data.capturedWhite, piece] })
      } else {
        this.setData({ capturedBlack: [...this.data.capturedBlack, piece] })
      }
    } else {
      this.removePiece(x, y)
      if (attackerColor === 'black') {
        this.setData({ 
          capturedWhite: [...this.data.capturedWhite, piece],
          whiteCount: this.data.whiteCount - 1
        })
      } else {
        this.setData({ 
          capturedBlack: [...this.data.capturedBlack, piece],
          blackCount: this.data.blackCount - 1
        })
      }
    }

    return true
  },

  // 移除棋子
  removePiece: function (x, y) {
    const index = this.gameState.pieces.findIndex(p => p.x === x && p.y === y)
    if (index > -1) {
      this.gameState.pieces.splice(index, 1)
    }
  },

  // 移除待吃标记
  removePendingCaptures: function () {
    for (const piece of this.gameState.pieces) {
      if (piece.pendingCapture) {
        this.removePiece(piece.x, piece.y)
      }
    }
  },

  // 切换回合
  switchTurn: function () {
    this.setData({
      currentPlayer: this.data.currentPlayer === 'black' ? 'white' : 'black'
    })
  },

  // 检查阶段转换
  checkPhaseTransition: function () {
    const totalPlaced = this.gameState.placedCount.black + this.gameState.placedCount.white
    const maxPieces = 25

    if (totalPlaced >= maxPieces) {
      if (this.gameState.pendingCaptures.length > 0) {
        this.showMessage('请先处理成项吃子')
      } else {
        this.removePendingCaptures()

        const canBlackMove = this.canPlayerMove('black')
        const canWhiteMove = this.canPlayerMove('white')

        if (!canBlackMove || !canWhiteMove) {
          this.setData({ gamePhase: 'forced' })
          this.showMessage('逼子阶段：白方请选择一枚黑子移除')
        } else {
          this.setData({ 
            gamePhase: 'movement',
            currentPlayer: 'white'
          })
          this.showMessage('走子阶段：白方先行')
        }
      }
    }
  },

  // 检查玩家是否能移动
  canPlayerMove: function (color) {
    const playerPieces = this.gameState.pieces.filter(p => p.color === color)
    for (const piece of playerPieces) {
      const adjacent = this.getAdjacentPoints(piece.x, piece.y)
      for (const adj of adjacent) {
        if (!this.getPieceAt(adj.x, adj.y)) {
          return true
        }
      }
    }
    return false
  },

  // 检查胜负
  checkWinCondition: function () {
    if (this.data.gamePhase !== 'movement') return

    const blackCount = this.gameState.pieces.filter(p => p.color === 'black').length
    const whiteCount = this.gameState.pieces.filter(p => p.color === 'white').length

    if (blackCount <= 2) {
      this.endGame('white', '黑方棋子少于3枚，白方获胜！')
    } else if (whiteCount <= 2) {
      this.endGame('black', '白方棋子少于3枚，黑方获胜！')
    }
  },

  // 结束游戏
  endGame: function (winner, message) {
    this.setData({
      gameOver: true,
      winnerText: winner === 'black' ? '黑方获胜！' : '白方获胜！',
      gameOverMessage: message
    })
  },

  // 保存状态
  saveState: function () {
    this.gameState.history.push({
      pieces: JSON.parse(JSON.stringify(this.gameState.pieces)),
      currentPlayer: this.data.currentPlayer,
      gamePhase: this.data.gamePhase
    })
    this.setData({ canUndo: true })
  },

  // 悔棋
  undoMove: function () {
    if (this.gameState.history.length === 0) return
    
    const state = this.gameState.history.pop()
    this.gameState.pieces = state.pieces
    this.setData({
      currentPlayer: state.currentPlayer,
      gamePhase: state.gamePhase,
      canUndo: this.gameState.history.length > 0
    })
    
    this.drawBoard()
    this.updateGameState()
  },

  // 认输
  surrender: function () {
    wx.showModal({
      title: '确认认输',
      content: '确定要认输吗？',
      success: (res) => {
        if (res.confirm) {
          const winner = app.globalData.playerColor === 'black' ? 'white' : 'black'
          this.endGame(winner, '对方认输')
        }
      }
    })
  },

  // 返回首页
  goBack: function () {
    wx.navigateBack()
  },

  // 显示消息
  showMessage: function (msg) {
    this.setData({ message: msg })
    setTimeout(() => {
      this.setData({ message: '' })
    }, 3000)
  },

  // 加载房间数据
  loadRoomData: function (roomId) {
    const db = wx.cloud.database()
    db.collection('rooms').where({
      roomId: roomId
    }).get().then(res => {
      if (res.data.length > 0) {
        const room = res.data[0]
        this.setData({
          creator: room.creator || {},
          joiner: room.joiner || {},
          spectators: room.spectators || [],
          spectatorCount: (room.spectators || []).length
        })
        
        // 如果有游戏状态，恢复游戏
        if (room.gameState) {
          this.restoreGameState(room.gameState)
        }
      }
    })
  },

  // 监听房间变化
  watchRoom: function (roomId) {
    const db = wx.cloud.database()
    db.collection('rooms').where({
      roomId: roomId
    }).watch({
      onChange: snapshot => {
        if (snapshot.docs.length > 0) {
          const room = snapshot.docs[0]
          this.setData({
            creator: room.creator || {},
            joiner: room.joiner || {},
            spectators: room.spectators || [],
            spectatorCount: (room.spectators || []).length
          })
          
          // 更新游戏状态
          if (room.gameState) {
            this.restoreGameState(room.gameState)
          }
        }
      },
      onError: err => {
        console.error('监听失败', err)
      }
    })
  },

  // 恢复游戏状态
  restoreGameState: function (gameState) {
    this.gameState.pieces = gameState.pieces || []
    this.gameState.placedCount = gameState.placedCount || { black: 0, white: 0 }
    this.gameState.lastMove = gameState.lastMove || null
    
    this.setData({
      gamePhase: gameState.phase || 'placement',
      currentPlayer: gameState.currentPlayer || 'black',
      blackCount: 13 - (gameState.capturedBlack || []).length,
      whiteCount: 12 - (gameState.capturedWhite || []).length,
      capturedBlack: gameState.capturedBlack || [],
      capturedWhite: gameState.capturedWhite || []
    })
    
    this.drawBoard()
  },

  // 更新游戏状态到云端
  updateGameState: function () {
    if (this.data.isSpectator) return
    
    const db = wx.cloud.database()
    db.collection('rooms').where({
      roomId: this.data.roomId
    }).update({
      data: {
        gameState: {
          phase: this.data.gamePhase,
          currentPlayer: this.data.currentPlayer,
          pieces: this.gameState.pieces,
          placedCount: this.gameState.placedCount,
          capturedBlack: this.data.capturedBlack,
          capturedWhite: this.data.capturedWhite,
          lastMove: this.gameState.lastMove
        },
        updateTime: db.serverDate()
      }
    })
  }
})
