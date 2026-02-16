// pages/index/index.js
const app = getApp()

Page({
  data: {
    showJoinModal: false,
    showCreateModal: false,
    roomIdInput: '',
    roomId: ''
  },

  onLoad: function (options) {
    // 检查是否通过分享卡片进入
    if (options.roomId) {
      this.joinRoomById(options.roomId)
    }
  },

  onShareAppMessage: function () {
    // 分享房间
    if (this.data.roomId) {
      return {
        title: '来一局五大棍棋！',
        path: `/pages/index/index?roomId=${this.data.roomId}`,
        imageUrl: '/images/share.png'
      }
    }
    return {
      title: '五大棍棋 - 传统棋类游戏',
      path: '/pages/index/index'
    }
  },

  // 创建房间
  createRoom: function () {
    const roomId = this.generateRoomId()
    this.setData({
      roomId: roomId,
      showCreateModal: true
    })

    // 保存房间信息到云数据库
    const db = wx.cloud.database()
    db.collection('rooms').add({
      data: {
        roomId: roomId,
        status: 'waiting',
        creator: {
          openid: app.globalData.openid || 'temp_' + Date.now(),
          nickname: app.globalData.userInfo ? app.globalData.userInfo.nickName : '玩家1',
          avatarUrl: app.globalData.userInfo ? app.globalData.userInfo.avatarUrl : ''
        },
        joiner: null,
        spectators: [],
        createTime: db.serverDate(),
        updateTime: db.serverDate()
      }
    }).then(res => {
      console.log('房间创建成功', res)
      app.globalData.roomId = roomId
      app.globalData.isCreator = true
      app.globalData.playerColor = 'black'
      
      // 监听房间变化
      this.watchRoom(roomId)
    }).catch(err => {
      console.error('房间创建失败', err)
      wx.showToast({
        title: '创建失败',
        icon: 'none'
      })
    })
  },

  // 生成6位房间号
  generateRoomId: function () {
    return Math.floor(100000 + Math.random() * 900000).toString()
  },

  // 监听房间变化
  watchRoom: function (roomId) {
    const db = wx.cloud.database()
    db.collection('rooms').where({
      roomId: roomId
    }).watch({
      onChange: snapshot => {
        console.log('房间变化', snapshot)
        if (snapshot.docs.length > 0) {
          const room = snapshot.docs[0]
          // 如果有对手加入，开始游戏
          if (room.joiner && room.status === 'playing') {
            wx.navigateTo({
              url: `/pages/game/game?roomId=${roomId}`
            })
          }
        }
      },
      onError: err => {
        console.error('监听失败', err)
      }
    })
  },

  // 显示加入房间模态框
  showJoinModal: function () {
    this.setData({
      showJoinModal: true
    })
  },

  // 隐藏加入房间模态框
  hideJoinModal: function () {
    this.setData({
      showJoinModal: false,
      roomIdInput: ''
    })
  },

  // 隐藏创建房间模态框
  hideCreateModal: function () {
    this.setData({
      showCreateModal: false
    })
  },

  // 阻止冒泡
  preventHide: function () {
    // 什么都不做，阻止事件冒泡
  },

  // 输入房间号
  onRoomIdInput: function (e) {
    this.setData({
      roomIdInput: e.detail.value
    })
  },

  // 加入房间
  joinRoom: function () {
    const roomId = this.data.roomIdInput
    if (roomId.length !== 6) {
      wx.showToast({
        title: '请输入6位房间号',
        icon: 'none'
      })
      return
    }
    this.joinRoomById(roomId)
  },

  // 通过房间号加入
  joinRoomById: function (roomId) {
    const db = wx.cloud.database()
    
    // 查询房间
    db.collection('rooms').where({
      roomId: roomId
    }).get().then(res => {
      if (res.data.length === 0) {
        wx.showToast({
          title: '房间不存在',
          icon: 'none'
        })
        return
      }

      const room = res.data[0]
      
      // 判断是加入对战还是围观
      if (!room.joiner) {
        // 加入对战
        this.doJoinRoom(roomId)
      } else {
        // 加入围观
        this.doSpectate(roomId)
      }
    }).catch(err => {
      console.error('查询房间失败', err)
      wx.showToast({
        title: '加入失败',
        icon: 'none'
      })
    })
  },

  // 执行加入房间
  doJoinRoom: function (roomId) {
    const db = wx.cloud.database()
    
    db.collection('rooms').where({
      roomId: roomId
    }).update({
      data: {
        joiner: {
          openid: app.globalData.openid || 'temp_' + Date.now(),
          nickname: app.globalData.userInfo ? app.globalData.userInfo.nickName : '玩家2',
          avatarUrl: app.globalData.userInfo ? app.globalData.userInfo.avatarUrl : ''
        },
        status: 'playing',
        updateTime: db.serverDate()
      }
    }).then(res => {
      console.log('加入成功', res)
      app.globalData.roomId = roomId
      app.globalData.isCreator = false
      app.globalData.playerColor = 'white'
      
      wx.navigateTo({
        url: `/pages/game/game?roomId=${roomId}`
      })
    }).catch(err => {
      console.error('加入失败', err)
      wx.showToast({
        title: '加入失败',
        icon: 'none'
      })
    })
  },

  // 执行围观
  doSpectate: function (roomId) {
    const db = wx.cloud.database()
    
    // 添加围观者
    db.collection('rooms').where({
      roomId: roomId
    }).update({
      data: {
        spectators: db.command.push({
          openid: app.globalData.openid || 'temp_' + Date.now(),
          nickname: app.globalData.userInfo ? app.globalData.userInfo.nickName : '围观者',
          avatarUrl: app.globalData.userInfo ? app.globalData.userInfo.avatarUrl : '',
          joinTime: db.serverDate()
        }),
        updateTime: db.serverDate()
      }
    }).then(res => {
      console.log('围观成功', res)
      app.globalData.roomId = roomId
      app.globalData.isSpectator = true
      
      wx.navigateTo({
        url: `/pages/game/game?roomId=${roomId}&spectator=true`
      })
    }).catch(err => {
      console.error('围观失败', err)
      wx.showToast({
        title: '围观失败',
        icon: 'none'
      })
    })
  },

  // 取消创建
  cancelCreate: function () {
    // 删除房间
    const db = wx.cloud.database()
    db.collection('rooms').where({
      roomId: this.data.roomId
    }).remove().then(() => {
      this.setData({
        showCreateModal: false,
        roomId: ''
      })
    })
  },

  // 跳转到规则页
  goToRules: function () {
    wx.navigateTo({
      url: '/pages/rules/rules'
    })
  }
})
