/**
 * 全站 GEO / SEO 基础常量。
 * 部署时通过环境变量 SITE_URL 指定正式域名（例如 https://tangram-world.app），
 * 构建期由 vite define 注入客户端，预渲染脚本直接读取 process.env.SITE_URL。
 */

declare const __SITE_URL__: string | undefined
declare const __TRAILING_SLASH__: boolean | undefined
/** 预渲染脚本运行在 Node 中，通过 process.env 读取构建配置；浏览器端不会走到这个分支 */
declare const process: { env?: Record<string, string | undefined> } | undefined

export const SITE_NAME = '七巧世界'
export const SITE_NAME_EN = 'Tangram World'
export const SITE_FULL_NAME = '七巧世界 Tangram World'
export const SITE_TAGLINE = '七块板，拼出无限可能'
export const SITE_LOCALE = 'zh-CN'

/** 未配置 SITE_URL 时的兜底域名；正式上线前请务必替换为真实域名 */
export const DEFAULT_SITE_URL = 'https://tangram-world.app'

export const SITE_DESCRIPTION =
  '七巧世界 Tangram World 是一个全年龄七巧板在线互动益智与创作平台：731 道经过几何校验的七巧板关卡、自由创作工坊、作品图鉴与七巧课堂。浏览器打开即玩，无需注册，进度保存在本地。'

export const SITE_KEYWORDS = [
  '七巧板',
  '七巧板在线玩',
  '七巧板拼图',
  '七巧板关卡',
  '七巧板图形',
  'Tangram',
  '七巧板创作',
  '儿童几何启蒙',
  '七巧课堂',
]

export const SITE_OG_IMAGE_PATH = '/og-cover.png'
export const SITE_LOGO_PATH = '/icon-512.png'

export function getSiteUrl(): string {
  let raw: string | undefined
  if (typeof __SITE_URL__ !== 'undefined' && __SITE_URL__) {
    raw = __SITE_URL__
  } else if (typeof process !== 'undefined' && process.env) {
    raw =
      process.env.SITE_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined)
  }
  return (raw || DEFAULT_SITE_URL).replace(/\/+$/, '')
}

/**
 * GitHub Pages 会把目录页 /play/animals 301 到 /play/animals/，
 * 这类部署设置 TRAILING_SLASH=1，让 canonical / sitemap / JSON-LD 与最终地址保持一致；
 * Vercel 根路径部署不需要（保持无尾斜杠）。
 */
function trailingSlashEnabled(): boolean {
  if (typeof __TRAILING_SLASH__ !== 'undefined') return __TRAILING_SLASH__
  if (typeof process !== 'undefined' && process.env) return process.env.TRAILING_SLASH === '1'
  return false
}

/** 把站内路径转换为绝对 URL（canonical / og:url / sitemap / llms.txt 统一使用） */
export function absoluteUrl(path: string): string {
  const base = getSiteUrl()
  if (!path || path === '/') return `${base}/`
  const clean = path.startsWith('/') ? path : `/${path}`
  const lastSegment = clean.split('/').pop() ?? ''
  // 仅对页面路径（最后一段不含扩展名）补尾斜杠；图片、xml、txt 等文件保持原样
  if (trailingSlashEnabled() && !lastSegment.includes('.')) return `${base}${clean}/`
  return `${base}${clean}`
}
