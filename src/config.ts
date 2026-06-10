// ============ nosay 运行配置 ============
// 改这里即可。

export interface Config {
  // —— LLBot / OneBot11 反向 WS 连接 ——
  ws: {
    host: string        // 监听地址
    port: number        // 监听端口
    path: string        // 路径（LLBot 反向 WS 填 ws://host:port+path）
    token: string       // access token，与 LLBot 一致；留空表示不校验
  }

  selfId: string        // 机器人 QQ 号

  // —— 管控范围 ——
  guildMode: 'whitelist' | 'all'
  guilds: string[]      // 管控群号（whitelist 模式生效）
  ignoreUsers: string[] // 跳过检测的用户

  // —— 审核员（命中后私聊通知）——
  reviewers: string[]

  // —— 检测层开关 ——
  l1Enabled: boolean    // 敏感词
  l2Enabled: boolean    // 正则
  l3Enabled: boolean    // LLM 语义判定

  // —— L3 LLM（阿里云 DashScope / 通义千问）——
  llm: {
    apiKey: string
    baseUrl: string     // OpenAI 兼容端点
    model: string
    sampleRate: number  // 对 L1/L2 未命中消息的抽样送审率 0~1
    minLength: number   // 文本长度低于此值不送 LLM（省成本）
    timeoutMs: number
  }

  // —— 初始敏感词 ——
  initialWords: string[]

  // —— 数据库文件 ——
  dbPath: string

  // —— 后台控制台 ——
  dashboard: {
    enabled: boolean
    host: string
    port: number
    token: string // 留空则不校验
  }
}

export const defaultConfig: Config = {
  ws: {
    host: '0.0.0.0',
    port: 5140,
    path: '/onebot',
    token: '',
  },

  selfId: '0',

  guildMode: 'whitelist',
  guilds: [],
  ignoreUsers: [],

  reviewers: [],

  l1Enabled: true,
  l2Enabled: true,
  l3Enabled: true,

  llm: {
    apiKey: '',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    sampleRate: 1,      // 先全量送审验证效果，稳定后可降低
    minLength: 4,       // 太短的文本（如表情）不送
    timeoutMs: 15000,
  },

  initialWords: ['测试敏感词'],

  dbPath: 'data/nosay.db',

  dashboard: {
    enabled: true,
    host: '0.0.0.0',
    port: 5141,
    token: '',
  },
}

// ============ 外部 config.json 覆盖 ============
// 打包/异地部署时，程序目录下放一个 config.json 即可覆盖以上默认值，
// 无需重新编译。深合并（对象递归，数组/标量直接替换）。
import * as fs from 'node:fs'
import * as path from 'node:path'

function isObj(v: any): v is Record<string, any> {
  return v != null && typeof v === 'object' && !Array.isArray(v)
}

function deepMerge<T>(base: T, over: any): T {
  if (!isObj(base) || !isObj(over)) return (over ?? base) as T
  const out: any = { ...base }
  for (const k of Object.keys(over)) {
    out[k] = isObj((base as any)[k]) ? deepMerge((base as any)[k], over[k]) : over[k]
  }
  return out
}

/** 解析程序根目录：打包后(process.pkg)用 exe 所在目录，否则用 cwd。 */
export function appRoot(): string {
  if ((process as any).pkg) return path.dirname(process.execPath)
  return process.cwd()
}

function loadConfig(): Config {
  const file = path.join(appRoot(), 'config.json')
  if (!fs.existsSync(file)) return defaultConfig
  try {
    const raw = fs.readFileSync(file, 'utf-8')
    const json = JSON.parse(raw)
    return deepMerge(defaultConfig, json)
  } catch (e: any) {
    console.error(`[config] 读取 config.json 失败，使用默认配置：${e?.message || e}`)
    return defaultConfig
  }
}

export const config: Config = loadConfig()
