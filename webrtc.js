/**
 * WebRTC 连接管理模块
 * 用于建立点对点连接，实现游戏数据同步
 */

class WebRTCManager {
    constructor() {
        this.pc = null;
        this.dataChannel = null;
        this.isInitiator = false;
        this.roomId = null;
        this.onMessageCallback = null;
        this.onConnectionCallback = null;
        this.onDisconnectionCallback = null;
        
        // STUN/TURN 服务器配置
        this.iceServers = {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' },
                { urls: 'stun:stun2.l.google.com:19302' }
            ]
        };
    }

    /**
     * 创建房间（作为发起者）
     */
    async createRoom() {
        this.isInitiator = true;
        this.roomId = this.generateRoomId();
        
        try {
            this.pc = new RTCPeerConnection(this.iceServers);
            
            // 创建数据通道
            this.dataChannel = this.pc.createDataChannel('game', {
                ordered: true
            });
            
            this.setupDataChannel(this.dataChannel);
            
            // 监听 ICE 候选
            this.pc.onicecandidate = (event) => {
                if (event.candidate) {
                    console.log('ICE候选:', event.candidate);
                }
            };
            
            // 创建 offer
            const offer = await this.pc.createOffer();
            await this.pc.setLocalDescription(offer);

            // 等待 ICE 收集完成（最多3秒）
            await this.waitForIceGathering(3000);

            // 生成房间信息
            const roomInfo = {
                roomId: this.roomId,
                offer: this.pc.localDescription
            };

            return roomInfo;
        } catch (error) {
            console.error('创建房间失败:', error);
            throw error;
        }
    }

    /**
     * 加入房间（作为应答者）
     */
    async joinRoom(roomInfo) {
        this.isInitiator = false;
        this.roomId = roomInfo.roomId;
        
        try {
            this.pc = new RTCPeerConnection(this.iceServers);
            
            // 监听数据通道
            this.pc.ondatachannel = (event) => {
                this.dataChannel = event.channel;
                this.setupDataChannel(this.dataChannel);
            };
            
            // 监听 ICE 候选
            this.pc.onicecandidate = (event) => {
                if (event.candidate) {
                    console.log('ICE候选:', event.candidate);
                }
            };
            
            // 设置远端描述（offer）
            await this.pc.setRemoteDescription(new RTCSessionDescription(roomInfo.offer));
            
            // 创建 answer
            const answer = await this.pc.createAnswer();
            await this.pc.setLocalDescription(answer);

            // 等待 ICE 收集完成（最多3秒）
            await this.waitForIceGathering(3000);

            return {
                roomId: this.roomId,
                answer: this.pc.localDescription
            };
        } catch (error) {
            console.error('加入房间失败:', error);
            throw error;
        }
    }

    /**
     * 从 localStorage 恢复连接状态并完成连接
     * 房主创建房间后会保存状态到 localStorage，点击链接B时从中恢复
     */
    async restoreFromStorageAndComplete(roomId, answer) {
        this.isInitiator = true;
        this.roomId = roomId;
        
        try {
            // 从 localStorage 恢复之前创建的 RTCPeerConnection 状态
            const savedState = localStorage.getItem(`webrtc_room_${roomId}`);
            if (!savedState) {
                throw new Error('房间状态已丢失，请重新创建房间');
            }
            
            const state = JSON.parse(savedState);
            
            // 重新创建连接
            this.pc = new RTCPeerConnection(this.iceServers);
            
            // 创建数据通道
            this.dataChannel = this.pc.createDataChannel('game', {
                ordered: true
            });
            
            this.setupDataChannel(this.dataChannel);
            
            // 监听 ICE 候选
            this.pc.onicecandidate = (event) => {
                if (event.candidate) {
                    console.log('ICE候选:', event.candidate);
                }
            };
            
            // 恢复之前的 offer
            await this.pc.setLocalDescription(new RTCSessionDescription(state.offer));
            
            // 设置 answer
            await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
            
            // 清理 localStorage
            localStorage.removeItem(`webrtc_room_${roomId}`);
            
        } catch (error) {
            console.error('恢复连接失败:', error);
            throw error;
        }
    }
    
    /**
     * 保存房间状态到 localStorage
     */
    saveRoomState() {
        if (!this.isInitiator || !this.pc || !this.pc.localDescription) {
            return;
        }
        
        const state = {
            roomId: this.roomId,
            offer: this.pc.localDescription.toJSON(),
            timestamp: Date.now()
        };
        
        localStorage.setItem(`webrtc_room_${this.roomId}`, JSON.stringify(state));
        
        // 设置过期时间（10分钟后自动清理）
        setTimeout(() => {
            localStorage.removeItem(`webrtc_room_${this.roomId}`);
        }, 10 * 60 * 1000);
    }

    /**
     * 完成连接（发起者接收 answer）
     */
    async completeConnection(answer) {
        if (!this.isInitiator) {
            throw new Error('只有发起者可以完成连接');
        }
        
        try {
            await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
        } catch (error) {
            console.error('完成连接失败:', error);
            throw error;
        }
    }

    /**
     * 设置数据通道
     */
    setupDataChannel(channel) {
        channel.onopen = () => {
            console.log('数据通道已打开');
            if (this.onConnectionCallback) {
                this.onConnectionCallback();
            }
        };
        
        channel.onclose = () => {
            console.log('数据通道已关闭');
            if (this.onDisconnectionCallback) {
                this.onDisconnectionCallback();
            }
        };
        
        channel.onerror = (error) => {
            console.error('数据通道错误:', error);
        };
        
        channel.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                console.log('收到消息:', data);
                if (this.onMessageCallback) {
                    this.onMessageCallback(data);
                }
            } catch (error) {
                console.error('解析消息失败:', error);
            }
        };
    }

    /**
     * 等待 ICE 收集完成
     * @param {number} timeout 超时时间（毫秒），默认10000
     */
    waitForIceGathering(timeout = 10000) {
        return new Promise((resolve) => {
            if (this.pc.iceGatheringState === 'complete') {
                resolve();
            } else {
                const checkState = () => {
                    if (this.pc.iceGatheringState === 'complete') {
                        this.pc.removeEventListener('icegatheringstatechange', checkState);
                        resolve();
                    }
                };
                this.pc.addEventListener('icegatheringstatechange', checkState);

                // 超时处理
                setTimeout(() => {
                    this.pc.removeEventListener('icegatheringstatechange', checkState);
                    resolve();
                }, timeout);
            }
        });
    }

    /**
     * 发送消息
     */
    sendMessage(type, data) {
        if (this.dataChannel && this.dataChannel.readyState === 'open') {
            const message = {
                type: type,
                data: data,
                timestamp: Date.now()
            };
            this.dataChannel.send(JSON.stringify(message));
            return true;
        }
        return false;
    }

    /**
     * 发送游戏动作
     */
    sendGameAction(action, payload) {
        return this.sendMessage('game', {
            action: action,
            payload: payload
        });
    }

    /**
     * 发送聊天消息
     */
    sendChat(message) {
        return this.sendMessage('chat', {
            text: message
        });
    }

    /**
     * 设置消息回调
     */
    onMessage(callback) {
        this.onMessageCallback = callback;
    }

    /**
     * 设置连接成功回调
     */
    onConnection(callback) {
        this.onConnectionCallback = callback;
    }

    /**
     * 设置断开连接回调
     */
    onDisconnection(callback) {
        this.onDisconnectionCallback = callback;
    }

    /**
     * 生成房间 ID
     */
    generateRoomId() {
        return Math.floor(100000 + Math.random() * 900000).toString();
    }

    /**
     * 获取连接状态
     */
    getConnectionState() {
        if (!this.dataChannel) return 'new';
        return this.dataChannel.readyState;
    }

    /**
     * 是否已连接
     */
    isConnected() {
        return this.dataChannel && this.dataChannel.readyState === 'open';
    }

    /**
     * 关闭连接
     */
    close() {
        if (this.dataChannel) {
            this.dataChannel.close();
            this.dataChannel = null;
        }
        if (this.pc) {
            this.pc.close();
            this.pc = null;
        }
    }

    /**
     * 序列化房间信息（用于分享）
     */
    serializeRoomInfo(roomInfo) {
        return btoa(JSON.stringify(roomInfo));
    }

    /**
     * 反序列化房间信息
     */
    deserializeRoomInfo(serialized) {
        try {
            return JSON.parse(atob(serialized));
        } catch (error) {
            console.error('解析房间信息失败:', error);
            return null;
        }
    }
}

// 导出模块
if (typeof module !== 'undefined' && module.exports) {
    module.exports = WebRTCManager;
}
