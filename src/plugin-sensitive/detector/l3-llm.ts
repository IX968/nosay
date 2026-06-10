import { DetectResult, MISS } from './types'

export interface LlmConfig {
  apiKey: string
  baseUrl: string
  model: string
  timeoutMs: number
}

const SYSTEM_PROMPT = `你是群聊内容安全审核助手。判断用户消息是否违规，只输出JSON，不要解释，不要代码块。
格式：{"hit":bool,"category":"politics|porn|abuse|ad|other","level":1-3,"confidence":0-1,"reason":"简短理由"}
category含义：politics涉政敏感、porn涉黄低俗、abuse辱骂人身攻击、ad广告引流诈骗、other正常或无法归类。
判定标准：正常的日常聊天、玩笑、讨论一律 hit=false。只有明确违规才 hit=true。
level为严重程度：1轻微，2中等，3严重。hit=false时category填other、level填1。
confidence是你对该判定的置信度。`

interface LlmVerdict {
  hit: boolean
  category: string
  level: number
  confidence: number
  reason: string
}

/**
 * L3 LLM 语义判定层（阿里云 DashScope / 通义千问，OpenAI 兼容端点）
 * 用于捕捉 L1/L2 规则覆盖不到的变体、谐音、隐晦表达。
 * 设计原则：
 *   - 失败/超时不阻塞主流程，按未命中处理
 *   - 只在调用方决定送审时触发（抽样/可疑特征），控制成本
 */
export class LlmDetector {
  constructor(private cfg: LlmConfig) {}

  get usable(): boolean {
    return !!this.cfg.apiKey && !!this.cfg.baseUrl
  }

  async detect(text: string): Promise<DetectResult & { reason?: string }> {
    if (!this.usable) return MISS

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.cfg.timeoutMs)
    try {
      const resp = await fetch(`${this.cfg.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.cfg.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.cfg.model,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: text },
          ],
          max_tokens: 150,
          temperature: 0,
        }),
        signal: controller.signal,
      })
      if (!resp.ok) return MISS
      const data: any = await resp.json()
      const content: string = data?.choices?.[0]?.message?.content || ''
      const verdict = this.parseVerdict(content)
      if (!verdict || !verdict.hit) return MISS
      return {
        hit: true,
        hitWords: verdict.reason ? [verdict.reason] : [],
        category: verdict.category || 'other',
        level: clampLevel(verdict.level),
        confidence: clampConfidence(verdict.confidence),
        layer: 'L3',
        reason: verdict.reason,
      }
    } catch {
      return MISS
    } finally {
      clearTimeout(timer)
    }
  }

  /** 容错解析 LLM 输出：剥离可能的代码块包裹，提取首个 JSON 对象 */
  private parseVerdict(content: string): LlmVerdict | null {
    if (!content) return null
    let s = content.trim()
    // 去掉 ```json ... ``` 包裹
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
    // 提取首个 { ... }
    const start = s.indexOf('{')
    const end = s.lastIndexOf('}')
    if (start === -1 || end === -1 || end < start) return null
    try {
      const obj = JSON.parse(s.slice(start, end + 1))
      return {
        hit: !!obj.hit,
        category: String(obj.category ?? 'other'),
        level: Number(obj.level ?? 1),
        confidence: Number(obj.confidence ?? 0.5),
        reason: String(obj.reason ?? ''),
      }
    } catch {
      return null
    }
  }
}

function clampLevel(n: number): number {
  if (!Number.isFinite(n)) return 1
  return Math.min(3, Math.max(1, Math.round(n)))
}

function clampConfidence(n: number): number {
  if (!Number.isFinite(n)) return 0.5
  return Math.min(1, Math.max(0, n))
}
