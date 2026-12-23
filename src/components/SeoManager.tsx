import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { resolveSeo, serializeJsonLd } from '../seo/meta'
import { SITE_OG_IMAGE_PATH, absoluteUrl } from '../seo/site'
import { LOCALES, LOCALE_META } from '../i18n/locale'
import { siteText } from '../i18n/content'

function setMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function setLink(rel: string, href: string) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', rel)
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

/** 同步 hreflang 互链（每种语言一条 + x-default） */
function setAlternateLinks(alternates: Record<string, string>) {
  const links = document.head.querySelectorAll<HTMLLinkElement>('link[rel="alternate"][hreflang]')
  const existing = new Map<string, HTMLLinkElement>()
  links.forEach((el) => {
    const lang = el.getAttribute('hreflang') ?? ''
    if (lang === 'x-default' || LOCALES.some((loc) => LOCALE_META[loc].hreflang === lang)) {
      existing.set(lang, el)
    }
  })
  const entries: [string, string][] = [
    ...LOCALES.map((loc) => [LOCALE_META[loc].hreflang, absoluteUrl(alternates[loc])] as [string, string]),
    ['x-default', absoluteUrl(alternates.zh)],
  ]
  for (const [hreflang, href] of entries) {
    let el = existing.get(hreflang)
    if (!el) {
      el = document.createElement('link')
      el.setAttribute('rel', 'alternate')
      el.setAttribute('hreflang', hreflang)
      document.head.appendChild(el)
    }
    el.setAttribute('href', href)
  }
}

/**
 * 客户端路由切换时同步 <head> 中的标题、描述、canonical、hreflang、OG 卡片与 JSON-LD。
 * 首次加载的静态标签已由构建期预渲染写入 HTML，这里保证 SPA 内跳转后仍然一致。
 */
export function SeoManager() {
  const { pathname } = useLocation()

  useEffect(() => {
    const seo = resolveSeo(pathname)
    const url = absoluteUrl(seo.path)
    const image = absoluteUrl(SITE_OG_IMAGE_PATH)
    const s = siteText(seo.locale)
    const meta = LOCALE_META[seo.locale]

    document.documentElement.lang = meta.htmlLang
    document.title = seo.title
    setMeta('name', 'description', seo.description)
    setMeta('name', 'keywords', seo.keywords)
    setMeta('name', 'robots', seo.robots)
    setMeta('name', 'author', s.fullName)
    setLink('canonical', url)
    setAlternateLinks(seo.alternates)

    setMeta('property', 'og:site_name', s.fullName)
    setMeta('property', 'og:locale', meta.ogLocale)
    // 清掉旧的 alternate 并写入另一语言
    document.head.querySelectorAll('meta[property="og:locale:alternate"]').forEach((el) => el.remove())
    for (const loc of LOCALES.filter((l) => l !== seo.locale)) {
      const el = document.createElement('meta')
      el.setAttribute('property', 'og:locale:alternate')
      el.setAttribute('content', LOCALE_META[loc].ogLocale)
      document.head.appendChild(el)
    }
    setMeta('property', 'og:type', seo.ogType)
    setMeta('property', 'og:title', seo.title)
    setMeta('property', 'og:description', seo.description)
    setMeta('property', 'og:url', url)
    setMeta('property', 'og:image', image)
    setMeta('property', 'og:image:alt', `${s.fullName} · ${s.tagline}`)

    setMeta('name', 'twitter:card', 'summary_large_image')
    setMeta('name', 'twitter:title', seo.title)
    setMeta('name', 'twitter:description', seo.description)
    setMeta('name', 'twitter:image', image)

    let script = document.getElementById('seo-jsonld') as HTMLScriptElement | null
    if (!script) {
      script = document.createElement('script')
      script.id = 'seo-jsonld'
      script.type = 'application/ld+json'
      document.head.appendChild(script)
    }
    script.textContent = serializeJsonLd(seo)
  }, [pathname])

  return null
}
