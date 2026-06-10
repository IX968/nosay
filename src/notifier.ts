import { OneBotConnector } from './onebot'
import { DetectResult } from './plugin-sensitive/detector'

const CATEGORY_LABEL: Record<string, string> = {
  politics: '涉政',
  porn: '涉黄',
  abuse: '辱骂',
  ad: '广告',
  other: '其他',
}

export interface NotifyPayload {
  hitId: number
  guildId: string
  guildName: string
  userId: string
  userName: string
  content: string
  result: DetectResult
}

function buildCard(p: NotifyPayload): string {
  const cat = CATEGORY_LABEL[p.result.category] || p.result.category
  const conf = (p.result.confidence * 100).toFixed(0)
  return [
    '⚠ 疑似敏感消息待人工处理',
    `群：${p.guildName || '-'} (${p.guildId})`,
    `用户：${p.userName || '-'} (${p.userId})`,
    `命中：${cat} / ${p.result.layer} / 级别${p.result.level} / 置信度${conf}%`,
    `命中项：${p.result.hitWords.join('、')}`,
    '—— 原文 ——',
    p.content,
    '——————',
    `记录编号：#${p.hitId}`,
  ].join('\n')
}

/** 把审核卡片私聊推送给所有审核员。程序不对群消息做任何处置，仅通知。*/
export async function notifyReviewers(
  bot: OneBotConnector,
  reviewers: string[],
  payload: NotifyPayload,
): Promise<boolean> {
  if (!reviewers.length) return false
  const card = buildCard(payload)
  let ok = false
  for (const qq of reviewers) {
    try {
      await bot.sendPrivateMsg(qq, card)
      ok = true
    } catch {
      // 单个失败不影响其他
    }
  }
  return ok
}
