import { getActiveLocale, type Locale } from './locale'
import { EN_UI } from './en/ui'

export type TranslateParams = Record<string, string | number>

/**
 * 以中文原文为 key 翻译界面文案。
 * 中文直接返回原文；英文查字典，缺词时回退中文（开发环境会在控制台提示）。
 */
export function translate(locale: Locale, key: string, params?: TranslateParams): string {
  let text = key
  if (locale === 'en') {
    const hit = EN_UI[key]
    if (hit !== undefined) {
      text = hit
    } else if (import.meta.env?.DEV) {
      console.warn(`[i18n] missing English translation: ${key}`)
    }
  }
  if (params) {
    text = text.replace(/\{(\w+)\}/g, (match, name: string) => (Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match))
  }
  return text
}

/** 按当前语言翻译 */
export function t(key: string, params?: TranslateParams): string {
  return translate(getActiveLocale(), key, params)
}

/** 按指定语言翻译（用于 SEO / 预渲染等需要显式语言的场景） */
export function tx(locale: Locale, key: string, params?: TranslateParams): string {
  return translate(locale, key, params)
}
