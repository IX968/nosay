import { DetectResult, MISS } from './types'

interface RegexRule {
  re: RegExp
  category: string
  level: number
  name: string
}

/**
 * L2 正则规则：链接、联系方式、变体广告等结构化特征
 * 这些用关键词难覆盖，用正则更合适。
 */
export class RegexDetector {
  private rules: RegexRule[] = []

  constructor(extra: { pattern: string; category: string; level: number; name: string }[] = []) {
    // 内置基础规则
    this.rules = [
      { name: 'url', re: /https?:\/\/[^\s]+|[a-z0-9-]+\.(com|cn|net|org|xyz|top|vip)\b/i, category: 'ad', level: 1 },
      { name: 'qq-contact', re: /(加|联系|私|vx|v信|微信|wechat|薇|徾|qq|扣扣)\s*[:：]?\s*[a-z0-9_-]{5,}/i, category: 'ad', level: 2 },
      { name: 'phone', re: /(?<!\d)1[3-9]\d{9}(?!\d)/, category: 'ad', level: 1 },
      { name: 'bank-card', re: /(?<!\d)\d{16,19}(?!\d)/, category: 'ad', level: 2 },
    ]
    for (const e of extra) {
      try {
        this.rules.push({ re: new RegExp(e.pattern, 'i'), category: e.category, level: e.level, name: e.name })
      } catch {
        // 忽略非法正则
      }
    }
  }

  detect(clean: string): DetectResult {
    for (const r of this.rules) {
      const m = clean.match(r.re)
      if (m) {
        return {
          hit: true,
          hitWords: [`${r.name}:${m[0].slice(0, 30)}`],
          category: r.category,
          level: r.level,
          confidence: 0.9,
          layer: 'L2',
        }
      }
    }
    return MISS
  }
}
