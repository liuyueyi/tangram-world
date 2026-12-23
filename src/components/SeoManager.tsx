import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { resolveSeo, serializeJsonLd } from '../seo/meta'
import { SITE_FULL_NAME, SITE_OG_IMAGE_PATH, SITE_TAGLINE, absoluteUrl } from '../seo/site'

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

/**
 * 客户端路由切换时同步 <head> 中的标题、描述、canonical、OG 卡片与 JSON-LD。
 * 首次加载的静态标签已由构建期预渲染写入 HTML，这里保证 SPA 内跳转后仍然一致。
 */
export function SeoManager() {
  const { pathname } = useLocation()

  useEffect(() => {
    const seo = resolveSeo(pathname)
    const url = absoluteUrl(seo.path)
    const image = absoluteUrl(SITE_OG_IMAGE_PATH)

    document.title = seo.title
    setMeta('name', 'description', seo.description)
    setMeta('name', 'keywords', seo.keywords)
    setMeta('name', 'robots', seo.robots)
    setLink('canonical', url)

    setMeta('property', 'og:site_name', SITE_FULL_NAME)
    setMeta('property', 'og:locale', 'zh_CN')
    setMeta('property', 'og:type', seo.ogType)
    setMeta('property', 'og:title', seo.title)
    setMeta('property', 'og:description', seo.description)
    setMeta('property', 'og:url', url)
    setMeta('property', 'og:image', image)
    setMeta('property', 'og:image:alt', `${SITE_FULL_NAME} · ${SITE_TAGLINE}`)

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
