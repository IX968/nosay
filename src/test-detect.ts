import { normalize } from './plugin-sensitive/normalizer'
import { KeywordDetector } from './plugin-sensitive/detector/l1-keyword'
import { RegexDetector } from './plugin-sensitive/detector/l2-regex'

let pass = 0, fail = 0
function check(name: string, cond: boolean) {
  if (cond) { pass++; console.log(`  ✓ ${name}`) }
  else { fail++; console.log(`  ✗ ${name}`) }
}

console.log('== 归一化 ==')
{
  const { clean, stripped } = normalize('習＿近​平')
  check('繁简+全角+零宽+夹字符 -> 习近平', stripped.includes('习近平'))
  check('clean 保留间隔', clean.length >= 3)
}

console.log('== L1 敏感词 ==')
{
  const d = new KeywordDetector([
    { word: '法轮', category: 'politics', level: 3 },
    { word: '代开发票', category: 'ad', level: 2 },
  ])
  const r1 = d.detect(...Object.values(normalize('出售法轮相关')) as [string, string])
  check('直接命中', r1.hit && r1.category === 'politics' && r1.level === 3)

  const r2 = d.detect(...Object.values(normalize('法-轮')) as [string, string])
  check('夹字符变体命中（靠 stripped）', r2.hit)

  const r3 = d.detect(...Object.values(normalize('正常聊天内容')) as [string, string])
  check('正常文本不误杀', !r3.hit)
}

console.log('== L2 正则 ==')
{
  const d = new RegexDetector()
  check('手机号', d.detect('联系我13812345678').hit)
  check('微信号广告', d.detect('加微信:abc12345').hit)
  check('链接', d.detect('快上 http://spam.xyz/x 抢购').hit)
  check('正常文本不误杀', !d.detect('今天天气不错我们去玩').hit)
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`)
process.exit(fail ? 1 : 0)
