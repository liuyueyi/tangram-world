/**
 * 多语言基础：支持语言列表、URL 前缀解析与切换。
 * 中文（默认）不带前缀；英文使用 /en 前缀，便于搜索引擎分别索引。
 */

export type Locale = 'zh' | 'en'

export const LOCALES: Locale[] = ['zh', 'en']
export const DEFAULT_LOCALE: Locale = 'zh'

export interface LocaleMeta {
  /** 语言自称，用于切换器 */
  label: string
  /** 简短标签（按钮 / 移动端） */
  short: string
  /** <html lang> */
  htmlLang: string
  /** Open Graph og:locale */
  ogLocale: string
  /** 路径前缀，默认语言为空字符串 */
  prefix: string
  /** hreflang 值 */
  hreflang: string
}

export const LOCALE_META: Record<Locale, LocaleMeta> = {
  zh: {
    label: '简体中文',
    short: '中文',
    htmlLang: 'zh-CN',
    ogLocale: 'zh_CN',
    prefix: '',
    hreflang: 'zh-CN',
  },
  en: {
    label: 'English',
    short: 'EN',
    htmlLang: 'en',
    ogLocale: 'en_US',
    prefix: '/en',
    hreflang: 'en',
  },
}

export const LOCALE_STORAGE_KEY = 'tangram-world-locale'

/** 从路径中解析语言：/en、/en/... 视为英文，其余为中文 */
export function localeFromPathname(pathname: string): Locale {
  return /^\/en(?:\/|$)/.test(pathname || '/') ? 'en' : 'zh'
}

/** 去掉语言前缀，得到站点内部路径 */
export function stripLocalePrefix(pathname: string): string {
  const stripped = (pathname || '/').replace(/^\/en(?=\/|$)/, '')
  return stripped || '/'
}

/** 给站内路径加上语言前缀（外部链接、hash 链接、相对路径保持原样） */
export function localizePath(to: string, locale: Locale): string {
  if (locale === 'zh') return to
  if (!to.startsWith('/')) return to
  if (/^\/en(?:\/|$)/.test(to)) return to
  return to === '/' ? '/en' : `/en${to}`
}

/** 生成切换语言后的目标地址（保留查询串与 hash） */
export function switchLocalePath(pathname: string, search: string, hash: string, next: Locale): string {
  const base = stripLocalePrefix(pathname)
  return `${localizePath(base, next)}${search}${hash}`
}

/** 当前渲染使用的语言（SSR 按语言顺序渲染，客户端随路由同步） */
let activeLocale: Locale = DEFAULT_LOCALE

export function getActiveLocale(): Locale {
  return activeLocale
}

export function setActiveLocale(locale: Locale): void {
  activeLocale = locale
}
