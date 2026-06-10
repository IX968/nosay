import { WebSocketServer, WebSocket } from 'ws'
import { IncomingMessage } from 'node:http'
import { randomUUID } from 'node:crypto'

// —— OneBot11 事件类型（仅取用到的字段）——
export interface OneBotEvent {
  post_type: string
  message_type?: string       // group / private
  sub_type?: string
  message_id?: number
  group_id?: number
  user_id?: number
  raw_message?: string
  message?: any               // string 或 段数组
  sender?: { user_id?: number; nickname?: string; card?: string }
  self_id?: number
  meta_event_type?: string
}

export interface GroupMessage {
  messageId: string
  guildId: string
  userId: string
  userName: string
  rawText: string
}

type ApiResponse = { status: string; retcode: number; data: any; echo: string }

/**
 * OneBot11 反向 WS 连接器（裸 ws 实现）
 * - LLBot 作为客户端连入；本类作为服务端
 * - 收事件：onGroupMessage 回调
 * - 调 API：callApi(action, params) -> Promise<data>
 * 已用诊断验证：LLBot(LLOneBot) 发 x-self-id / x-client-role 头，发送 post_type 事件，
 *   API 调用走 {action, params, echo}，响应带相同 echo。
 */
export class OneBotConnector {
  private wss: WebSocketServer
  private socket: WebSocket | null = null
  private pending = new Map<string, { resolve: (v: any) => void; reject: (e: any) => void; timer: NodeJS.Timeout }>()
  private apiTimeout = 30000

  onGroupMessage?: (msg: GroupMessage, raw: OneBotEvent) => void
  onStatus?: (text: string) => void
  onConnected?: () => void

  constructor(
    private opts: { host: string; port: number; path: string; token: string },
  ) {
    this.wss = new WebSocketServer({ host: opts.host, port: opts.port, path: opts.path })
    this.wss.on('connection', (ws, req) => this.handleConnection(ws, req))
    this.wss.on('listening', () => {
      this.onStatus?.(`OneBot WS 监听 ws://${opts.host}:${opts.port}${opts.path}`)
    })
    this.wss.on('error', (e) => this.onStatus?.(`WS 服务器错误: ${e.message}`))
  }

  private handleConnection(ws: WebSocket, req: IncomingMessage) {
    // token 校验（仅在配置了 token 时）
    if (this.opts.token) {
      const auth = req.headers['authorization'] || ''
      const expected = `Bearer ${this.opts.token}`
      if (auth !== expected && auth !== `Token ${this.opts.token}`) {
        this.onStatus?.('拒绝连接：token 不匹配')
        ws.close(1008, 'unauthorized')
        return
      }
    }

    const selfId = req.headers['x-self-id']
    this.onStatus?.(`LLBot 已连接 (self-id=${selfId})`)

    // 多连接处理：新连接替换旧连接，旧的优雅关闭（不打断业务）
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.onStatus?.('检测到新连接，替换旧连接')
      try { this.socket.removeAllListeners() } catch {}
      try { this.socket.close(1000, 'replaced') } catch {}
    }
    this.socket = ws

    ws.on('message', (data) => this.handleMessage(data.toString()))
    ws.on('close', (code) => {
      if (this.socket === ws) this.socket = null
      this.onStatus?.(`LLBot 连接关闭 code=${code}`)
    })
    ws.on('error', (e) => this.onStatus?.(`连接错误: ${e.message}`))

    this.onConnected?.()
  }

  private handleMessage(raw: string) {
    let msg: any
    try { msg = JSON.parse(raw) } catch { return }

    // API 响应（带 echo）
    if (msg.echo && this.pending.has(msg.echo)) {
      const p = this.pending.get(msg.echo)!
      clearTimeout(p.timer)
      this.pending.delete(msg.echo)
      if (msg.retcode === 0 || msg.status === 'ok') p.resolve(msg.data)
      else p.reject(new Error(`API 失败 retcode=${msg.retcode}`))
      return
    }

    // 事件上报
    if (msg.post_type) this.dispatch(msg as OneBotEvent)
  }

  private dispatch(ev: OneBotEvent) {
    if (ev.post_type === 'message' && ev.message_type === 'group') {
      const text = this.extractText(ev)
      this.onGroupMessage?.({
        messageId: String(ev.message_id ?? ''),
        guildId: String(ev.group_id ?? ''),
        userId: String(ev.user_id ?? ''),
        userName: ev.sender?.card || ev.sender?.nickname || '',
        rawText: text,
      }, ev)
    }
    // meta_event(lifecycle/heartbeat) 忽略
  }

  /** 从 OneBot11 消息体提取纯文本（兼容 string 与段数组）*/
  private extractText(ev: OneBotEvent): string {
    if (typeof ev.raw_message === 'string' && ev.raw_message) return ev.raw_message
    const m = ev.message
    if (typeof m === 'string') return m
    if (Array.isArray(m)) {
      return m.filter((seg) => seg.type === 'text').map((seg) => seg.data?.text || '').join('')
    }
    return ''
  }

  /** 调用 OneBot API */
  callApi<T = any>(action: string, params: Record<string, any>): Promise<T> {
    return new Promise((resolve, reject) => {
      if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
        return reject(new Error('无可用连接'))
      }
      const echo = randomUUID()
      const timer = setTimeout(() => {
        this.pending.delete(echo)
        reject(new Error(`API 超时: ${action}`))
      }, this.apiTimeout)
      this.pending.set(echo, { resolve, reject, timer })
      this.socket.send(JSON.stringify({ action, params, echo }))
    })
  }

  /** 发送私聊消息 */
  sendPrivateMsg(userId: string, message: string): Promise<any> {
    return this.callApi('send_private_msg', { user_id: Number(userId), message })
  }

  get connected(): boolean {
    return !!this.socket && this.socket.readyState === WebSocket.OPEN
  }

  close(): void {
    for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(new Error('closing')) }
    this.pending.clear()
    this.socket?.close()
    this.wss.close()
  }
}
