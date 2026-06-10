import Database from 'better-sqlite3'
import * as fs from 'node:fs'
import * as path from 'node:path'

export interface HitRow {
  id: number
  messageId: string
  guildId: string
  guildName: string
  userId: string
  userName: string
  content: string
  normalized: string
  hitWords: string
  category: string
  level: number
  confidence: number
  layer: string
  notified: number
  handled: number
  createdAt: number
}

export class Store {
  private db: Database.Database

  constructor(dbPath: string) {
    const dir = path.dirname(dbPath)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    this.db = new Database(dbPath)
    this.db.pragma('journal_mode = WAL')
    this.init()
  }

  private init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sensitive_word (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        word TEXT NOT NULL,
        isRegex INTEGER NOT NULL DEFAULT 0,
        category TEXT NOT NULL DEFAULT 'other',
        level INTEGER NOT NULL DEFAULT 1,
        enabled INTEGER NOT NULL DEFAULT 1,
        createdAt INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sensitive_hit (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        messageId TEXT,
        guildId TEXT,
        guildName TEXT,
        userId TEXT,
        userName TEXT,
        content TEXT,
        normalized TEXT,
        hitWords TEXT,
        category TEXT,
        level INTEGER,
        confidence REAL,
        layer TEXT,
        notified INTEGER DEFAULT 0,
        handled INTEGER DEFAULT 0,
        createdAt INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_hit_guild ON sensitive_hit(guildId);
      CREATE INDEX IF NOT EXISTS idx_hit_handled ON sensitive_hit(handled);
    `)
  }

  // —— 敏感词 ——
  getEnabledWords(): { word: string; isRegex: number; category: string; level: number }[] {
    return this.db.prepare('SELECT word, isRegex, category, level FROM sensitive_word WHERE enabled = 1').all() as any
  }

  countWords(): number {
    return (this.db.prepare('SELECT COUNT(*) c FROM sensitive_word').get() as any).c
  }

  addWord(word: string, category = 'other', level = 1, isRegex = false): void {
    this.db.prepare('INSERT INTO sensitive_word (word, isRegex, category, level, enabled, createdAt) VALUES (?,?,?,?,1,?)')
      .run(word, isRegex ? 1 : 0, category, level, Date.now())
  }

  removeWord(word: string): number {
    return this.db.prepare('DELETE FROM sensitive_word WHERE word = ?').run(word).changes
  }

  clearWords(): void {
    this.db.exec('DELETE FROM sensitive_word')
  }

  /** 批量导入（事务），用于词库导入脚本 */
  bulkAddWords(words: { word: string; category: string; level: number; isRegex?: boolean }[]): void {
    const insert = this.db.prepare('INSERT INTO sensitive_word (word, isRegex, category, level, enabled, createdAt) VALUES (?,?,?,?,1,?)')
    const tx = this.db.transaction((list: typeof words) => {
      const now = Date.now()
      for (const w of list) insert.run(w.word, w.isRegex ? 1 : 0, w.category, w.level, now)
    })
    tx(words)
  }

  seedWords(words: string[]): void {
    const insert = this.db.prepare('INSERT INTO sensitive_word (word, isRegex, category, level, enabled, createdAt) VALUES (?,0,?,?,1,?)')
    const tx = this.db.transaction((list: string[]) => {
      for (const w of list) insert.run(w, 'other', 1, Date.now())
    })
    tx(words)
  }

  // —— 命中记录 ——
  createHit(row: Omit<HitRow, 'id'>): number {
    const r = this.db.prepare(`
      INSERT INTO sensitive_hit
      (messageId, guildId, guildName, userId, userName, content, normalized, hitWords, category, level, confidence, layer, notified, handled, createdAt)
      VALUES (@messageId, @guildId, @guildName, @userId, @userName, @content, @normalized, @hitWords, @category, @level, @confidence, @layer, @notified, @handled, @createdAt)
    `).run(row as any)
    return r.lastInsertRowid as number
  }

  markNotified(id: number): void {
    this.db.prepare('UPDATE sensitive_hit SET notified = 1 WHERE id = ?').run(id)
  }

  markHandled(id: number): void {
    this.db.prepare('UPDATE sensitive_hit SET handled = 1 WHERE id = ?').run(id)
  }

  stat(): { total: number; unhandled: number } {
    const total = (this.db.prepare('SELECT COUNT(*) c FROM sensitive_hit').get() as any).c
    const unhandled = (this.db.prepare('SELECT COUNT(*) c FROM sensitive_hit WHERE handled = 0').get() as any).c
    return { total, unhandled }
  }

  // ===== 控制台用查询 =====

  /** 概览统计 */
  overview(): {
    words: number
    wordsByCategory: { category: string; c: number }[]
    hits: number
    unhandled: number
    notified: number
    hitsByCategory: { category: string; c: number }[]
    hitsByLayer: { layer: string; c: number }[]
    today: number
  } {
    const words = (this.db.prepare('SELECT COUNT(*) c FROM sensitive_word').get() as any).c
    const wordsByCategory = this.db.prepare(
      'SELECT category, COUNT(*) c FROM sensitive_word GROUP BY category ORDER BY c DESC'
    ).all() as any
    const hits = (this.db.prepare('SELECT COUNT(*) c FROM sensitive_hit').get() as any).c
    const unhandled = (this.db.prepare('SELECT COUNT(*) c FROM sensitive_hit WHERE handled = 0').get() as any).c
    const notified = (this.db.prepare('SELECT COUNT(*) c FROM sensitive_hit WHERE notified = 1').get() as any).c
    const hitsByCategory = this.db.prepare(
      'SELECT category, COUNT(*) c FROM sensitive_hit GROUP BY category ORDER BY c DESC'
    ).all() as any
    const hitsByLayer = this.db.prepare(
      'SELECT layer, COUNT(*) c FROM sensitive_hit GROUP BY layer ORDER BY c DESC'
    ).all() as any
    const dayStart = new Date()
    dayStart.setHours(0, 0, 0, 0)
    const today = (this.db.prepare('SELECT COUNT(*) c FROM sensitive_hit WHERE createdAt >= ?')
      .get(dayStart.getTime()) as any).c
    return { words, wordsByCategory, hits, unhandled, notified, hitsByCategory, hitsByLayer, today }
  }

  /** 近 N 天命中趋势（按本地日期分组） */
  hitTrend(days = 14): { date: string; c: number }[] {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    start.setDate(start.getDate() - (days - 1))
    const rows = this.db.prepare(
      'SELECT createdAt FROM sensitive_hit WHERE createdAt >= ?'
    ).all(start.getTime()) as { createdAt: number }[]
    const map = new Map<string, number>()
    for (let i = 0; i < days; i++) {
      const d = new Date(start.getTime() + i * 86400000)
      map.set(this.localDate(d), 0)
    }
    for (const r of rows) {
      const key = this.localDate(new Date(r.createdAt))
      if (map.has(key)) map.set(key, (map.get(key) || 0) + 1)
    }
    return [...map.entries()].map(([date, c]) => ({ date, c }))
  }

  private localDate(d: Date): string {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }

  /** 命中记录分页查询 */
  listHits(opts: { page?: number; size?: number; handled?: number; category?: string; q?: string } = {}): {
    rows: HitRow[]
    total: number
  } {
    const page = Math.max(1, opts.page || 1)
    const size = Math.min(200, Math.max(1, opts.size || 20))
    const where: string[] = []
    const args: any[] = []
    if (opts.handled === 0 || opts.handled === 1) {
      where.push('handled = ?')
      args.push(opts.handled)
    }
    if (opts.category) {
      where.push('category = ?')
      args.push(opts.category)
    }
    if (opts.q) {
      where.push('(content LIKE ? OR userId LIKE ? OR userName LIKE ?)')
      const like = `%${opts.q}%`
      args.push(like, like, like)
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const total = (this.db.prepare(`SELECT COUNT(*) c FROM sensitive_hit ${clause}`).get(...args) as any).c
    const rows = this.db.prepare(
      `SELECT * FROM sensitive_hit ${clause} ORDER BY id DESC LIMIT ? OFFSET ?`
    ).all(...args, size, (page - 1) * size) as HitRow[]
    return { rows, total }
  }

  /** 词库分页查询 */
  listWords(opts: { page?: number; size?: number; category?: string; q?: string } = {}): {
    rows: { id: number; word: string; isRegex: number; category: string; level: number; enabled: number; createdAt: number }[]
    total: number
  } {
    const page = Math.max(1, opts.page || 1)
    const size = Math.min(500, Math.max(1, opts.size || 50))
    const where: string[] = []
    const args: any[] = []
    if (opts.category) {
      where.push('category = ?')
      args.push(opts.category)
    }
    if (opts.q) {
      where.push('word LIKE ?')
      args.push(`%${opts.q}%`)
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const total = (this.db.prepare(`SELECT COUNT(*) c FROM sensitive_word ${clause}`).get(...args) as any).c
    const rows = this.db.prepare(
      `SELECT id, word, isRegex, category, level, enabled, createdAt FROM sensitive_word ${clause} ORDER BY id DESC LIMIT ? OFFSET ?`
    ).all(...args, size, (page - 1) * size) as any
    return { rows, total }
  }

  /** 按 id 删除词 */
  removeWordById(id: number): number {
    return this.db.prepare('DELETE FROM sensitive_word WHERE id = ?').run(id).changes
  }

  /** 启用/停用词 */
  setWordEnabled(id: number, enabled: boolean): number {
    return this.db.prepare('UPDATE sensitive_word SET enabled = ? WHERE id = ?').run(enabled ? 1 : 0, id).changes
  }

  /** 添加词并返回新 id（去重：已存在同 word 则忽略） */
  addWordReturning(word: string, category = 'other', level = 1, isRegex = false): number | null {
    const exist = this.db.prepare('SELECT id FROM sensitive_word WHERE word = ?').get(word) as any
    if (exist) return null
    const r = this.db.prepare('INSERT INTO sensitive_word (word, isRegex, category, level, enabled, createdAt) VALUES (?,?,?,?,1,?)')
      .run(word, isRegex ? 1 : 0, category, level, Date.now())
    return r.lastInsertRowid as number
  }

  getHit(id: number): HitRow | undefined {
    return this.db.prepare('SELECT * FROM sensitive_hit WHERE id = ?').get(id) as any
  }

  close(): void {
    this.db.close()
  }
}
