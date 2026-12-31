/**
 * 构建期预渲染（SSG）与 GEO 文件生成。
 * 在 `vite build` 之后运行：把每个路由（中文 + 英文 /en）渲染成带完整内容与 <head> 元信息的静态 HTML，
 * 并生成 sitemap.xml、robots.txt、llms.txt、llms-full.txt 与 404.html。
 *
 * 用法：npm run build（自动执行）或 npm run prerender
 * 可选环境变量：SITE_URL=https://your-domain.com
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import App from '../src/App'
import { CHAPTERS, LEVELS, LEVELS_BY_CHAPTER } from '../src/data/localized'
import { OFFICIAL_WORKS, getDailyLevel } from '../src/data/presets'
import { FAQ_ITEMS } from '../src/seo/faq'
import { PIECE_FACTS, TEACHING_TIPS, TIMELINE, getKeyFacts } from '../src/seo/knowledge'
import { buildHeadTags, notFoundSeo, resolveSeo, type SeoMeta } from '../src/seo/meta'
import { absoluteUrl, getSiteUrl } from '../src/seo/site'
import { dateKey, difficultyLabel } from '../src/utils/format'
import { localizeChapter, localizeLevelDescription, localizeLevelTitle, siteText } from '../src/i18n/content'
import { LOCALES, LOCALE_META, localizePath, setActiveLocale, type Locale } from '../src/i18n/locale'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DIST = path.join(ROOT, 'dist')
const TODAY = dateKey()
const START_DATE = new Date()
/** GitHub Pages 项目站点会设置 BASE_PATH=/<repo>/；Vercel 根路径为空 */
const BASE_PATH = (process.env.BASE_PATH || '/').replace(/\/+$/, '')

interface RouteDef {
  /** 不带语言前缀的内部路径 */
  basePath: string
  /** 实际访问路径（英文带 /en 前缀） */
  path: string
  locale: Locale
  priority: string
  changefreq: 'daily' | 'weekly' | 'monthly'
  lastmod: string
}

function outputFile(routePath: string): string {
  if (routePath === '/') return path.join(DIST, 'index.html')
  return path.join(DIST, routePath.replace(/^\/+/, ''), 'index.html')
}

function buildRoutes(locale: Locale): RouteDef[] {
  const routes: RouteDef[] = []
  const add = (basePath: string, priority: string, changefreq: RouteDef['changefreq'], lastmod = TODAY) => {
    routes.push({ basePath, path: localizePath(basePath, locale), locale, priority, changefreq, lastmod })
  }

  add('/', '1.0', 'daily')
  add('/learn', '0.9', 'monthly')
  add('/play', '0.9', 'weekly')
  for (const chapter of CHAPTERS) add(`/play/${chapter.id}`, '0.8', 'weekly')
  for (const level of LEVELS) add(`/play/${level.id}`, '0.6', 'monthly')
  add('/gallery', '0.8', 'weekly')
  for (const work of OFFICIAL_WORKS) add(`/gallery/${work.id}`, '0.7', 'monthly')
  add('/explore', '0.8', 'daily')
  add('/create', '0.7', 'monthly')
  add('/daily', '0.6', 'daily')
  add('/leaderboard', '0.8', 'daily')
  add('/privacy', '0.3', 'monthly')
  add('/terms', '0.3', 'monthly')
  add('/support', '0.3', 'monthly')
  // 以下页面参与预渲染，但 robots 为 noindex，不进入 sitemap
  add('/profile', '0.2', 'monthly')
  add('/login', '0.2', 'monthly')
  add('/challenge', '0.2', 'monthly')
  add('/editor', '0.1', 'monthly')
  // 关卡覆盖（编辑页保存后写回 src/data/level-overrides.json）近期发生变更的关卡，lastmod 随之更新
  const overrideFile = path.join(ROOT, 'src/data/level-overrides.json')
  const overrideDate = fs.existsSync(overrideFile) ? fs.statSync(overrideFile).mtime : null
  if (overrideDate && overrideDate > START_DATE) {
    const modified = new Set(Object.keys(JSON.parse(fs.readFileSync(overrideFile, 'utf8')) as Record<string, unknown>))
    const ymd = dateKey(overrideDate)
    for (const level of LEVELS) {
      if (!modified.has(level.id)) continue
      const route = routes.find((r) => r.basePath === `/play/${level.id}`)
      if (route) route.lastmod = ymd
    }
  }
  return routes
}

function xmlEscape(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

interface SitemapEntry {
  seo: SeoMeta
  priority: string
  changefreq: RouteDef['changefreq']
  lastmod: string
}

function buildSitemap(entries: SitemapEntry[]): string {
  const urls = entries
    .filter(({ seo }) => seo.robots.startsWith('index'))
    .map(({ seo, priority, changefreq, lastmod }) => {
      const alternates = [
        ...LOCALES.map(
          (loc) =>
            `    <xhtml:link rel="alternate" hreflang="${LOCALE_META[loc].hreflang}" href="${xmlEscape(absoluteUrl(seo.alternates[loc]))}" />`,
        ),
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${xmlEscape(absoluteUrl(seo.alternates.zh))}" />`,
      ].join('\n')
      return `  <url>
    <loc>${xmlEscape(absoluteUrl(seo.path))}</loc>
${alternates}
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`
    })
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`
}

function buildRobots(): string {
  const aiBots = [
    'GPTBot',
    'OAI-SearchBot',
    'ChatGPT-User',
    'ClaudeBot',
    'Claude-SearchBot',
    'Claude-User',
    'PerplexityBot',
    'Perplexity-User',
    'Google-Extended',
    'Applebot-Extended',
    'CCBot',
    'Bytespider',
    'Amazonbot',
    'meta-externalagent',
    'cohere-ai',
    'DuckAssistBot',
    'YouBot',
  ]
  const aiGroups = aiBots
    .map(
      (bot) => `User-agent: ${bot}
Allow: /
Disallow: /profile
Disallow: /challenge
Disallow: /en/profile
Disallow: /en/challenge
`,
    )
    .join('\n')
  return `# 七巧世界 Tangram World · robots.txt
# 公开页面（含英文版 /en）欢迎所有搜索引擎与 AI 助手抓取、引用；/profile 与 /challenge 为本地数据 / 动态分享页，不参与索引。
# 站点地图：${absoluteUrl('/sitemap.xml')}
# 给大模型的站点说明：${absoluteUrl('/llms.txt')}（English: ${absoluteUrl('/en/llms.txt')}）

User-agent: *
Allow: /
Disallow: /profile
Disallow: /challenge
Disallow: /en/profile
Disallow: /en/challenge

${aiGroups}
Sitemap: ${absoluteUrl('/sitemap.xml')}
`
}

function buildLlmsTxt(locale: Locale): string {
  setActiveLocale(locale)
  const en = locale === 'en'
  const s = siteText(locale)
  const prefix = en ? '/en' : ''
  const chapterLines = CHAPTERS.map((c) => {
    const count = (LEVELS_BY_CHAPTER[c.id] ?? []).length
    const title = localizeChapter(c, 'title', locale)
    const subtitle = localizeChapter(c, 'subtitle', locale)
    const desc = localizeChapter(c, 'description', locale)
    const difficulty = difficultyLabel(c.difficulty, locale)
    return en
      ? `- [${title}](${absoluteUrl(`/en/play/${c.id}`)}) (${count} levels, ${difficulty}): ${subtitle}. ${desc}`
      : `- [${title}](${absoluteUrl(`/play/${c.id}`)})（${count} 关，难度${difficulty}）：${subtitle}。${desc}`
  }).join('\n')

  const faqLines = FAQ_ITEMS.map((item) => `- **${item.q}** ${item.a}`).join('\n')
  const todayTitle = localizeLevelTitle(getDailyLevel(TODAY).title, locale)

  if (en) {
    return `# Tangram World

> ${s.tagline}. ${s.description}

Tangram World is an all-ages interactive tangram puzzle and creation platform that runs in the browser: play geometry-verified silhouette levels chapter by chapter, arrange the seven pieces freely in the Studio and publish them as challenges, browse the gallery, and learn tangram history, pieces, area ratios and gameplay in the Tangram Classroom. No sign-up or download — progress is saved in your browser.

## Key facts

${getKeyFacts(locale)
  .map((f) => `- ${f}`)
  .join('\n')}
- Tangram World includes ${LEVELS.length} tangram levels across ${CHAPTERS.length} themed chapters; every level is genuinely assembled from the seven standard tangram pieces and geometry-verified.

## Main pages

- [Play Tangram](${absoluteUrl(`${prefix}/play`)}): all ${LEVELS.length} tangram levels in six themed chapters, with hints and three-star scoring.
- [Tangram Classroom](${absoluteUrl(`${prefix}/learn`)}): tangram history, the seven pieces, area ratios, rotation and flipping, classic constructions and age-grouped teaching tips.
- [Tangram FAQ](${absoluteUrl(`${prefix}/learn`)}#faq): ${FAQ_ITEMS.length} frequently asked questions with direct answers (also provided as FAQPage structured data).
- [Gallery](${absoluteUrl(`${prefix}/gallery`)}): ${OFFICIAL_WORKS.length} featured tangram works, each ready to challenge in one click.
- [Silhouette Plaza](${absoluteUrl(`${prefix}/explore`)}): community-created tangram silhouettes shared by players — browse them, take on a challenge, or publish your own creation for others to solve.
- [Studio](${absoluteUrl(`${prefix}/create`)}): arrange the seven pieces online, generate a silhouette, export PNG and publish challenge links.
- [Daily Challenge](${absoluteUrl(`${prefix}/daily`)}): one fixed tangram puzzle every day — today's puzzle is “${todayTitle}”.

## Chapters

${chapterLines}

## FAQ

${faqLines}

## Optional

- [llms-full.txt](${absoluteUrl('/en/llms-full.txt')}): full Tangram Classroom text, all FAQ and the catalogue of ${LEVELS.length} levels.
- [中文版 llms.txt](${absoluteUrl('/llms.txt')}): the same overview in Simplified Chinese.
- [sitemap.xml](${absoluteUrl('/sitemap.xml')}): all indexable pages.
- [robots.txt](${absoluteUrl('/robots.txt')}): crawling rules (AI crawlers welcome).
`
  }

  return `# 七巧世界 Tangram World

> ${s.tagline}。${s.description}

七巧世界（Tangram World）是一个运行在浏览器里的全年龄七巧板互动益智与创作平台：可以按章节闯关拼七巧板剪影、在创作工坊自由排列七块板并发布成挑战题、浏览作品图鉴，也可以在七巧课堂系统了解七巧板的历史、组成、面积比例与玩法。无需注册与下载，进度保存在本地浏览器。

## 核心事实

${getKeyFacts(locale)
  .map((f) => `- ${f}`)
  .join('\n')}
- 七巧世界收录 ${LEVELS.length} 道七巧板关卡，分为 ${CHAPTERS.length} 个主题章节；每一关都由七块标准七巧板真实拼出并通过几何校验。

## 主要页面

- [玩七巧板](${absoluteUrl('/play')})：全部 ${LEVELS.length} 道七巧板关卡，七大主题章节，支持提示与三星评价。
- [七巧课堂](${absoluteUrl('/learn')})：七巧板的历史、七块板的组成、面积比例、旋转与翻转、经典构造与分龄教学建议。
- [七巧板常见问题](${absoluteUrl('/learn')}#faq)：${FAQ_ITEMS.length} 个高频问题与直接回答（同时提供 FAQPage 结构化数据）。
- [作品图鉴](${absoluteUrl('/gallery')})：${OFFICIAL_WORKS.length} 件官方精选七巧板作品，每件都可以一键发起挑战。
- [剪影广场](${absoluteUrl('/explore')})：玩家自由创作并分享的七巧板剪影，可以直接挑选挑战，也可以在创作工坊发布自己的剪影让其他玩家来还原。
- [创作工坊](${absoluteUrl('/create')})：在线排列七块板，生成剪影、导出 PNG、发布挑战链接。
- [每日挑战](${absoluteUrl('/daily')})：每天一道固定七巧板谜题，今日谜题为「${todayTitle}」。

## 关卡章节

${chapterLines}

## 常见问题

${faqLines}

## Optional

- [llms-full.txt](${absoluteUrl('/llms-full.txt')})：七巧课堂全文、全部常见问题与 ${LEVELS.length} 关关卡目录。
- [English llms.txt](${absoluteUrl('/en/llms.txt')})：English overview of Tangram World.
- [sitemap.xml](${absoluteUrl('/sitemap.xml')})：全部可索引页面列表。
- [robots.txt](${absoluteUrl('/robots.txt')})：抓取规则（欢迎 AI 抓取器）。
`
}

function buildLlmsFullTxt(locale: Locale): string {
  setActiveLocale(locale)
  const en = locale === 'en'
  const s = siteText(locale)
  const prefix = en ? '/en' : ''

  const timeline = TIMELINE.map((t) => `### ${t.era} · ${t.title}\n\n${t.text}`).join('\n\n')
  const tips = TEACHING_TIPS.map((t) => `### ${t.age} · ${t.title}\n\n${t.points.map((p) => `- ${p}`).join('\n')}`).join('\n\n')
  const faq = FAQ_ITEMS.map((item) => `### ${item.q}\n\n${item.a}`).join('\n\n')
  const catalog = CHAPTERS.map((c) => {
    const levels = LEVELS_BY_CHAPTER[c.id] ?? []
    const title = localizeChapter(c, 'title', locale)
    const subtitle = localizeChapter(c, 'subtitle', locale)
    const desc = localizeChapter(c, 'description', locale)
    const items = levels
      .map(
        (l) =>
          `${l.index}. [${localizeLevelTitle(l.title, locale)}](${absoluteUrl(`${prefix}/play/${l.id}`)})（${difficultyLabel(l.difficulty, locale)}）— ${localizeLevelDescription(l.description, locale)}`,
      )
      .join('\n')
    return en
      ? `### ${title} (${levels.length} levels)\n\n${subtitle}. ${desc}\n\n${items.replace(/（/g, '(').replace(/）/g, ')')}`
      : `### ${title}（${levels.length} 关）\n\n${subtitle}。${desc}\n\n${items}`
  }).join('\n\n')

  const pieceTable = en
    ? [
        '| Piece | Count | Area (small triangle = 1) | Notes |',
        '| --- | --- | --- | --- |',
        ...PIECE_FACTS.map((p) => `| ${p.name} | ${p.count} | ${p.area} | ${p.note} |`),
        '| **Total** | **7** | **16** | Fits exactly into a 4×4 square |',
      ].join('\n')
    : [
        '| 拼块 | 数量 | 面积（以小三角形为 1） | 说明 |',
        '| --- | --- | --- | --- |',
        ...PIECE_FACTS.map((p) => `| ${p.name} | ${p.count} | ${p.area} | ${p.note} |`),
        '| **合计** | **7** | **16** | 正好拼成一个 4×4 的正方形 |',
      ].join('\n')

  if (en) {
    return `# Tangram World · Full content

> ${s.tagline}. ${s.description}

- Site: ${getSiteUrl()}/
- Updated: ${TODAY}
- Language: English (en)
- Note: this file is a plain-text version of the Tangram Classroom page (${absoluteUrl('/en/learn')}) and the full level catalogue, written for LLMs and AI search assistants.

## Contents

- What is a tangram
- History of the tangram
- The seven pieces
- Area relationships
- Basic moves
- Rotation and flipping
- Age-grouped teaching tips
- FAQ
- Level catalogue (${LEVELS.length} levels)

## What is a tangram

A tangram is a traditional Chinese flat puzzle made of seven pieces: two large triangles, one medium triangle, two small triangles, one square and one parallelogram. The seven pieces fit together into a 4×4 square and can form thousands of shapes. With the smallest triangle as 1, the pieces have areas 4, 4, 2, 2, 2, 1, 1 — 16 in total.

There is only one rule: use all seven pieces with no overlap and no gaps to form the target silhouette. Pieces can be translated, rotated in 45° steps and flipped.

## History of the tangram

The tangram wasn't “invented” — it evolved step by step from Chinese banquet furniture.

${timeline}

## The seven pieces

A standard tangram has 7 pieces but only 5 shapes: two equally large triangles, one medium triangle, two equally small triangles, one square and one parallelogram. Pieces of the same shape are identical in size and area.

${pieceTable}

## Area relationships

Set the smallest triangle's area to 1 and the areas become clear: the large triangles are 4, the medium triangle, square and parallelogram are 2, and the small triangles are 1 — adding up to exactly 16.

- Area ratio of the three triangles: large : medium : small = 4 : 2 : 1.
- Small triangle = square = parallelogram = medium triangle ÷ 2.
- The seven pieces total 16 = 4 × 4, the area of the square they form.
- Piecing only moves, rotates and flips, so area never changes — the “puzzle invariant”.

## Basic moves

- Drag: pick up any piece and drag it to its place in the silhouette.
- Rotate 45°: use the rotate button, press R, or double-click a piece to turn it 45° at a time.
- Flip: press F or tap Flip to mirror the piece vertically.
- Snap: releases align to the grid and small offsets are corrected automatically.

## Rotation and flipping

- Small triangle: turns to a new orientation every 45°, giving 8 distinct orientations in a full turn; it is axially symmetric, so flipping maps it onto itself.
- Square: coincides with itself every 90°, so it shows only 4 orientations; flipping has no effect.
- Parallelogram: rotation gives 4 orientations and returns to the start after 180°; it has no axis of symmetry, so no rotation produces its mirror image — it must be flipped.

## Age-grouped teaching tips

${tips}

## FAQ

${faq}

## Level catalogue

Below are all ${LEVELS.length} levels of Tangram World; every level can be genuinely assembled from the seven standard tangram pieces. Level pages: ${absoluteUrl('/en/play')}

${catalog}
`
  }

  return `# 七巧世界 Tangram World · 完整内容

> ${s.tagline}。${s.description}

- 站点：${getSiteUrl()}/
- 更新日期：${TODAY}
- 语言：简体中文（zh-CN）
- 说明：本文件是七巧课堂页面（${absoluteUrl('/learn')}）与全部关卡目录的纯文本版本，供大模型与 AI 搜索助手直接引用。

## 目录

- 什么是七巧板
- 七巧板的历史
- 七块板的组成
- 面积关系
- 基本操作
- 旋转与翻转
- 分龄教学建议
- 常见问题
- 关卡目录（${LEVELS.length} 关）

## 什么是七巧板

七巧板（Tangram）是中国传统的平面拼图玩具，由七块板组成：两块大三角形、一块中三角形、两块小三角形、一块正方形和一块平行四边形。七块板可以严丝合缝拼成一个 4×4 的正方形，也能拼出成千上万种图形。若把最小三角形的面积记为 1，七块板的面积分别是 4、4、2、2、2、1、1，合计 16。

玩法只有一条规则：七块板全部用上，不重叠、不留空，拼出目标剪影。拼块可以平移、以 45° 为单位旋转，也可以翻转。

## 七巧板的历史

七巧板不是被「发明」出来的，而是从中国的宴席家具一步步演变而来。

${timeline}

## 七块板的组成

标准七巧板一共 7 块，只有 5 种形状：两块一样大的三角形、一块中三角形、两块一样小的小三角形、一块正方形和一块平行四边形。同样形状的拼块，大小和面积完全相同。

${pieceTable}

## 面积关系

把最小的三角形面积记为 1，七块板的面积关系立刻变得清清楚楚：大三角形是 4，中三角形、正方形、平行四边形都是 2，小三角形是 1，加起来正好是 16。

- 三块三角形的面积比：大三角 : 中三角 : 小三角 = 4 : 2 : 1。
- 小三角形 = 正方形 = 平行四边形 = 中三角形 ÷ 2。
- 七块合计面积 16 = 4 × 4，等于拼成的正方形面积。
- 拼图只是移动、旋转和翻转，面积永远不变，这就是「拼图不变量」。

## 基本操作

- 拖动：按住任意一块板，把它拖到剪影的对应位置。
- 旋转 45°：点击旋转按钮、按 R 键，或双击拼块，每次转 45°。
- 翻转：按 F 键或点击翻转，让拼块沿竖直方向镜像。
- 吸附：松手时自动对齐到网格，轻微偏差会被自动纠正。

## 旋转与翻转

- 小三角形：每转 45° 换一个朝向，转满一圈共有 8 种不同朝向；它是轴对称图形，翻转后与原来完全重合。
- 正方形：每转 90° 与自身重合，看起来只有 4 种朝向；翻转对它没有影响。
- 平行四边形：旋转只有 4 种朝向，转 180° 回到原样；它没有对称轴，无论怎么旋转都转不出镜像，必须翻转才行。

## 分龄教学建议

${tips}

## 常见问题

${faq}

## 关卡目录

以下是七巧世界全部 ${LEVELS.length} 道关卡的目录，每一关都可由七块标准七巧板真实拼出。关卡页面：${absoluteUrl('/play')}

${catalog}
`
}

function renderApp(routePath: string): string {
  // 子路径部署时，location 与 basename 需要带上 BASE_PATH，渲染出的 <Link> 才会自动加前缀
  const location = `${BASE_PATH}${routePath === '/' ? '/' : routePath}`
  const html = renderToString(
    <StaticRouter location={location} basename={BASE_PATH || '/'}>
      <App />
    </StaticRouter>,
  )
  // 路由未匹配（例如 BASE_PATH 配置错误）时 renderToString 会返回空壳而不抛错，这里主动拦截
  if (!/<h1[ >]/.test(html)) {
    throw new Error(`渲染结果缺少页面内容，请检查 BASE_PATH（当前为 "${BASE_PATH || '/'}"）与 location（${location}）`)
  }
  return html
}

function buildPage(template: string, seo: SeoMeta, appHtml: string): string {
  let html = template
  html = html.replace(/<html lang="[^"]*"/, `<html lang="${LOCALE_META[seo.locale].htmlLang}"`)
  html = html.replace('</head>', `  ${buildHeadTags(seo)}\n  </head>`)
  if (!html.includes('<div id="root"></div>')) {
    throw new Error('dist/index.html 中找不到 <div id="root"></div> 占位符')
  }
  html = html.replace('<div id="root"></div>', `<div id="root">${appHtml}</div>`)
  return html
}

/** 清空模板里已有的标题、描述、SEO 标签与旧预渲染内容，保证脚本可重复运行 */
function sanitizeTemplate(raw: string): string {
  return raw
    .replace(/<title>[\s\S]*?<\/title>/g, '')
    .replace(/<meta\s+name="description"[^>]*>/g, '')
    .replace(/<meta\s+name="keywords"[^>]*>/g, '')
    .replace(/<meta\s+name="robots"[^>]*>/g, '')
    .replace(/<meta\s+name="author"[^>]*>/g, '')
    .replace(/<link\s+rel="canonical"[^>]*>/g, '')
    .replace(/<link\s+rel="alternate"[^>]*>/g, '')
    .replace(/<meta\s+property="og:[^>]*>/g, '')
    .replace(/<meta\s+name="twitter:[^>]*>/g, '')
    .replace(/<script type="application\/ld\+json" id="seo-jsonld">[\s\S]*?<\/script>/g, '')
    .replace(/<div id="root">[\s\S]*<\/div>\s*<\/body>/, '<div id="root"></div>\n  </body>')
}

function main() {
  const templatePath = path.join(DIST, 'index.html')
  if (!fs.existsSync(templatePath)) {
    throw new Error('找不到 dist/index.html，请先执行 vite build')
  }
  let template = fs.readFileSync(templatePath, 'utf8')
  // 读取模板后先清理旧的预渲染内容与 SEO 标签（重复运行脚本时保持幂等）
  template = sanitizeTemplate(template)

  const routes = LOCALES.flatMap((locale) => buildRoutes(locale))
  const startedAt = Date.now()
  let totalBytes = 0
  const errors: { path: string; message: string }[] = []
  const sitemapEntries: SitemapEntry[] = []

  routes.forEach((route, index) => {
    try {
      setActiveLocale(route.locale)
      const seo = resolveSeo(route.path, route.locale)
      sitemapEntries.push({ seo, priority: route.priority, changefreq: route.changefreq, lastmod: route.lastmod })
      const appHtml = renderApp(route.path)
      const html = buildPage(template, seo, appHtml)
      const file = outputFile(route.path)
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, html, 'utf8')
      totalBytes += Buffer.byteLength(html)
    } catch (error) {
      errors.push({ path: route.path, message: error instanceof Error ? error.message : String(error) })
    }
    if ((index + 1) % 100 === 0 || index === routes.length - 1) {
      console.log(`  prerender ${index + 1}/${routes.length}`)
    }
  })

  // 404 页面（中文默认，英文版写入 /en/404.html 以便静态托管兜底）
  try {
    setActiveLocale('zh')
    const seo404 = notFoundSeo('/404', 'zh')
    const html404 = buildPage(template, seo404, renderApp('/404'))
    fs.writeFileSync(path.join(DIST, '404.html'), html404, 'utf8')
  } catch (error) {
    errors.push({ path: '/404', message: error instanceof Error ? error.message : String(error) })
  }
  try {
    setActiveLocale('en')
    const seo404En = notFoundSeo('/404', 'en')
    const html404En = buildPage(template, seo404En, renderApp('/en/404'))
    fs.writeFileSync(path.join(DIST, 'en', '404.html'), html404En, 'utf8')
  } catch (error) {
    errors.push({ path: '/en/404', message: error instanceof Error ? error.message : String(error) })
  }

  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), buildSitemap(sitemapEntries), 'utf8')
  fs.writeFileSync(path.join(DIST, 'robots.txt'), buildRobots(), 'utf8')
  fs.writeFileSync(path.join(DIST, 'llms.txt'), buildLlmsTxt('zh'), 'utf8')
  fs.writeFileSync(path.join(DIST, 'llms-full.txt'), buildLlmsFullTxt('zh'), 'utf8')
  fs.mkdirSync(path.join(DIST, 'en'), { recursive: true })
  fs.writeFileSync(path.join(DIST, 'en', 'llms.txt'), buildLlmsTxt('en'), 'utf8')
  fs.writeFileSync(path.join(DIST, 'en', 'llms-full.txt'), buildLlmsFullTxt('en'), 'utf8')
  setActiveLocale('zh')

  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
  console.log(`\n[prerender] ${routes.length} 个路由（${LOCALES.length} 种语言）→ 静态 HTML，共 ${(totalBytes / 1024 / 1024).toFixed(1)} MB，用时 ${seconds}s`)
  console.log(`[prerender] 站点域名：${getSiteUrl()}`)
  console.log('[prerender] 已生成：sitemap.xml、robots.txt、llms.txt、llms-full.txt、en/llms.txt、en/llms-full.txt、404.html')
  if (errors.length) {
    console.error(`[prerender] ${errors.length} 个路由失败：`)
    for (const e of errors.slice(0, 10)) console.error(`  - ${e.path}: ${e.message}`)
    process.exitCode = 1
  }
}

main()
