/**
 * 构建期预渲染（SSG）与 GEO 文件生成。
 * 在 `vite build` 之后运行：把每个路由渲染成带完整内容与 <head> 元信息的静态 HTML，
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
import { CHAPTERS, LEVELS, LEVELS_BY_CHAPTER } from '../src/data/levels.generated'
import { OFFICIAL_WORKS, getDailyLevel } from '../src/data/presets'
import { FAQ_ITEMS } from '../src/seo/faq'
import { KEY_FACTS, PIECE_FACTS, TEACHING_TIPS, TIMELINE } from '../src/seo/knowledge'
import { buildHeadTags, notFoundSeo, resolveSeo, type SeoMeta } from '../src/seo/meta'
import { SITE_DESCRIPTION, SITE_FULL_NAME, SITE_TAGLINE, absoluteUrl, getSiteUrl } from '../src/seo/site'
import { dateKey, difficultyLabel } from '../src/utils/format'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DIST = path.join(ROOT, 'dist')
const TODAY = dateKey()
/** GitHub Pages 项目站点会设置 BASE_PATH=/<repo>/；Vercel 根路径为空 */
const BASE_PATH = (process.env.BASE_PATH || '/').replace(/\/+$/, '')

interface RouteDef {
  path: string
  priority: string
  changefreq: 'daily' | 'weekly' | 'monthly'
  lastmod: string
}

function outputFile(routePath: string): string {
  if (routePath === '/') return path.join(DIST, 'index.html')
  return path.join(DIST, routePath.replace(/^\/+/, ''), 'index.html')
}

function buildRoutes(): RouteDef[] {
  const routes: RouteDef[] = []
  const add = (p: string, priority: string, changefreq: RouteDef['changefreq'], lastmod = TODAY) => {
    routes.push({ path: p, priority, changefreq, lastmod })
  }

  add('/', '1.0', 'daily')
  add('/learn', '0.9', 'monthly')
  add('/play', '0.9', 'weekly')
  for (const chapter of CHAPTERS) add(`/play/${chapter.id}`, '0.8', 'weekly')
  for (const level of LEVELS) add(`/play/${level.id}`, '0.6', 'monthly')
  add('/gallery', '0.8', 'weekly')
  for (const work of OFFICIAL_WORKS) add(`/gallery/${work.id}`, '0.7', 'monthly')
  add('/create', '0.7', 'monthly')
  add('/daily', '0.6', 'daily')
  // 以下页面参与预渲染，但 robots 为 noindex，不进入 sitemap
  add('/profile', '0.2', 'monthly')
  add('/challenge', '0.2', 'monthly')
  return routes
}

function xmlEscape(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function buildSitemap(routes: RouteDef[]): string {
  const urls = routes
    .filter((r) => resolveSeo(r.path).robots.startsWith('index'))
    .map(
      (r) => `  <url>
    <loc>${xmlEscape(absoluteUrl(r.path))}</loc>
    <lastmod>${r.lastmod}</lastmod>
    <changefreq>${r.changefreq}</changefreq>
    <priority>${r.priority}</priority>
  </url>`,
    )
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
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
`,
    )
    .join('\n')
  return `# 七巧世界 Tangram World · robots.txt
# 公开页面欢迎所有搜索引擎与 AI 助手抓取、引用；/profile 与 /challenge 为本地数据 / 动态分享页，不参与索引。
# 站点地图：${absoluteUrl('/sitemap.xml')}
# 给大模型的站点说明：${absoluteUrl('/llms.txt')}

User-agent: *
Allow: /
Disallow: /profile
Disallow: /challenge

${aiGroups}
Sitemap: ${absoluteUrl('/sitemap.xml')}
`
}

function buildLlmsTxt(): string {
  const chapterLines = CHAPTERS.map((c) => {
    const count = (LEVELS_BY_CHAPTER[c.id] ?? []).length
    return `- [${c.title}](${absoluteUrl(`/play/${c.id}`)})（${count} 关，难度${difficultyLabel(c.difficulty)}）：${c.subtitle}。${c.description}`
  }).join('\n')

  const faqLines = FAQ_ITEMS.map((item) => `- **${item.q}** ${item.a}`).join('\n')

  return `# 七巧世界 Tangram World

> ${SITE_TAGLINE}。${SITE_DESCRIPTION}

七巧世界（Tangram World）是一个运行在浏览器里的全年龄七巧板互动益智与创作平台：可以按章节闯关拼七巧板剪影、在创作工坊自由排列七块板并发布成挑战题、浏览作品图鉴，也可以在七巧课堂系统了解七巧板的历史、组成、面积比例与玩法。无需注册与下载，进度保存在本地浏览器。

## 核心事实

${KEY_FACTS.map((f) => `- ${f}`).join('\n')}
- 七巧世界收录 ${LEVELS.length} 道七巧板关卡，分为 ${CHAPTERS.length} 个主题章节；每一关都由七块标准七巧板真实拼出并通过几何校验。

## 主要页面

- [玩七巧板](${absoluteUrl('/play')})：全部 ${LEVELS.length} 道七巧板关卡，六大主题章节，支持提示与三星评价。
- [七巧课堂](${absoluteUrl('/learn')})：七巧板的历史、七块板的组成、面积比例、旋转与翻转、经典构造与分龄教学建议。
- [七巧板常见问题](${absoluteUrl('/learn')}#faq)：${FAQ_ITEMS.length} 个高频问题与直接回答（同时提供 FAQPage 结构化数据）。
- [作品图鉴](${absoluteUrl('/gallery')})：${OFFICIAL_WORKS.length} 件官方精选七巧板作品，每件都可以一键发起挑战。
- [创作工坊](${absoluteUrl('/create')})：在线排列七块板，生成剪影、导出 PNG、发布挑战链接。
- [每日挑战](${absoluteUrl('/daily')})：每天一道固定七巧板谜题，今日谜题为「${getDailyLevel(TODAY).title}」。

## 关卡章节

${chapterLines}

## 常见问题

${faqLines}

## Optional

- [llms-full.txt](${absoluteUrl('/llms-full.txt')})：七巧课堂全文、全部常见问题与 ${LEVELS.length} 关关卡目录。
- [sitemap.xml](${absoluteUrl('/sitemap.xml')})：全部可索引页面列表。
- [robots.txt](${absoluteUrl('/robots.txt')})：抓取规则（欢迎 AI 抓取器）。
`
}

function buildLlmsFullTxt(): string {
  const timeline = TIMELINE.map((t) => `### ${t.era} · ${t.title}\n\n${t.text}`).join('\n\n')

  const pieceTable = [
    '| 拼块 | 数量 | 面积（以小三角形为 1） | 说明 |',
    '| --- | --- | --- | --- |',
    ...PIECE_FACTS.map((p) => `| ${p.name} | ${p.count} | ${p.area} | ${p.note} |`),
    '| **合计** | **7** | **16** | 正好拼成一个 4×4 的正方形 |',
  ].join('\n')

  const tips = TEACHING_TIPS.map((t) => `### ${t.age} · ${t.title}\n\n${t.points.map((p) => `- ${p}`).join('\n')}`).join('\n\n')

  const faq = FAQ_ITEMS.map((item) => `### ${item.q}\n\n${item.a}`).join('\n\n')

  const catalog = CHAPTERS.map((c) => {
    const levels = LEVELS_BY_CHAPTER[c.id] ?? []
    const items = levels
      .map((l) => `${l.index}. [${l.title}](${absoluteUrl(`/play/${l.id}`)})（${difficultyLabel(l.difficulty)}）— ${l.description}`)
      .join('\n')
    return `### ${c.title}（${levels.length} 关）\n\n${c.subtitle}。${c.description}\n\n${items}`
  }).join('\n\n')

  return `# 七巧世界 Tangram World · 完整内容

> ${SITE_TAGLINE}。${SITE_DESCRIPTION}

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

  const routes = buildRoutes()
  const startedAt = Date.now()
  let totalBytes = 0
  const errors: { path: string; message: string }[] = []

  routes.forEach((route, index) => {
    try {
      const seo = resolveSeo(route.path)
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

  // 404 页面
  try {
    const seo404 = notFoundSeo('/404')
    const html404 = buildPage(template, seo404, renderApp('/404'))
    fs.writeFileSync(path.join(DIST, '404.html'), html404, 'utf8')
  } catch (error) {
    errors.push({ path: '/404', message: error instanceof Error ? error.message : String(error) })
  }

  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), buildSitemap(routes), 'utf8')
  fs.writeFileSync(path.join(DIST, 'robots.txt'), buildRobots(), 'utf8')
  fs.writeFileSync(path.join(DIST, 'llms.txt'), buildLlmsTxt(), 'utf8')
  fs.writeFileSync(path.join(DIST, 'llms-full.txt'), buildLlmsFullTxt(), 'utf8')

  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
  console.log(`\n[prerender] ${routes.length} 个路由 → 静态 HTML，共 ${(totalBytes / 1024 / 1024).toFixed(1)} MB，用时 ${seconds}s`)
  console.log(`[prerender] 站点域名：${getSiteUrl()}`)
  console.log('[prerender] 已生成：sitemap.xml、robots.txt、llms.txt、llms-full.txt、404.html')
  if (errors.length) {
    console.error(`[prerender] ${errors.length} 个路由失败：`)
    for (const e of errors.slice(0, 10)) console.error(`  - ${e.path}: ${e.message}`)
    process.exitCode = 1
  }
}

main()
