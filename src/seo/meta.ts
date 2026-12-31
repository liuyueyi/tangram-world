import { CHAPTERS, LEVELS, LEVELS_BY_CHAPTER, getChapterById, getLevelById } from '../data/localized'
import { OFFICIAL_WORKS, getDailyLevel } from '../data/presets'
import type { Chapter, TangramLevel, WorkRecord } from '../engine/types'
import { dateKey, difficultyLabel } from '../utils/format'
import { authorLabel, categoryLabel, localizeChapter, localizeLevelDescription, localizeLevelHint, localizeLevelTitle, localizeOfficialWork, siteText } from '../i18n/content'
import { getActiveLocale, localeFromPathname, localizePath, LOCALES, LOCALE_META, stripLocalePrefix, type Locale } from '../i18n/locale'
import { FAQ_ITEMS } from './faq'
import { SITE_LOGO_PATH, SITE_OG_IMAGE_PATH, absoluteUrl, getSiteUrl } from './site'

export interface SeoMeta {
  /** 规范路径（含语言前缀，例如英文为 /en/play） */
  path: string
  /** 页面语言 */
  locale: Locale
  /** 各语言版本路径（用于 hreflang 互链） */
  alternates: Record<Locale, string>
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

/** 站点内部路径 → 指定语言的路径 */
function lp(locale: Locale, basePath: string): string {
  return localizePath(basePath, locale)
}

function htmlLang(locale: Locale): string {
  return LOCALE_META[locale].htmlLang
}

function orgRef(): JsonLd {
  return { '@id': `${site()}/#organization` }
}

function websiteRef(): JsonLd {
  return { '@id': `${site()}/#website` }
}

function organizationNode(locale: Locale): JsonLd {
  const s = siteText(locale)
  return {
    '@type': 'Organization',
    '@id': `${site()}/#organization`,
    name: s.fullName,
    alternateName: locale === 'en' ? ['Tangram World', '七巧世界'] : ['七巧世界', 'Tangram World'],
    url: `${site()}/`,
    logo: {
      '@type': 'ImageObject',
      url: absoluteUrl(SITE_LOGO_PATH),
      width: 512,
      height: 512,
    },
    description: s.description,
  }
}

function websiteNode(locale: Locale): JsonLd {
  const s = siteText(locale)
  return {
    '@type': 'WebSite',
    '@id': `${site()}/#website`,
    name: s.fullName,
    alternateName: locale === 'en' ? '七巧世界' : 'Tangram World',
    url: `${site()}/`,
    description: s.description,
    inLanguage: htmlLang(locale),
    publisher: orgRef(),
  }
}

function webPageNode(locale: Locale, basePath: string, name: string, description: string, type = 'WebPage'): JsonLd {
  const path = lp(locale, basePath)
  return {
    '@type': type,
    '@id': `${absoluteUrl(path)}#webpage`,
    url: absoluteUrl(path),
    name,
    description,
    inLanguage: htmlLang(locale),
    isPartOf: websiteRef(),
    about: { '@type': 'Thing', name: locale === 'en' ? 'Tangram' : '七巧板 Tangram' },
  }
}

function breadcrumbNode(locale: Locale, items: { name: string; basePath: string }[]): JsonLd {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${absoluteUrl(lp(locale, items[items.length - 1].basePath))}#breadcrumb`,
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: absoluteUrl(lp(locale, item.basePath)),
    })),
  }
}

function itemListNode(locale: Locale, items: { name: string; basePath: string }[], name: string): JsonLd {
  return {
    '@type': 'ItemList',
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: absoluteUrl(lp(locale, item.basePath)),
      name: item.name,
    })),
  }
}

function build(
  locale: Locale,
  basePath: string,
  fields: {
    title: string
    description: string
    robots?: string
    ogType: 'website' | 'article'
    keywords: string
    jsonLd: JsonLd[]
  },
): SeoMeta {
  return {
    path: lp(locale, basePath),
    locale,
    alternates: {
      zh: lp('zh', basePath),
      en: lp('en', basePath),
    },
    robots: fields.robots ?? INDEX,
    title: fields.title,
    description: fields.description,
    ogType: fields.ogType,
    keywords: fields.keywords,
    jsonLd: fields.jsonLd,
  }
}

const HOME_NAME: Record<Locale, string> = { zh: '首页', en: 'Home' }
const PLAY_NAME: Record<Locale, string> = { zh: '玩七巧板', en: 'Play Tangram' }

/* ------------------------------------------------------------------ */
/* 各路由的 SEO 定义                                                    */
/* ------------------------------------------------------------------ */

function homeSeo(locale: Locale): SeoMeta {
  const en = locale === 'en'
  const s = siteText(locale)
  const app: JsonLd = {
    '@type': 'SoftwareApplication',
    '@id': `${site()}/#app`,
    name: s.fullName,
    alternateName: en ? 'Tangram puzzle online' : '七巧板在线玩',
    url: `${site()}/`,
    applicationCategory: 'GameApplication',
    applicationSubCategory: en ? 'Tangram puzzle game' : '七巧板益智拼图',
    operatingSystem: 'Web',
    browserRequirements: en ? 'Requires a modern browser with JavaScript (Chrome, Edge, Safari, Firefox)' : '需要支持 JavaScript 的现代浏览器（Chrome、Edge、Safari、Firefox）',
    isAccessibleForFree: true,
    inLanguage: htmlLang(locale),
    description: s.description,
    offers: { '@type': 'Offer', price: '0', priceCurrency: en ? 'USD' : 'CNY' },
    featureList: en
      ? [
          `${LEVELS.length} geometry-verified tangram levels`,
          'Seven themed chapters: Geometry Basics, Animal Kingdom, People in Motion, Transport, Architecture, Letters & Tableware and Creative Challenges',
          'Free creation studio: arrange the seven pieces, generate a silhouette, export PNG and publish challenge links',
          'Tangram Classroom: history, area ratios, rotation and flipping, teaching tips',
          'No sign-up — progress is saved locally in your browser',
        ]
      : [
          `${LEVELS.length} 道经过几何校验的七巧板关卡`,
          '七大主题章节：几何启蒙、动物世界、人物百态、交通世界、建筑天地、字母与餐具、创意挑战',
          '自由创作工坊：排列七块板、生成剪影、导出 PNG、发布挑战链接',
          '七巧课堂：历史、面积比例、旋转与翻转、教学建议',
          '无需注册，进度保存在本地浏览器',
        ],
    publisher: orgRef(),
  }

  return build(locale, '/', {
    title: `${s.fullName} · ${s.tagline}`,
    description: s.description,
    ogType: 'website',
    keywords: s.keywords.join(','),
    jsonLd: [
      websiteNode(locale),
      organizationNode(locale),
      webPageNode(locale, '/', `${s.fullName} · ${s.tagline}`, s.description),
      app,
      breadcrumbNode(locale, [{ name: HOME_NAME[locale], basePath: '/' }]),
    ],
  })
}

function learnSeo(locale: Locale): SeoMeta {
  const en = locale === 'en'
  const description = en
    ? 'Tangram Classroom: understand tangram in five minutes. From Song-dynasty Yanji tables to Qing tangram catalogues, the seven pieces and their 4:2:1 area ratio, the rules of rotation and flipping, plus age-grouped teaching tips for 3–6, 6–9 and 9+, and FAQ.'
    : '七巧课堂：用五分钟读懂七巧板。从宋代燕几图到清代七巧图的历史，七块板的组成与 4:2:1 面积比例，旋转与翻转的规律，以及 3–6 岁、6–9 岁、9 岁以上分龄教学建议与常见问题。'
  const article: JsonLd = {
    '@type': 'Article',
    '@id': `${absoluteUrl(lp(locale, '/learn'))}#article`,
    headline: en ? 'Tangram Classroom: the history, pieces, area rules and gameplay of tangram' : '七巧课堂：七巧板的历史、组成、面积规律与玩法',
    description,
    url: absoluteUrl(lp(locale, '/learn')),
    mainEntityOfPage: `${absoluteUrl(lp(locale, '/learn'))}#webpage`,
    inLanguage: htmlLang(locale),
    isAccessibleForFree: true,
    author: { '@type': 'Organization', name: siteText(locale).fullName, url: `${site()}/` },
    publisher: orgRef(),
    about: {
      '@type': 'Thing',
      name: en ? 'Tangram' : '七巧板',
      sameAs: en ? 'https://en.wikipedia.org/wiki/Tangram' : 'https://zh.wikipedia.org/wiki/%E4%B8%83%E5%B7%A7%E6%9D%BF',
    },
    educationalLevel: en ? 'All ages' : '全年龄',
    learningResourceType: en ? 'Explainer' : '知识讲解',
    teaches: en
      ? ['The seven tangram pieces', 'Tangram area ratios', 'Rotation and flipping', 'Age-grouped teaching tips']
      : ['七巧板的组成', '七巧板面积比例', '旋转与翻转', '分龄教学建议'],
  }
  const faq: JsonLd = {
    '@type': 'FAQPage',
    '@id': `${absoluteUrl(lp(locale, '/learn'))}#faq`,
    url: absoluteUrl(lp(locale, '/learn')),
    inLanguage: htmlLang(locale),
    mainEntity: FAQ_ITEMS.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  }
  return build(locale, '/learn', {
    title: en ? 'Tangram Classroom: history, pieces, area rules and how to play | Tangram World' : '七巧课堂：七巧板的历史、组成、面积规律与玩法 | 七巧世界',
    description,
    ogType: 'article',
    keywords: en
      ? 'tangram history,tangram pieces,tangram area ratio,how to play tangram,tangram teaching,tangram FAQ,Tangram'
      : '七巧板历史,七巧板组成,七巧板面积比例,七巧板怎么玩,七巧板教学,七巧板常见问题,Tangram',
    jsonLd: [
      webPageNode(locale, '/learn', en ? 'Tangram Classroom' : '七巧课堂', description),
      article,
      faq,
      breadcrumbNode(locale, [
        { name: HOME_NAME[locale], basePath: '/' },
        { name: en ? 'Tangram Classroom' : '七巧课堂', basePath: '/learn' },
      ]),
    ],
  })
}

function chapterTitleOf(chapter: Chapter, locale: Locale): string {
  return localizeChapter(chapter, 'title', locale)
}

function chapterDescription(chapter: Chapter, levels: TangramLevel[], locale: Locale): string {
  const title = chapterTitleOf(chapter, locale)
  const subtitle = localizeChapter(chapter, 'subtitle', locale)
  const desc = localizeChapter(chapter, 'description', locale)
  if (locale === 'en') {
    return `${title} has ${levels.length} tangram levels: ${subtitle}. ${desc} Every level can be genuinely assembled from the seven pieces, with drag, 45° rotation, flipping and snapping — play instantly in your browser.`
  }
  return `${title}章节共 ${levels.length} 关七巧板关卡，${subtitle}。${desc} 每一关都可用七块板真实拼出，支持拖动、45° 旋转、翻转与自动吸附，浏览器打开即玩。`
}

function playSeo(locale: Locale): SeoMeta {
  const en = locale === 'en'
  const description = en
    ? `All ${LEVELS.length} tangram levels on Tangram World, grouped into seven themed chapters: Geometry Basics, Animal Kingdom, People in Motion, Transport, Architecture, Letters & Tableware and Creative Challenges. Every level is genuinely assembled from the seven pieces and geometry-verified, progressing by difficulty with hints and three-star scoring.`
    : `七巧世界全部 ${LEVELS.length} 道七巧板关卡，分为七大主题章节：几何启蒙、动物世界、人物百态、交通世界、建筑天地、字母与餐具与创意挑战。每一关都由七块板真实拼出并通过几何校验，按难度循序渐进，支持提示与三星评价。`
  const chapterItems = CHAPTERS.map((c) => ({
    name: en ? `${chapterTitleOf(c, locale)} (${(LEVELS_BY_CHAPTER[c.id] ?? []).length} levels)` : `${chapterTitleOf(c, locale)}（${(LEVELS_BY_CHAPTER[c.id] ?? []).length} 关）`,
    basePath: `/play/${c.id}`,
  }))
  const collection: JsonLd = {
    ...webPageNode(locale, '/play', en ? 'Play Tangram · All levels' : '玩七巧板 · 全部关卡', description, 'CollectionPage'),
    mainEntity: itemListNode(locale, chapterItems, en ? 'Tangram chapters' : '七巧板章节列表'),
  }
  return build(locale, '/play', {
    title: en ? `Play Tangram: ${LEVELS.length} online levels across seven themed chapters | Tangram World` : `玩七巧板：${LEVELS.length} 道在线闯关，七大主题章节 | 七巧世界`,
    description,
    ogType: 'website',
    keywords: en ? 'tangram online,tangram game,tangram levels,tangram puzzle,free tangram game,Tangram puzzle' : '七巧板在线玩,七巧板闯关,七巧板关卡,七巧板拼图,免费七巧板游戏,Tangram puzzle',
    jsonLd: [
      collection,
      breadcrumbNode(locale, [
        { name: HOME_NAME[locale], basePath: '/' },
        { name: PLAY_NAME[locale], basePath: '/play' },
      ]),
    ],
  })
}

function chapterSeo(chapter: Chapter, locale: Locale): SeoMeta {
  const en = locale === 'en'
  const levels = LEVELS_BY_CHAPTER[chapter.id] ?? []
  const description = chapterDescription(chapter, levels, locale)
  const title = chapterTitleOf(chapter, locale)
  const subtitle = localizeChapter(chapter, 'subtitle', locale)
  const theme = localizeChapter(chapter, 'theme', locale)
  const basePath = `/play/${chapter.id}`
  const collection: JsonLd = {
    ...webPageNode(locale, basePath, en ? `${title} · Tangram levels` : `${title} · 七巧板关卡`, description, 'CollectionPage'),
    mainEntity: itemListNode(
      locale,
      levels.map((l) => ({
        name: en ? `Level ${l.index} · ${localizeLevelTitle(l.title, locale)}` : `第 ${l.index} 关 · ${localizeLevelTitle(l.title, locale)}`,
        basePath: `/play/${l.id}`,
      })),
      en ? `${title} level list` : `${title}关卡列表`,
    ),
  }
  return build(locale, basePath, {
    title: en ? `${title} (${levels.length} levels): ${subtitle} | Tangram World` : `${title}（${levels.length} 关）：${subtitle} | 七巧世界`,
    description,
    ogType: 'website',
    keywords: en ? `${title},tangram ${theme},${subtitle},tangram levels` : `${title},七巧板${theme},${subtitle},七巧板关卡`,
    jsonLd: [
      collection,
      breadcrumbNode(locale, [
        { name: HOME_NAME[locale], basePath: '/' },
        { name: PLAY_NAME[locale], basePath: '/play' },
        { name: title, basePath },
      ]),
    ],
  })
}

function levelSeo(level: TangramLevel, locale: Locale): SeoMeta {
  const en = locale === 'en'
  const chapter = getChapterById(level.chapterId)
  const chapterTitle = chapter ? chapterTitleOf(chapter, locale) : en ? 'Tangram Levels' : '七巧闯关'
  const basePath = `/play/${level.id}`
  const title = localizeLevelTitle(level.title, locale)
  const desc = localizeLevelDescription(level.description, locale)
  const hint = localizeLevelHint(level.regionHint, locale)
  const difficulty = difficultyLabel(level.difficulty, locale)
  const category = categoryLabel(level.category, locale)
  const description = en
    ? `Tangram level “${title}”: ${desc} Level ${level.index} in ${chapterTitle}, difficulty ${difficulty}. Hint: ${hint}`
    : `七巧板关卡「${title}」：${desc} 属于${chapterTitle}第 ${level.index} 关，难度${difficulty}。提示：${hint}`
  const resource: JsonLd = {
    '@type': 'LearningResource',
    '@id': `${absoluteUrl(lp(locale, basePath))}#resource`,
    name: en ? `Tangram level: ${title}` : `七巧板关卡：${title}`,
    description,
    url: absoluteUrl(lp(locale, basePath)),
    inLanguage: htmlLang(locale),
    learningResourceType: en ? 'Puzzle game' : '益智拼图游戏',
    educationalUse: en ? 'Spatial reasoning and early geometry' : '空间想象与几何启蒙',
    educationalLevel: en ? 'All ages' : '全年龄',
    isAccessibleForFree: true,
    position: level.index,
    about: { '@type': 'Thing', name: en ? 'Tangram' : '七巧板 Tangram' },
    isPartOf: {
      '@type': 'CollectionPage',
      name: en ? `${chapterTitle} · Tangram levels` : `${chapterTitle} · 七巧板关卡`,
      url: absoluteUrl(lp(locale, `/play/${level.chapterId}`)),
    },
    provider: orgRef(),
  }
  const breadcrumbItems = [
    { name: HOME_NAME[locale], basePath: '/' },
    { name: PLAY_NAME[locale], basePath: '/play' },
    { name: chapterTitle, basePath: `/play/${level.chapterId}` },
    { name: title, basePath },
  ]
  return build(locale, basePath, {
    title: en ? `Tangram “${title}” solution · Level ${level.index}, ${chapterTitle} | Tangram World` : `七巧板「${title}」拼法 · 第 ${level.index} 关 ${chapterTitle} | 七巧世界`,
    description,
    ogType: 'article',
    keywords: en
      ? `tangram ${title},${title} tangram solution,tangram ${chapterTitle},tangram level ${level.index},${category}`
      : `七巧板${title},${title}七巧板拼法,七巧板${chapterTitle},七巧板第${level.index}关,${level.category}`,
    jsonLd: [
      webPageNode(locale, basePath, en ? `Tangram level: ${title}` : `七巧板关卡：${title}`, description),
      resource,
      breadcrumbNode(locale, breadcrumbItems),
    ],
  })
}

function workTitleOf(work: WorkRecord, locale: Locale): string {
  return localizeOfficialWork(work.id, 'title', work.title, locale)
}

function workDescOf(work: WorkRecord, locale: Locale): string {
  return localizeOfficialWork(work.id, 'description', work.description ?? '', locale)
}

function gallerySeo(locale: Locale): SeoMeta {
  const en = locale === 'en'
  const description = en
    ? `Tangram World gallery: ${OFFICIAL_WORKS.length} featured tangram works covering Animal Kingdom, People, Transport, Architecture and Creative Shapes. Every work can become a challenge in one click, or be rebuilt in the studio in your own colours.`
    : `七巧世界作品图鉴：${OFFICIAL_WORKS.length} 件官方精选七巧板作品，涵盖动物王国、人物百态、交通世界、建筑天地与创意图形。每一件作品都可以一键变成挑战题，也可以进入创作工坊拼出自己的版本。`
  const collection: JsonLd = {
    ...webPageNode(locale, '/gallery', en ? 'Gallery' : '作品图鉴', description, 'CollectionPage'),
    mainEntity: itemListNode(
      locale,
      OFFICIAL_WORKS.map((w) => ({
        name: en ? `${workTitleOf(w, locale)} (${categoryLabel(w.category, locale)})` : `${workTitleOf(w, locale)}（${categoryLabel(w.category, locale)}）`,
        basePath: `/gallery/${w.id}`,
      })),
      en ? 'Featured tangram works' : '官方精选七巧板作品',
    ),
  }
  return build(locale, '/gallery', {
    title: en ? `Gallery: ${OFFICIAL_WORKS.length} tangram works and player creations | Tangram World` : `作品图鉴：${OFFICIAL_WORKS.length} 件七巧板作品与玩家创作 | 七巧世界`,
    description,
    ogType: 'website',
    keywords: en ? 'tangram works,tangram shapes,tangram pictures,tangram challenge,tangram gallery' : '七巧板作品,七巧板图案,七巧板拼图欣赏,七巧板挑战,七巧板图鉴',
    jsonLd: [
      collection,
      breadcrumbNode(locale, [
        { name: HOME_NAME[locale], basePath: '/' },
        { name: en ? 'Gallery' : '作品图鉴', basePath: '/gallery' },
      ]),
    ],
  })
}

function workSeo(work: WorkRecord, locale: Locale): SeoMeta {
  const en = locale === 'en'
  const basePath = `/gallery/${work.id}`
  const title = workTitleOf(work, locale)
  const category = categoryLabel(work.category, locale)
  const author = authorLabel(work.author, locale)
  const rawDesc = workDescOf(work, locale)
  const description = en
    ? `Tangram work “${title}”: ${rawDesc || 'a silhouette assembled from the seven standard tangram pieces.'} Category: ${category}. Author: ${author}. See its full colours, or take on the tangram challenge right away.`
    : `七巧板作品「${title}」：${rawDesc || '由七块标准七巧板拼成的剪影图形。'} 来自${category}，作者${author}。查看它的完整配色，或直接向这件作品发起七巧板挑战。`
  const artwork: JsonLd = {
    '@type': 'VisualArtwork',
    '@id': `${absoluteUrl(lp(locale, basePath))}#artwork`,
    name: title,
    description,
    url: absoluteUrl(lp(locale, basePath)),
    artform: en ? 'Tangram puzzle' : '七巧板拼图',
    artMedium: en ? 'Seven standard tangram pieces' : '七块标准七巧板',
    genre: category,
    inLanguage: htmlLang(locale),
    isAccessibleForFree: true,
    creator: { '@type': 'Organization', name: author, url: `${site()}/` },
    dateCreated: new Date(work.createdAt).toISOString().slice(0, 10),
    isPartOf: websiteRef(),
  }
  return build(locale, basePath, {
    title: en ? `Tangram work “${title}” · ${category} | Tangram World` : `七巧板作品「${title}」· ${category} | 七巧世界`,
    description,
    ogType: 'article',
    keywords: en ? `${title},tangram ${title},tangram ${category},tangram works` : `${title},七巧板${title},七巧板${category},七巧板作品`,
    jsonLd: [
      webPageNode(locale, basePath, en ? `Tangram work: ${title}` : `七巧板作品：${title}`, description),
      artwork,
      breadcrumbNode(locale, [
        { name: HOME_NAME[locale], basePath: '/' },
        { name: en ? 'Gallery' : '作品图鉴', basePath: '/gallery' },
        { name: title, basePath },
      ]),
    ],
  })
}

function createSeo(locale: Locale): SeoMeta {
  const en = locale === 'en'
  const description = en
    ? 'Tangram World Studio: drag, rotate and flip the seven standard tangram pieces on a free canvas, generate a black silhouette in one click, export a PNG, or publish your work as a challenge link for friends to solve.'
    : '七巧世界创作工坊：在自由画布上拖动、旋转、翻转七块标准七巧板，一键生成黑色剪影，导出 PNG 图片，或把作品发布成一条挑战链接，让朋友来拼你的谜题。'
  const createUrl = absoluteUrl(lp(locale, '/create'))
  const howTo: JsonLd = {
    '@type': 'HowTo',
    '@id': `${createUrl}#howto`,
    name: en ? 'How to create your own tangram puzzle' : '如何用七巧板创作一道自己的谜题',
    description,
    totalTime: 'PT3M',
    inLanguage: htmlLang(locale),
    step: en
      ? [
          {
            '@type': 'HowToStep',
            position: 1,
            name: 'Arrange the seven pieces',
            text: 'Drag the seven standard tangram pieces on the creation canvas, rotate them in 45° steps or flip them to build the shape you want.',
            url: createUrl,
          },
          {
            '@type': 'HowToStep',
            position: 2,
            name: 'Preview the silhouette',
            text: 'Switch to black silhouette mode to check that the outline reads clearly; you can also change the colour scheme to style your work.',
            url: createUrl,
          },
          {
            '@type': 'HowToStep',
            position: 3,
            name: 'Save, export or publish a challenge',
            text: 'Save it to the gallery, export a PNG, or generate a challenge link to share with friends — they see the silhouette and rebuild it with the seven pieces.',
            url: createUrl,
          },
        ]
      : [
          {
            '@type': 'HowToStep',
            position: 1,
            name: '排列七块板',
            text: '在创作画布上拖动七块标准七巧板，点击旋转 45° 或翻转，把七块板拼成你想要的图形。',
            url: createUrl,
          },
          {
            '@type': 'HowToStep',
            position: 2,
            name: '生成剪影预览',
            text: '切换到黑色剪影模式，检查轮廓是否清晰可辨；也可以更换配色，决定作品的展示效果。',
            url: createUrl,
          },
          {
            '@type': 'HowToStep',
            position: 3,
            name: '保存、导出或发布挑战',
            text: '保存到作品图鉴、导出 PNG 图片，或者生成挑战链接分享给朋友，对方看到剪影后要用七块板还原它。',
            url: createUrl,
          },
        ],
  }
  return build(locale, '/create', {
    title: en ? 'Studio: build tangram shapes, generate silhouettes and challenge links | Tangram World' : '创作工坊：在线拼七巧板、生成剪影与挑战链接 | 七巧世界',
    description,
    ogType: 'website',
    keywords: en ? 'tangram creator,tangram maker,tangram silhouette generator,tangram puzzle maker,tangram challenge link' : '七巧板创作,七巧板拼图制作,七巧板剪影生成,七巧板出题,七巧板挑战链接',
    jsonLd: [
      webPageNode(locale, '/create', en ? 'Studio' : '创作工坊', description),
      howTo,
      breadcrumbNode(locale, [
        { name: HOME_NAME[locale], basePath: '/' },
        { name: en ? 'Studio' : '创作工坊', basePath: '/create' },
      ]),
    ],
  })
}

function dailySeo(locale: Locale): SeoMeta {
  const en = locale === 'en'
  const today = dateKey()
  const level = getDailyLevel(today)
  const title = localizeLevelTitle(level.title, locale)
  const description = en
    ? `Tangram World Daily Challenge: the fixed puzzle for ${today}, “${title}”. One tangram silhouette a day — everyone solves the same shape, no timer required, and you can share your result when you finish.`
    : `七巧世界每日挑战：${today} 的固定谜题「${title}」。每天一道七巧板剪影，所有人拼同一块图形，不计时也能玩，完成后可以分享成绩。`
  return build(locale, '/daily', {
    title: en ? `Daily Challenge: ${today} tangram puzzle “${title}” | Tangram World` : `每日挑战：${today} 的七巧板谜题「${title}」| 七巧世界`,
    description,
    ogType: 'website',
    keywords: en ? 'tangram daily challenge,tangram puzzle of the day,daily tangram' : '七巧板每日挑战,七巧板每日一题,今日七巧板',
    jsonLd: [
      webPageNode(locale, '/daily', en ? `Daily Challenge · ${title}` : `每日挑战 · ${title}`, description),
      breadcrumbNode(locale, [
        { name: HOME_NAME[locale], basePath: '/' },
        { name: en ? 'Daily Challenge' : '每日挑战', basePath: '/daily' },
      ]),
    ],
  })
}

function profileSeo(locale: Locale): SeoMeta {
  const en = locale === 'en'
  return build(locale, '/profile', {
    title: en ? 'My Space: progress, achievements and my works | Tangram World' : '个人中心：闯关进度、成就与我的作品 | 七巧世界',
    description: en
      ? 'See your Tangram World progress, stars, achievement badges and locally saved works. All data stays in this browser.'
      : '查看你在七巧世界的闯关进度、获得星星、成就徽章与本地保存的作品。所有数据只保存在当前浏览器中。',
    robots: NOINDEX,
    ogType: 'website',
    keywords: en ? 'tangram profile,tangram achievements' : '七巧板个人中心,七巧板成就',
    jsonLd: [
      webPageNode(
        locale,
        '/profile',
        en ? 'My Space' : '个人中心',
        en ? 'View your tangram progress, achievements and works' : '查看七巧板闯关进度、成就与我的作品',
      ),
    ],
  })
}

function challengeSeo(locale: Locale): SeoMeta {
  const en = locale === 'en'
  return build(locale, '/challenge', {
    title: en ? "Tangram Challenge: can you solve a friend's puzzle? | Tangram World" : '七巧板挑战：朋友出的题，你能拼出来吗？| 七巧世界',
    description: en
      ? 'Take on a tangram challenge from a friend: study the black silhouette and rebuild it with the seven standard tangram pieces.'
      : '接受朋友发来的七巧板挑战：看到一张黑色剪影，用七块标准七巧板把它还原出来。',
    robots: NOINDEX,
    ogType: 'website',
    keywords: en ? 'tangram challenge,challenge a friend' : '七巧板挑战,好友挑战',
    jsonLd: [
      webPageNode(
        locale,
        '/challenge',
        en ? 'Tangram Challenge' : '七巧板挑战',
        en ? 'Take on a tangram challenge from a friend' : '接受朋友发来的七巧板挑战',
      ),
    ],
  })
}

function leaderboardSeo(locale: Locale): SeoMeta {
  const en = locale === 'en'
  return build(locale, '/leaderboard', {
    title: en ? 'Leaderboard: fastest times and fewest moves for every level | Tangram World' : '排行榜：各关卡最快耗时与最少步数榜单 | 七巧世界',
    description: en
      ? 'Compete on per-level tangram leaderboards for fastest completion time and fewest moves. Verified placements, signed-in and guest entries.'
      : '挑战每一关七巧板的耗时榜与步数榜：用时越短、步数越少排名越靠前，所有成绩经服务端解法校验，支持登录或游客昵称上榜。',
    ogType: 'website',
    keywords: en ? 'tangram leaderboard,tangram speedrun,puzzle ranking' : '七巧板排行榜,拼图耗时榜,最少步数榜',
    jsonLd: [
      webPageNode(
        locale,
        '/leaderboard',
        en ? 'Leaderboard' : '排行榜',
        en ? 'Fastest times and fewest moves per tangram level' : '各关卡最快耗时与最少步数榜单',
      ),
    ],
  })
}

function exploreSeo(locale: Locale): SeoMeta {
  const en = locale === 'en'
  return build(locale, '/explore', {
    title: en ? 'Silhouette Plaza: community tangram challenges | Tangram World' : '剪影广场：玩家自由创作的七巧板剪影挑战 | 七巧世界',
    description: en
      ? 'Browse tangram silhouettes created and shared by Tangram World players. Pick one and rebuild it with the seven standard pieces, or publish your own creation for others to solve.'
      : '剪影广场汇集玩家自由创作的七巧板剪影：只展示黑色轮廓，不剧透配色。挑一个顺眼的剪影用七块标准板还原，也可以发布自己的创作让其他玩家来挑战。',
    ogType: 'website',
    keywords: en
      ? 'tangram community,share tangram puzzle,tangram silhouette challenge'
      : '七巧板剪影,玩家创作,七巧板挑战分享,剪影广场',
    jsonLd: [
      webPageNode(
        locale,
        '/explore',
        en ? 'Silhouette Plaza' : '剪影广场',
        en ? 'Community-created tangram silhouettes to solve' : '玩家自由创作的七巧板剪影，供所有玩家挑战',
      ),
    ],
  })
}

function loginSeo(locale: Locale): SeoMeta {
  const en = locale === 'en'
  return build(locale, '/login', {
    title: en ? 'Sign in | Tangram World' : '登录 / 注册账号 | 七巧世界',
    description: en ? 'Sign in with email verification code, Google or GitHub to appear on the leaderboard with your nickname.' : '使用邮箱验证码或 Google、GitHub 登录七巧世界，以专属昵称登上排行榜。',
    robots: NOINDEX,
    ogType: 'website',
    keywords: en ? 'tangram login' : '七巧世界登录',
    jsonLd: [webPageNode(locale, '/login', en ? 'Sign in' : '登录七巧世界', en ? 'Sign in to Tangram World' : '登录七巧世界账号')],
  })
}

function complianceSeo(
  locale: Locale,
  basePath: '/privacy' | '/terms' | '/support',
  titles: { zh: string; en: string },
  descriptions: { zh: string; en: string },
  keywords: { zh: string; en: string },
): SeoMeta {
  const en = locale === 'en'
  const name = en ? titles.en : titles.zh
  const description = en ? descriptions.en : descriptions.zh
  return build(locale, basePath, {
    title: `${name} | ${siteText(locale).fullName}`,
    description,
    ogType: 'website',
    keywords: en ? keywords.en : keywords.zh,
    jsonLd: [
      webPageNode(locale, basePath, name, description),
      breadcrumbNode(locale, [
        { name: HOME_NAME[locale], basePath: '/' },
        { name, basePath },
      ]),
    ],
  })
}

function privacySeo(locale: Locale): SeoMeta {
  return complianceSeo(
    locale,
    '/privacy',
    { zh: '隐私政策', en: 'Privacy Policy' },
    {
      zh: '七巧世界隐私政策：Android 应用完全离线运行、不申请网络权限、不收集任何个人数据且关闭云端备份；网页版进度本地保存，仅在用户自愿登录时处理账号信息。',
      en: 'Tangram World Privacy Policy: the Android app works completely offline, collects no personal data and disables cloud backup; the website saves progress locally and only processes account data if you voluntarily sign in.',
    },
    { zh: '七巧世界隐私政策,七巧板离线,隐私保护,Play 数据安全', en: 'tangram privacy policy,tangram offline,privacy,Google Play data safety' },
  )
}

function termsSeo(locale: Locale): SeoMeta {
  return complianceSeo(
    locale,
    '/terms',
    { zh: '服务条款', en: 'Terms of Service' },
    {
      zh: '七巧世界服务条款：免费全年龄七巧板游戏的使用规范、创作内容授权、知识产权与免责声明，适用于网站与 Google Play Android 应用。',
      en: 'Tangram World Terms of Service: usage rules, licensing of your creations, intellectual property and disclaimers for the website and the Google Play Android app.',
    },
    { zh: '七巧世界服务条款,用户协议,七巧板使用规范', en: 'tangram terms of service,tangram user agreement' },
  )
}

function supportSeo(locale: Locale): SeoMeta {
  return complianceSeo(
    locale,
    '/support',
    { zh: '帮助与支持', en: 'Help & Support' },
    {
      zh: '七巧世界帮助中心：Android 离线使用、本地进度与换机迁移、提示次数、语言切换、数据删除及开发者反馈渠道。',
      en: 'Tangram World Help & Support: offline Android usage, local progress and device migration, hints, language switching, data deletion and developer contact channels.',
    },
    { zh: '七巧世界帮助,七巧板常见问题,Android 支持', en: 'tangram help,tangram FAQ,Android support' },
  )
}

function editorSeo(locale: Locale): SeoMeta {
  const en = locale === 'en'
  return build(locale, '/editor', {
    title: en ? 'Level Editor | Tangram World' : '关卡编辑 | 七巧世界',
    description: en
      ? 'Edit tangram level information — title, description, difficulty and the reference arrangement of the seven pieces — and export the overrides as JSON.'
      : '编辑七巧板关卡信息：标题、描述、难度与七块板的参考解，可导出覆盖 JSON 写回仓库。',
    robots: NOINDEX,
    ogType: 'website',
    keywords: en ? 'tangram level editor' : '七巧板关卡编辑',
    jsonLd: [webPageNode(locale, '/editor', en ? 'Level Editor' : '关卡编辑', en ? 'Edit tangram level information' : '编辑七巧板关卡信息')],
  })
}

export function notFoundSeo(basePath = '/404', locale: Locale = getActiveLocale()): SeoMeta {
  const en = locale === 'en'
  return build(locale, basePath, {
    title: en ? 'Page not found | Tangram World' : '页面不存在 | 七巧世界',
    description: en
      ? "The page you are looking for doesn't exist or has moved. Head back to the Tangram World home page and keep playing."
      : '你访问的页面不存在或已经被移走。回到七巧世界首页，继续玩七巧板。',
    robots: NOINDEX,
    ogType: 'website',
    keywords: en ? 'Tangram World' : '七巧世界',
    jsonLd: [webPageNode(locale, basePath, en ? 'Page not found' : '页面不存在', en ? 'Page not found' : '页面不存在')],
  })
}

/** 按路径解析 SEO 元信息（不含查询串）；路径带 /en 前缀或显式传入 locale 时输出英文元信息 */
export function resolveSeo(rawPathname: string, localeArg?: Locale): SeoMeta {
  const pathHasLocale = /^\/en(?:\/|$)/.test(rawPathname || '')
  const locale: Locale = pathHasLocale ? localeFromPathname(rawPathname) : (localeArg ?? getActiveLocale())
  const stripped = stripLocalePrefix(rawPathname || '/')
  const pathname = `/${(stripped || '').replace(/^\/+|\/+$/g, '')}`.replace(/^\/$/, '/')

  if (pathname === '/') return homeSeo(locale)
  if (pathname === '/learn') return learnSeo(locale)
  if (pathname === '/play') return playSeo(locale)
  if (pathname === '/gallery') return gallerySeo(locale)
  if (pathname === '/explore') return exploreSeo(locale)
  if (pathname === '/create') return createSeo(locale)
  if (pathname === '/daily') return dailySeo(locale)
  if (pathname === '/profile') return profileSeo(locale)
  if (pathname === '/leaderboard') return leaderboardSeo(locale)
  if (pathname === '/login') return loginSeo(locale)
  if (pathname === '/challenge') return challengeSeo(locale)
  if (pathname === '/editor') return editorSeo(locale)
  if (pathname === '/privacy') return privacySeo(locale)
  if (pathname === '/terms') return termsSeo(locale)
  if (pathname === '/support') return supportSeo(locale)

  const playMatch = /^\/play\/([^/]+)$/.exec(pathname)
  if (playMatch) {
    const id = decodeURIComponent(playMatch[1])
    const chapter = getChapterById(id)
    if (chapter) return chapterSeo(chapter, locale)
    const level = getLevelById(id)
    if (level) return levelSeo(level, locale)
    return notFoundSeo(pathname, locale)
  }

  const galleryMatch = /^\/gallery\/([^/]+)$/.exec(pathname)
  if (galleryMatch) {
    const id = decodeURIComponent(galleryMatch[1])
    const work = OFFICIAL_WORKS.find((w) => w.id === id)
    if (work) return workSeo(work, locale)
    return notFoundSeo(pathname, locale)
  }

  return notFoundSeo(pathname, locale)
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

/** 生成插入到 <head> 的完整标签块（含 hreflang 互链与 og:locale） */
export function buildHeadTags(seo: SeoMeta): string {
  const url = absoluteUrl(seo.path)
  const image = absoluteUrl(SITE_OG_IMAGE_PATH)
  const locale = seo.locale
  const meta = LOCALE_META[locale]
  const s = siteText(locale)
  const title = escapeHtml(seo.title)
  const description = escapeAttr(seo.description)
  const alternateLinks = LOCALES.map(
    (loc) => `<link rel="alternate" hreflang="${LOCALE_META[loc].hreflang}" href="${escapeAttr(absoluteUrl(seo.alternates[loc]))}" />`,
  )
  alternateLinks.push(`<link rel="alternate" hreflang="x-default" href="${escapeAttr(absoluteUrl(seo.alternates.zh))}" />`)
  const ogLocaleAlternates = LOCALES.filter((loc) => loc !== locale).map(
    (loc) => `<meta property="og:locale:alternate" content="${LOCALE_META[loc].ogLocale}" />`,
  )
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta name="keywords" content="${escapeAttr(seo.keywords)}" />`,
    `<meta name="robots" content="${seo.robots}" />`,
    `<meta name="author" content="${s.fullName}" />`,
    `<link rel="canonical" href="${escapeAttr(url)}" />`,
    ...alternateLinks,
    `<meta property="og:site_name" content="${s.fullName}" />`,
    `<meta property="og:locale" content="${meta.ogLocale}" />`,
    ...ogLocaleAlternates,
    `<meta property="og:type" content="${seo.ogType}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${escapeAttr(url)}" />`,
    `<meta property="og:image" content="${escapeAttr(image)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${escapeAttr(`${s.fullName} · ${s.tagline}`)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${escapeAttr(image)}" />`,
    `<script type="application/ld+json" id="seo-jsonld">${serializeJsonLd(seo)}</script>`,
  ]
  return tags.join('\n    ')
}
