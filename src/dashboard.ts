import * as http from 'node:http'
import { Store } from './store'
import { DASHBOARD_HTML } from './dashboard-html'

export interface DashboardOptions {
  host: string
  port: number
  token: string // 留空则不校验
  onWordsChanged?: () => void // 词库变更后回调（用于热重载 L1）
}

function send(res: http.ServerResponse, code: number, body: any, type = 'application/json') {
  const data = type === 'application/json' ? JSON.stringify(body) : String(body)
  res.writeHead(code, {
    'Content-Type': type === 'application/json' ? 'application/json; charset=utf-8' : type,
    'Cache-Control': 'no-store',
  })
  res.end(data)
}

function readBody(req: http.IncomingMessage): Promise<any> {
  return new Promise((resolve) => {
    let buf = ''
    req.on('data', (c) => {
      buf += c
      if (buf.length > 1_000_000) req.destroy() // 1MB 上限
    })
    req.on('end', () => {
      try {
        resolve(buf ? JSON.parse(buf) : {})
      } catch {
        resolve({})
      }
    })
    req.on('error', () => resolve({}))
  })
}

/**
 * 后台控制台：纯 Node http，无第三方依赖，便于打包。
 * - GET  /                 单页面板
 * - GET  /api/overview     概览统计
 * - GET  /api/trend        命中趋势
 * - GET  /api/hits         命中记录分页
 * - POST /api/hits/handle  标记已处理 {id}
 * - GET  /api/words        词库分页
 * - POST /api/words/add    新增词 {word,category,level,isRegex}
 * - POST /api/words/remove 删除词 {id}
 * - POST /api/words/toggle 启停词 {id,enabled}
 */
export class Dashboard {
  private server: http.Server

  constructor(private store: Store, private opts: DashboardOptions) {
    this.server = http.createServer((req, res) => this.handle(req, res))
  }

  start(): Promise<void> {
    return new Promise((resolve) => {
      this.server.listen(this.opts.port, this.opts.host, () => resolve())
    })
  }

  close() {
    this.server.close()
  }

  private auth(req: http.IncomingMessage): boolean {
    if (!this.opts.token) return true
    const url = new URL(req.url || '/', 'http://localhost')
    const t = req.headers['x-token'] || url.searchParams.get('token')
    return t === this.opts.token
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse) {
    try {
      const url = new URL(req.url || '/', 'http://localhost')
      const path = url.pathname

      // 首页与登录页无需鉴权（页面内自行带 token 请求 API）
      if (path === '/' || path === '/index.html') {
        return send(res, 200, DASHBOARD_HTML, 'text/html; charset=utf-8')
      }

      if (path.startsWith('/api/')) {
        if (!this.auth(req)) return send(res, 401, { error: 'unauthorized' })
        return await this.api(path, req, res, url)
      }

      send(res, 404, { error: 'not found' })
    } catch (e: any) {
      send(res, 500, { error: String(e?.message || e) })
    }
  }

  private async api(path: string, req: http.IncomingMessage, res: http.ServerResponse, url: URL) {
    const q = url.searchParams
    const num = (k: string, d?: number) => {
      const v = q.get(k)
      return v == null || v === '' ? d : Number(v)
    }

    switch (path) {
      case '/api/overview':
        return send(res, 200, this.store.overview())

      case '/api/trend':
        return send(res, 200, { trend: this.store.hitTrend(num('days', 14)) })

      case '/api/hits': {
        const r = this.store.listHits({
          page: num('page', 1),
          size: num('size', 20),
          handled: q.has('handled') ? num('handled') : undefined,
          category: q.get('category') || undefined,
          q: q.get('q') || undefined,
        })
        return send(res, 200, r)
      }

      case '/api/hits/handle': {
        if (req.method !== 'POST') return send(res, 405, { error: 'POST only' })
        const body = await readBody(req)
        this.store.markHandled(Number(body.id))
        return send(res, 200, { ok: true })
      }

      case '/api/words': {
        const r = this.store.listWords({
          page: num('page', 1),
          size: num('size', 50),
          category: q.get('category') || undefined,
          q: q.get('q') || undefined,
        })
        return send(res, 200, r)
      }

      case '/api/words/add': {
        if (req.method !== 'POST') return send(res, 405, { error: 'POST only' })
        const body = await readBody(req)
        const word = String(body.word || '').trim()
        if (!word) return send(res, 400, { error: 'word required' })
        const id = this.store.addWordReturning(
          word,
          String(body.category || 'other'),
          Number(body.level || 1),
          !!body.isRegex,
        )
        if (id == null) return send(res, 200, { ok: false, reason: 'duplicate' })
        this.opts.onWordsChanged?.()
        return send(res, 200, { ok: true, id })
      }

      case '/api/words/remove': {
        if (req.method !== 'POST') return send(res, 405, { error: 'POST only' })
        const body = await readBody(req)
        const n = this.store.removeWordById(Number(body.id))
        if (n) this.opts.onWordsChanged?.()
        return send(res, 200, { ok: n > 0 })
      }

      case '/api/words/toggle': {
        if (req.method !== 'POST') return send(res, 405, { error: 'POST only' })
        const body = await readBody(req)
        const n = this.store.setWordEnabled(Number(body.id), !!body.enabled)
        if (n) this.opts.onWordsChanged?.()
        return send(res, 200, { ok: n > 0 })
      }

      default:
        return send(res, 404, { error: 'unknown api' })
    }
  }
}
