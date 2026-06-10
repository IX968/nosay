import * as OpenCC from 'opencc-js'

// 繁体 -> 简体 转换器
const t2s = OpenCC.Converter({ from: 'tw', to: 'cn' })

// 零宽字符 / 不可见字符
const INVISIBLE = /[​-‏‪-‮⁠-⁯﻿­]/g

// 全角 -> 半角
function toHalfWidth(s: string): string {
  return s.replace(/[！-～]/g, (c) =>
    String.fromCharCode(c.charCodeAt(0) - 0xFEE0)
  ).replace(/　/g, ' ')
}

// 常见夹字符（用于打散关键词的标点/符号），归一化时剥离以还原连续文本
const NOISE = /[\s.·,，。、_\-*~^|/\\]+/g

/**
 * 文本归一化：把对抗性变体还原成可匹配的基础形态
 * 1. 去零宽/不可见字符
 * 2. 全角转半角
 * 3. 繁体转简体
 * 4. 转小写
 * 返回 { clean, stripped }
 *   clean    = 保留间隔的归一化文本（用于正则、展示）
 *   stripped = 进一步去掉夹杂符号的紧凑文本（用于敏感词夹字符绕过检测）
 */
export function normalize(input: string): { clean: string; stripped: string } {
  let s = input.normalize('NFKC')
  s = s.replace(INVISIBLE, '')
  s = toHalfWidth(s)
  s = t2s(s)
  s = s.toLowerCase()
  const clean = s
  const stripped = s.replace(NOISE, '')
  return { clean, stripped }
}
