import { normalize } from '../normalizer'
import { KeywordDetector } from './l1-keyword'
import { RegexDetector } from './l2-regex'
import { LlmDetector } from './l3-llm'
import { DetectResult, MISS } from './types'

export { DetectResult } from './types'

export interface DetectorOptions {
  l1Enabled: boolean
  l2Enabled: boolean
  l3Enabled: boolean
}

/**
 * 检测调度：归一化 -> L1 -> L2 -> L3(LLM)，命中即短路返回。
 * L1/L2 是零成本硬规则；L3 是 LLM 语义判定，仅在 l3Enabled 且调用方决定送审时触发。
 */
export class Detector {
  constructor(
    public l1: KeywordDetector,
    public l2: RegexDetector,
    public l3: LlmDetector,
    private opts: DetectorOptions,
  ) {}

  /**
   * @param raw       原始消息文本
   * @param runLlm    是否对本条跑 L3 LLM（抽样/可疑判定由调用方传入）
   */
  async run(raw: string, runLlm: boolean): Promise<DetectResult & { normalized: string; reason?: string }> {
    const { clean, stripped } = normalize(raw)

    if (this.opts.l1Enabled) {
      const r = this.l1.detect(clean, stripped)
      if (r.hit) return { ...r, normalized: clean }
    }

    if (this.opts.l2Enabled) {
      const r = this.l2.detect(clean)
      if (r.hit) return { ...r, normalized: clean }
    }

    if (this.opts.l3Enabled && runLlm && this.l3.usable) {
      const r = await this.l3.detect(clean)
      if (r.hit) return { ...r, normalized: clean }
    }

    return { ...MISS, normalized: clean }
  }
}
