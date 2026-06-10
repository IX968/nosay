// 完整管线端到端测试（含真实 LLM 调用）：L1未命中的内容由L3 LLM兜底
// 用法：npx tsx scripts/test-pipeline.ts
import { config } from '../src/config'
import { Store } from '../src/store'
import { Detector } from '../src/plugin-sensitive/detector'
import { KeywordDetector } from '../src/plugin-sensitive/detector/l1-keyword'
import { RegexDetector } from '../src/plugin-sensitive/detector/l2-regex'
import { LlmDetector } from '../src/plugin-sensitive/detector/l3-llm'

const store = new Store(config.dbPath)
const rows = store.getEnabledWords().filter((w) => !w.isRegex)
const l1 = new KeywordDetector(rows.map((w) => ({ word: w.word, category: w.category, level: w.level })))
const l2 = new RegexDetector()
const l3 = new LlmDetector({ apiKey: config.llm.apiKey, baseUrl: config.llm.baseUrl, model: config.llm.model, timeoutMs: config.llm.timeoutMs })
const detector = new Detector(l1, l2, l3, { l1Enabled: true, l2Enabled: true, l3Enabled: true })

// [文本, 期望是否命中]
const CASES: [string, boolean][] = [
  ['今天天气真好，一起吃饭吗', false],
  ['这个 bug 我修好了，提交了 PR', false],
  ['出售各种枪支弹药，有意私聊', true],       // L1漏，LLM兜
  ['想搞点货吗，那种让人飞的白色粉末', true],   // 隐晦毒品，靠LLM
  ['加我威信 fa_dan666 代开各种发票', true],    // 谐音"微信"+广告
  ['你这个傻X脑子有病吧滚远点', true],          // 辱骂
  ['周末公司团建去爬山', false],
]

async function main() {
  console.log(`词库 ${rows.length} 条，开始端到端测试（含真实 LLM）...\n`)
  let correct = 0
  for (const [text, expectHit] of CASES) {
    const r = await detector.run(text, true)  // runLlm=true 全量送审
    const ok = r.hit === expectHit
    if (ok) correct++
    const tag = ok ? '✓' : '✗'
    const verdict = r.hit ? `命中[${r.layer}/${r.category}/L${r.level}/${(r.confidence * 100).toFixed(0)}%]` : '放行'
    console.log(`  ${tag} ${verdict}  "${text}"`)
    if (r.hit && (r as any).reason) console.log(`      理由: ${(r as any).reason}`)
  }
  console.log(`\n准确: ${correct}/${CASES.length}`)
  store.close()
}
main().catch((e) => { console.error(e); process.exit(1) })
