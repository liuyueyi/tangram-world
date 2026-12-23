import { CHAPTERS, LEVELS, LEVELS_BY_CHAPTER, getChapterById, getLevelById } from '../data/levels.generated'
import { OFFICIAL_WORKS, getDailyLevel } from '../data/presets'
import type { Chapter, TangramLevel, WorkRecord } from '../engine/types'
import { dateKey, difficultyLabel } from '../utils/format'
import { FAQ_ITEMS } from './faq'
import {
  SITE_DESCRIPTION,
  SITE_FULL_NAME,
  SITE_KEYWORDS,
  SITE_LOGO_PATH,
  SITE_NAME,
  SITE_OG_IMAGE_PATH,
  SITE_TAGLINE,
  absoluteUrl,
  getSiteUrl,
} from './site'

export interface SeoMeta {
  /** 规范路径（不含查询串与 hash） */
  path: string
  title: string
  description: string
  robots: string
  ogType: 'website' | 'article'
  keywords: string
  jsonLd: Record<string, unknown>[]
}

type JsonLd = Record<string, unknown>

const INDEX = 'index,follow,max-image-preview:large,max-snippet:-1'
const NOINDEX = 'noindex,follow'

function site(): string {
  return getSiteUrl()
}

function orgRef(): JsonLd {
  return { '@id': `${site()}/#organization` }
}

function websiteRef(): JsonLd {
  return { '@id': `${site()}/#website` }
}

function organizationNode(): JsonLd {
  return {
    '@type': 'Organization',
    '@id': `${site()}/#organization`,
    name: SITE_FULL_NAME,
    alternateName: [SITE_NAME, 'Tangram World'],
    url: `${site()}/`,
    logo: {
      '@type': 'ImageObject',
      url: absoluteUrl(SITE_LOGO_PATH),
      width: 512,
      height: 512,
    },
    description: SITE_DESCRIPTION,
  }
}

function websiteNode(): JsonLd {
  return {
    '@type': 'WebSite',
    '@id': `${site()}/#website`,
    name: SITE_FULL_NAME,
    alternateName: 'Tangram World',
    url: `${site()}/`,
    description: SITE_DESCRIPTION,
    inLanguage: 'zh-CN',
    publisher: orgRef(),
  }
}

function webPageNode(path: string, name: string, description: string, type = 'WebPage'): JsonLd {
  return {
    '@type': type,
    '@id': `${absoluteUrl(path)}#webpage`,
    url: absoluteUrl(path),
    name,
    description,
    inLanguage: 'zh-CN',
    isPartOf: websiteRef(),
    about: { '@type': 'Thing', name: '七巧板 Tangram' },
  }
}

function breadcrumbNode(items: { name: string; path: string }[]): JsonLd {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${absoluteUrl(items[items.length - 1].path)}#breadcrumb`,
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  }
}

function itemListNode(items: { name: string; path: string }[], name: string): JsonLd {
  return {
    '@type': 'ItemList',
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: absoluteUrl(item.path),
      name: item.name,
    })),
  }
}

/* ------------------------------------------------------------------ */
/* 各路由的 SEO 定义                                                    */
/* ------------------------------------------------------------------ */

function homeSeo(): SeoMeta {
  const app: JsonLd = {
    '@type': 'SoftwareApplication',
    '@id': `${site()}/#app`,
    name: SITE_FULL_NAME,
    alternateName: '七巧板在线玩',
    url: `${site()}/`,
    applicationCategory: 'GameApplication',
    applicationSubCategory: '七巧板益智拼图',
    operatingSystem: 'Web',
    browserRequirements: '需要支持 JavaScript 的现代浏览器（Chrome、Edge、Safari、Firefox）',
    isAccessibleForFree: true,
    inLanguage: 'zh-CN',
    description: SITE_DESCRIPTION,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'CNY' },
    featureList: [
      `${LEVELS.length} 道经过几何校验的七巧板关卡`,
      '六大主题章节：几何启蒙、动物世界、人物百态、交通世界、建筑天地、创意挑战',
      '自由创作工坊：排列七块板、生成剪影、导出 PNG、发布挑战链接',
      '七巧课堂：历史、面积比例、旋转与翻转、教学建议',
      '无需注册，进度保存在本地浏览器',
    ],
    publisher: orgRef(),
  }

  return {
    path: '/',
    title: `${SITE_FULL_NAME} · ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    robots: INDEX,
    ogType: 'website',
    keywords: SITE_KEYWORDS.join(','),
    jsonLd: [
      websiteNode(),
      organizationNode(),
      webPageNode('/', `${SITE_FULL_NAME} · ${SITE_TAGLINE}`, SITE_DESCRIPTION),
      app,
      breadcrumbNode([{ name: '首页', path: '/' }]),
    ],
  }
}

function learnSeo(): SeoMeta {
  const description =
    '七巧课堂：用五分钟读懂七巧板。从宋代燕几图到清代七巧图的历史，七块板的组成与 4:2:1 面积比例，旋转与翻转的规律，以及 3–6 岁、6–9 岁、9 岁以上分龄教学建议与常见问题。'
  const article: JsonLd = {
    '@type': 'Article',
    '@id': `${absoluteUrl('/learn')}#article`,
    headline: '七巧课堂：七巧板的历史、组成、面积规律与玩法',
    description,
    url: absoluteUrl('/learn'),
    mainEntityOfPage: `${absoluteUrl('/learn')}#webpage`,
    inLanguage: 'zh-CN',
    isAccessibleForFree: true,
    author: { '@type': 'Organization', name: SITE_FULL_NAME, url: `${site()}/` },
    publisher: orgRef(),
    about: {
      '@type': 'Thing',
      name: '七巧板',
      sameAs: 'https://zh.wikipedia.org/wiki/%E4%B8%83%E5%B7%A7%E6%9D%BF',
    },
    educationalLevel: '全年龄',
    learningResourceType: '知识讲解',
    teaches: ['七巧板的组成', '七巧板面积比例', '旋转与翻转', '分龄教学建议'],
  }
  const faq: JsonLd = {
    '@type': 'FAQPage',
    '@id': `${absoluteUrl('/learn')}#faq`,
    url: absoluteUrl('/learn'),
    inLanguage: 'zh-CN',
    mainEntity: FAQ_ITEMS.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  }
  return {
    path: '/learn',
    title: '七巧课堂：七巧板的历史、组成、面积规律与玩法 | 七巧世界',
    description,
    robots: INDEX,
    ogType: 'article',
    keywords: '七巧板历史,七巧板组成,七巧板面积比例,七巧板怎么玩,七巧板教学,七巧板常见问题,Tangram',
    jsonLd: [
      webPageNode('/learn', '七巧课堂', description),
      article,
      faq,
      breadcrumbNode([
        { name: '首页', path: '/' },
        { name: '七巧课堂', path: '/learn' },
      ]),
    ],
  }
}

function chapterDescription(chapter: Chapter, levels: TangramLevel[]): string {
  return `${chapter.title}章节共 ${levels.length} 关七巧板关卡，${chapter.subtitle}。${chapter.description} 每一关都可用七块板真实拼出，支持拖动、45° 旋转、翻转与自动吸附，浏览器打开即玩。`
}

function playSeo(): SeoMeta {
  const description = `七巧世界全部 ${LEVELS.length} 道七巧板关卡，分为六大主题章节：几何启蒙、动物世界、人物百态、交通世界、建筑天地与创意挑战。每一关都由七块板真实拼出并通过几何校验，按难度循序渐进，支持提示与三星评价。`
  const chapterItems = CHAPTERS.map((c) => ({
    name: `${c.title}（${(LEVELS_BY_CHAPTER[c.id] ?? []).length} 关）`,
    path: `/play/${c.id}`,
  }))
  const collection: JsonLd = {
    ...webPageNode('/play', '玩七巧板 · 全部关卡', description, 'CollectionPage'),
    mainEntity: itemListNode(chapterItems, '七巧板章节列表'),
  }
  return {
    path: '/play',
    title: `玩七巧板：${LEVELS.length} 道在线闯关，六大主题章节 | 七巧世界`,
    description,
    robots: INDEX,
    ogType: 'website',
    keywords: '七巧板在线玩,七巧板闯关,七巧板关卡,七巧板拼图,免费七巧板游戏,Tangram puzzle',
    jsonLd: [
      collection,
      breadcrumbNode([
        { name: '首页', path: '/' },
        { name: '玩七巧板', path: '/play' },
      ]),
    ],
  }
}

function chapterSeo(chapter: Chapter): SeoMeta {
  const levels = LEVELS_BY_CHAPTER[chapter.id] ?? []
  const description = chapterDescription(chapter, levels)
  const path = `/play/${chapter.id}`
  const collection: JsonLd = {
    ...webPageNode(path, `${chapter.title} · 七巧板关卡`, description, 'CollectionPage'),
    mainEntity: itemListNode(
      levels.map((l) => ({ name: `第 ${l.index} 关 · ${l.title}`, path: `/play/${l.id}` })),
      `${chapter.title}关卡列表`,
    ),
  }
  return {
    path,
    title: `${chapter.title}（${levels.length} 关）：${chapter.subtitle} | 七巧世界`,
    description,
    robots: INDEX,
    ogType: 'website',
    keywords: `${chapter.title},七巧板${chapter.theme},${chapter.subtitle},七巧板关卡`,
    jsonLd: [
      collection,
      breadcrumbNode([
        { name: '首页', path: '/' },
        { name: '玩七巧板', path: '/play' },
        { name: chapter.title, path },
      ]),
    ],
  }
}

function levelSeo(level: TangramLevel): SeoMeta {
  const chapter = getChapterById(level.chapterId)
  const chapterTitle = chapter?.title ?? '七巧闯关'
  const path = `/play/${level.id}`
  const description = `七巧板关卡「${level.title}」：${level.description} 属于${chapterTitle}第 ${level.index} 关，难度${difficultyLabel(level.difficulty)}。提示：${level.regionHint}`
  const resource: JsonLd = {
    '@type': 'LearningResource',
    '@id': `${absoluteUrl(path)}#resource`,
    name: `七巧板关卡：${level.title}`,
    description,
    url: absoluteUrl(path),
    inLanguage: 'zh-CN',
    learningResourceType: '益智拼图游戏',
    educationalUse: '空间想象与几何启蒙',
    educationalLevel: '全年龄',
    isAccessibleForFree: true,
    position: level.index,
    about: { '@type': 'Thing', name: '七巧板 Tangram' },
    isPartOf: {
      '@type': 'CollectionPage',
      name: `${chapterTitle} · 七巧板关卡`,
      url: absoluteUrl(`/play/${level.chapterId}`),
    },
    provider: orgRef(),
  }
  const breadcrumbItems = [
    { name: '首页', path: '/' },
    { name: '玩七巧板', path: '/play' },
    { name: chapterTitle, path: `/play/${level.chapterId}` },
    { name: level.title, path },
  ]
  return {
    path,
    title: `七巧板「${level.title}」拼法 · 第 ${level.index} 关 ${chapterTitle} | 七巧世界`,
    description,
    robots: INDEX,
    ogType: 'article',
    keywords: `七巧板${level.title},${level.title}七巧板拼法,七巧板${chapterTitle},七巧板第${level.index}关,${level.category}`,
    jsonLd: [
      webPageNode(path, `七巧板关卡：${level.title}`, description),
      resource,
      breadcrumbNode(breadcrumbItems),
    ],
  }
}

function gallerySeo(): SeoMeta {
  const description = `七巧世界作品图鉴：${OFFICIAL_WORKS.length} 件官方精选七巧板作品，涵盖动物王国、人物百态、交通世界、建筑天地与创意图形。每一件作品都可以一键变成挑战题，也可以进入创作工坊拼出自己的版本。`
  const collection: JsonLd = {
    ...webPageNode('/gallery', '作品图鉴', description, 'CollectionPage'),
    mainEntity: itemListNode(
      OFFICIAL_WORKS.map((w) => ({ name: `${w.title}（${w.category}）`, path: `/gallery/${w.id}` })),
      '官方精选七巧板作品',
    ),
  }
  return {
    path: '/gallery',
    title: `作品图鉴：${OFFICIAL_WORKS.length} 件七巧板作品与玩家创作 | 七巧世界`,
    description,
    robots: INDEX,
    ogType: 'website',
    keywords: '七巧板作品,七巧板图案,七巧板拼图欣赏,七巧板挑战,七巧板图鉴',
    jsonLd: [
      collection,
      breadcrumbNode([
        { name: '首页', path: '/' },
        { name: '作品图鉴', path: '/gallery' },
      ]),
    ],
  }
}

function workSeo(work: WorkRecord): SeoMeta {
  const path = `/gallery/${work.id}`
  const description = `七巧板作品「${work.title}」：${work.description ?? '由七块标准七巧板拼成的剪影图形。'} 来自${work.category}，作者${work.author}。查看它的完整配色，或直接向这件作品发起七巧板挑战。`
  const artwork: JsonLd = {
    '@type': 'VisualArtwork',
    '@id': `${absoluteUrl(path)}#artwork`,
    name: work.title,
    description,
    url: absoluteUrl(path),
    artform: '七巧板拼图',
    artMedium: '七块标准七巧板',
    genre: work.category,
    inLanguage: 'zh-CN',
    isAccessibleForFree: true,
    creator: { '@type': 'Organization', name: work.author, url: `${site()}/` },
    dateCreated: new Date(work.createdAt).toISOString().slice(0, 10),
    isPartOf: websiteRef(),
  }
  return {
    path,
    title: `七巧板作品「${work.title}」· ${work.category} | 七巧世界`,
    description,
    robots: INDEX,
    ogType: 'article',
    keywords: `${work.title},七巧板${work.title},七巧板${work.category},七巧板作品`,
    jsonLd: [
      webPageNode(path, `七巧板作品：${work.title}`, description),
      artwork,
      breadcrumbNode([
        { name: '首页', path: '/' },
        { name: '作品图鉴', path: '/gallery' },
        { name: work.title, path },
      ]),
    ],
  }
}

function createSeo(): SeoMeta {
  const description =
    '七巧世界创作工坊：在自由画布上拖动、旋转、翻转七块标准七巧板，一键生成黑色剪影，导出 PNG 图片，或把作品发布成一条挑战链接，让朋友来拼你的谜题。'
  const howTo: JsonLd = {
    '@type': 'HowTo',
    '@id': `${absoluteUrl('/create')}#howto`,
    name: '如何用七巧板创作一道自己的谜题',
    description,
    totalTime: 'PT3M',
    inLanguage: 'zh-CN',
    step: [
      {
        '@type': 'HowToStep',
        position: 1,
        name: '排列七块板',
        text: '在创作画布上拖动七块标准七巧板，点击旋转 45° 或翻转，把七块板拼成你想要的图形。',
        url: absoluteUrl('/create'),
      },
      {
        '@type': 'HowToStep',
        position: 2,
        name: '生成剪影预览',
        text: '切换到黑色剪影模式，检查轮廓是否清晰可辨；也可以更换配色，决定作品的展示效果。',
        url: absoluteUrl('/create'),
      },
      {
        '@type': 'HowToStep',
        position: 3,
        name: '保存、导出或发布挑战',
        text: '保存到作品图鉴、导出 PNG 图片，或者生成挑战链接分享给朋友，对方看到剪影后要用七块板还原它。',
        url: absoluteUrl('/create'),
      },
    ],
  }
  return {
    path: '/create',
    title: '创作工坊：在线拼七巧板、生成剪影与挑战链接 | 七巧世界',
    description,
    robots: INDEX,
    ogType: 'website',
    keywords: '七巧板创作,七巧板拼图制作,七巧板剪影生成,七巧板出题,七巧板挑战链接',
    jsonLd: [
      webPageNode('/create', '创作工坊', description),
      howTo,
      breadcrumbNode([
        { name: '首页', path: '/' },
        { name: '创作工坊', path: '/create' },
      ]),
    ],
  }
}

function dailySeo(): SeoMeta {
  const today = dateKey()
  const level = getDailyLevel(today)
  const description = `七巧世界每日挑战：${today} 的固定谜题「${level.title}」。每天一道七巧板剪影，所有人拼同一块图形，不计时也能玩，完成后可以分享成绩。`
  return {
    path: '/daily',
    title: `每日挑战：${today} 的七巧板谜题「${level.title}」| 七巧世界`,
    description,
    robots: INDEX,
    ogType: 'website',
    keywords: '七巧板每日挑战,七巧板每日一题,今日七巧板',
    jsonLd: [
      webPageNode('/daily', `每日挑战 · ${level.title}`, description),
      breadcrumbNode([
        { name: '首页', path: '/' },
        { name: '每日挑战', path: '/daily' },
      ]),
    ],
  }
}

function profileSeo(): SeoMeta {
  return {
    path: '/profile',
    title: '个人中心：闯关进度、成就与我的作品 | 七巧世界',
    description: '查看你在七巧世界的闯关进度、获得星星、成就徽章与本地保存的作品。所有数据只保存在当前浏览器中。',
    robots: NOINDEX,
    ogType: 'website',
    keywords: '七巧板个人中心,七巧板成就',
    jsonLd: [webPageNode('/profile', '个人中心', '查看七巧板闯关进度、成就与我的作品')],
  }
}

function challengeSeo(): SeoMeta {
  return {
    path: '/challenge',
    title: '七巧板挑战：朋友出的题，你能拼出来吗？| 七巧世界',
    description: '接受朋友发来的七巧板挑战：看到一张黑色剪影，用七块标准七巧板把它还原出来。',
    robots: NOINDEX,
    ogType: 'website',
    keywords: '七巧板挑战,好友挑战',
    jsonLd: [webPageNode('/challenge', '七巧板挑战', '接受朋友发来的七巧板挑战')],
  }
}

export function notFoundSeo(path = '/404'): SeoMeta {
  return {
    path,
    title: '页面不存在 | 七巧世界',
    description: '你访问的页面不存在或已经被移走。回到七巧世界首页，继续玩七巧板。',
    robots: NOINDEX,
    ogType: 'website',
    keywords: '七巧世界',
    jsonLd: [webPageNode('/404', '页面不存在', '页面不存在')],
  }
}

/** 按路径解析 SEO 元信息（不含查询串） */
export function resolveSeo(rawPathname: string): SeoMeta {
  const pathname = `/${(rawPathname || '').replace(/^\/+|\/+$/g, '')}`.replace(/^\/$/, '/')

  if (pathname === '/') return homeSeo()
  if (pathname === '/learn') return learnSeo()
  if (pathname === '/play') return playSeo()
  if (pathname === '/gallery') return gallerySeo()
  if (pathname === '/create') return createSeo()
  if (pathname === '/daily') return dailySeo()
  if (pathname === '/profile') return profileSeo()
  if (pathname === '/challenge') return challengeSeo()

  const playMatch = /^\/play\/([^/]+)$/.exec(pathname)
  if (playMatch) {
    const id = decodeURIComponent(playMatch[1])
    const chapter = getChapterById(id)
    if (chapter) return chapterSeo(chapter)
    const level = getLevelById(id)
    if (level) return levelSeo(level)
    return notFoundSeo(pathname)
  }

  const galleryMatch = /^\/gallery\/([^/]+)$/.exec(pathname)
  if (galleryMatch) {
    const id = decodeURIComponent(galleryMatch[1])
    const work = OFFICIAL_WORKS.find((w) => w.id === id)
    if (work) return workSeo(work)
    return notFoundSeo(pathname)
  }

  return notFoundSeo(pathname)
}

/* ------------------------------------------------------------------ */
/* Head 标签输出（预渲染与客户端共用同一份数据）                          */
/* ------------------------------------------------------------------ */

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function escapeAttr(value: string): string {
  return escapeHtml(value).replace(/"/g, '&quot;')
}

export function serializeJsonLd(seo: SeoMeta): string {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': seo.jsonLd }).replace(/</g, '\\u003c')
}

/** 生成插入到 <head> 的完整标签块 */
export function buildHeadTags(seo: SeoMeta): string {
  const url = absoluteUrl(seo.path)
  const image = absoluteUrl(SITE_OG_IMAGE_PATH)
  const title = escapeHtml(seo.title)
  const description = escapeAttr(seo.description)
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta name="keywords" content="${escapeAttr(seo.keywords)}" />`,
    `<meta name="robots" content="${seo.robots}" />`,
    `<meta name="author" content="${SITE_FULL_NAME}" />`,
    `<link rel="canonical" href="${escapeAttr(url)}" />`,
    `<meta property="og:site_name" content="${SITE_FULL_NAME}" />`,
    `<meta property="og:locale" content="zh_CN" />`,
    `<meta property="og:type" content="${seo.ogType}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${escapeAttr(url)}" />`,
    `<meta property="og:image" content="${escapeAttr(image)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${escapeAttr(`${SITE_FULL_NAME} · ${SITE_TAGLINE}`)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${escapeAttr(image)}" />`,
    `<script type="application/ld+json" id="seo-jsonld">${serializeJsonLd(seo)}</script>`,
  ]
  return tags.join('\n    ')
}
