// 敏感词库导入：从 57ing/Sensitive-word 拉取高质量分类词库（GBK 编码）
// 策略：L1 词库只收明确无歧义的硬敏感词，宁缺毋滥；语义/广告判断交给 L3 LLM。
// 用法：npx tsx scripts/import-words.ts
import { Store } from '../src/store'
import { config } from '../src/config'

const BASE = 'https://raw.githubusercontent.com/57ing/Sensitive-word/master'

// 只取高质量分类（丢弃 民生/其他 —— 混杂号码、域名、英文噪音，误杀风险高）
const SOURCES: { file: string; category: string; level: number }[] = [
  { file: '反动词库.txt', category: 'politics', level: 3 },
  { file: '暴恐词库.txt', category: 'politics', level: 3 },
  { file: '贪腐词库.txt', category: 'politics', level: 2 },
  { file: '色情词库.txt', category: 'porn', level: 3 },
]

// 严格清洗：过滤会造成误杀的词
function valid(word: string): boolean {
  const w = word.trim()
  if (w.length < 2) return false              // 太短
  if (w.length > 20) return false             // 异常长
  if (/^[0-9]+$/.test(w)) return false        // 纯数字（号码段）
  if (/^[a-zA-Z]+$/.test(w) && w.length < 5) return false  // 纯短英文
  if (/^[a-zA-Z0-9.\-_]+$/.test(w) && /\./.test(w)) return false // 域名/网址
  if (!/[一-龥]/.test(w) && !/[a-zA-Z]{5,}/.test(w)) return false // 既无中文也无足够长英文
  return true
}

async function fetchWords(file: string): Promise<string[]> {
  const url = `${BASE}/${encodeURIComponent(file)}`
  const resp = await fetch(url)
  if (!resp.ok) throw new Error(`下载失败 ${file}: ${resp.status}`)
  const buf = Buffer.from(await resp.arrayBuffer())
  const text = new TextDecoder('gbk').decode(buf)  // 源文件为 GBK 编码
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
}

async function main() {
  const store = new Store(config.dbPath)

  const before = store.countWords()
  store.clearWords()
  console.log(`已清空旧词库 ${before} 条`)

  // 去重：同词取最高级别
  const map = new Map<string, { category: string; level: number }>()
  for (const src of SOURCES) {
    try {
      const words = await fetchWords(src.file)
      let kept = 0
      for (const w of words) {
        if (!valid(w)) continue
        const key = w.toLowerCase()
        const exist = map.get(key)
        if (!exist || src.level > exist.level) {
          map.set(key, { category: src.category, level: src.level })
        }
        kept++
      }
      console.log(`${src.file}: 原${words.length}行 -> 清洗后保留${kept}条 (${src.category}/L${src.level})`)
    } catch (e: any) {
      console.error(`跳过 ${src.file}: ${e.message}`)
    }
  }

  const rows = [...map.entries()].map(([word, meta]) => ({ word, category: meta.category, level: meta.level }))
  store.bulkAddWords(rows)
  console.log(`\n导入完成：去重清洗后 ${rows.length} 条敏感词`)
  console.log(`数据库总计：${store.countWords()} 条`)
  store.close()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
