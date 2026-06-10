import Mint from 'mint-filter'
import { DetectResult, MISS } from './types'

interface WordMeta {
  category: string
  level: number
}

/**
 * L1 敏感词检测（基于 mint-filter，内部 DFA，毫秒级）
 * 支持热更新词库。命中即返回，调用方负责短路。
 */
export class KeywordDetector {
  private mint: Mint = new Mint([])
  private meta = new Map<string, WordMeta>()

  constructor(words: { word: string; category: string; level: number }[] = []) {
    this.reload(words)
  }

  reload(words: { word: string; category: string; level: number }[]) {
    this.meta.clear()
    const list: string[] = []
    for (const w of words) {
      const key = w.word.toLowerCase()
      list.push(key)
      this.meta.set(key, { category: w.category, level: w.level })
    }
    this.mint = new Mint(list)
  }

  /**
   * @param clean    归一化文本
   * @param stripped 去夹字符的紧凑文本（兜对抗）
   */
  detect(clean: string, stripped: string): DetectResult {
    for (const text of [clean, stripped]) {
      // filter 返回 { words, text }，words 为命中的敏感词列表
      const res = this.mint.filter(text)
      const words: string[] = res.words || []
      if (words.length === 0) continue
      // 取命中词中级别最高者作为整体判定
      let category = 'other'
      let level = 1
      for (const w of words) {
        const m = this.meta.get(w.toLowerCase())
        if (m && m.level > level) {
          level = m.level
          category = m.category
        } else if (m && category === 'other') {
          category = m.category
        }
      }
      return {
        hit: true,
        hitWords: [...new Set(words)],
        category,
        level,
        confidence: 1,
        layer: 'L1',
      }
    }
    return MISS
  }
}
