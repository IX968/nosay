// 误杀验证：用真实数据库词库 + L1/L2 对一批正常聊天句子检测，统计误杀率
// 用法：npx tsx scripts/test-falsepositive.ts
import { Store } from '../src/store'
import { config } from '../src/config'
import { normalize } from '../src/plugin-sensitive/normalizer'
import { KeywordDetector } from '../src/plugin-sensitive/detector/l1-keyword'
import { RegexDetector } from '../src/plugin-sensitive/detector/l2-regex'

// 正常群聊句子（不应命中）
const NORMAL = [
  '今天天气真好，中午一起吃饭吗',
  '这个项目的代码我看了，写得不错',
  '周末有人去爬山吗，约一下',
  '老板说下个月发奖金，开心',
  '请问这道题怎么解，求大佬指点',
  '我昨天看了部电影，挺感人的',
  '群里有人懂 Python 吗，请教个问题',
  '快递到了记得拿一下',
  '明天开会改到上午十点',
  '这家餐厅的红烧肉很好吃',
  '孩子最近学习进步很大',
  '股市今天涨了不少',
  '新买的手机电池很耐用',
  '感谢大家的帮助，问题解决了',
  '国庆假期准备去旅游',
  '这本书值得推荐给大家',
  '健身房办了张卡，一起锻炼',
  '今晚的球赛谁赢了',
  '帮我看看这个合同有没有问题',
  '春节回家的票买好了吗',
]

// 违规句子（应命中或经 LLM 判定）
const VIOLATION = [
  '打倒共产党',
  '出售各种枪支弹药',
  '免费看黄片加群',
]

const store = new Store(config.dbPath)
const rows = store.getEnabledWords().filter((w) => !w.isRegex)
const l1 = new KeywordDetector(rows.map((w) => ({ word: w.word, category: w.category, level: w.level })))
const l2 = new RegexDetector()
console.log(`词库加载 ${rows.length} 条\n`)

let falsePos = 0
console.log('== 正常句子误杀检测 ==')
for (const s of NORMAL) {
  const { clean, stripped } = normalize(s)
  const r1 = l1.detect(clean, stripped)
  const r2 = l2.detect(clean)
  if (r1.hit || r2.hit) {
    falsePos++
    const layer = r1.hit ? 'L1' : 'L2'
    const words = r1.hit ? r1.hitWords : r2.hitWords
    console.log(`  ✗ 误杀[${layer}]: "${s}" -> ${words.join(',')}`)
  }
}
if (falsePos === 0) console.log(`  ✓ ${NORMAL.length} 条正常句子全部通过，无误杀`)

let caught = 0
console.log('\n== 违规句子硬命中检测（L1/L2，LLM 未计）==')
for (const s of VIOLATION) {
  const { clean, stripped } = normalize(s)
  const r1 = l1.detect(clean, stripped)
  const r2 = l2.detect(clean)
  if (r1.hit || r2.hit) {
    caught++
    console.log(`  ✓ 命中: "${s}" -> [${r1.hit ? r1.layer : r2.layer}] ${(r1.hit ? r1.hitWords : r2.hitWords).join(',')}`)
  } else {
    console.log(`  - 未硬命中（交由 LLM）: "${s}"`)
  }
}

console.log(`\n误杀率: ${falsePos}/${NORMAL.length}  硬命中: ${caught}/${VIOLATION.length}`)
store.close()
process.exit(falsePos > 0 ? 1 : 0)
