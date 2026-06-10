import { config, appRoot } from './config'
import { Store } from './store'
import { OneBotConnector } from './onebot'
import { notifyReviewers } from './notifier'
import { Dashboard } from './dashboard'
import { Detector } from './plugin-sensitive/detector'
import * as path from 'node:path'
import { KeywordDetector } from './plugin-sensitive/detector/l1-keyword'
import { RegexDetector } from './plugin-sensitive/detector/l2-regex'
import { LlmDetector } from './plugin-sensitive/detector/l3-llm'

function log(msg: string) {
  const t = new Date().toISOString().replace('T', ' ').slice(0, 19)
  console.log(`[${t}] ${msg}`)
}

// —— 存储 ——
// dbPath 相对路径时落在程序目录下（异地部署：db 与 exe 同级）
const dbPath = path.isAbsolute(config.dbPath) ? config.dbPath : path.join(appRoot(), config.dbPath)
const store = new Store(dbPath)

// 首次播种初始词
if (store.countWords() === 0 && config.initialWords.length) {
  store.seedWords(config.initialWords)
}

// —— 检测器 ——
const l1 = new KeywordDetector()
const l2 = new RegexDetector()
const l3 = new LlmDetector({
  apiKey: config.llm.apiKey,
  baseUrl: config.llm.baseUrl,
  model: config.llm.model,
  timeoutMs: config.llm.timeoutMs,
})
const detector = new Detector(l1, l2, l3, {
  l1Enabled: config.l1Enabled,
  l2Enabled: config.l2Enabled,
  l3Enabled: config.l3Enabled,
})

function reloadWords() {
  const rows = store.getEnabledWords().filter((w) => !w.isRegex)
  l1.reload(rows.map((w) => ({ word: w.word, category: w.category, level: w.level })))
  log(`敏感词库已加载：${rows.length} 条`)
}
reloadWords()

// —— 管控判定 ——
function inScope(guildId: string): boolean {
  if (!guildId) return false
  if (config.guildMode === 'all') return true
  return config.guilds.includes(guildId)
}

function hashSample(seed: string, rate: number): boolean {
  if (rate >= 1) return true
  if (rate <= 0) return false
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return (h % 10000) / 10000 < rate
}

// —— OneBot 连接 ——
const bot = new OneBotConnector(config.ws)
bot.onStatus = (text) => log(`[onebot] ${text}`)

bot.onGroupMessage = async (msg) => {
  if (!inScope(msg.guildId)) {
    log(`[skip] 群${msg.guildId} 不在管控范围`)
    return
  }
  if (config.ignoreUsers.includes(msg.userId)) return
  if (!msg.rawText.trim()) return

  log(`[recv] 群${msg.guildId} 用户${msg.userId}: ${msg.rawText.slice(0, 50)}`)

  // L3 LLM 送审判定：开关开 + 文本够长 + 命中抽样
  const runLlm = config.l3Enabled
    && msg.rawText.trim().length >= config.llm.minLength
    && hashSample(msg.messageId || msg.rawText, config.llm.sampleRate)

  const result = await detector.run(msg.rawText, runLlm)
  if (!result.hit) {
    log(`[pass] 放行 (LLM=${runLlm ? '已送审' : '未送审'})`)
    return
  }

  // 落库
  const hitId = store.createHit({
    messageId: msg.messageId,
    guildId: msg.guildId,
    guildName: '',
    userId: msg.userId,
    userName: msg.userName,
    content: msg.rawText,
    normalized: result.normalized,
    hitWords: result.hitWords.join(','),
    category: result.category,
    level: result.level,
    confidence: result.confidence,
    layer: result.layer,
    notified: 0,
    handled: 0,
    createdAt: Date.now(),
  })

  log(`命中 #${hitId} [${result.layer}/${result.category}] 群${msg.guildId} 用户${msg.userId}: ${result.hitWords.join(',')}`)

  // 通知审核员（不处置消息）
  const ok = await notifyReviewers(bot, config.reviewers, {
    hitId,
    guildId: msg.guildId,
    guildName: '',
    userId: msg.userId,
    userName: msg.userName,
    content: msg.rawText,
    result,
  })
  if (ok) store.markNotified(hitId)
}

log('nosay 启动完成，等待 LLBot 反向 WS 连接…')

// —— 后台控制台 ——
let dashboard: Dashboard | null = null
if (config.dashboard.enabled) {
  dashboard = new Dashboard(store, {
    host: config.dashboard.host,
    port: config.dashboard.port,
    token: config.dashboard.token,
    onWordsChanged: () => reloadWords(),
  })
  dashboard.start().then(() => {
    const host = config.dashboard.host === '0.0.0.0' ? 'localhost' : config.dashboard.host
    log(`控制台已启动：http://${host}:${config.dashboard.port}`)
  }).catch((e) => log(`[dashboard] 启动失败：${e?.message || e}`))
}

// —— 优雅退出 ——
function shutdown() {
  log('正在关闭…')
  bot.close()
  dashboard?.close()
  store.close()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
