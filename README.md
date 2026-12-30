# 七巧世界 Tangram World

> **七块板，拼出无限可能。** 一个全年龄的七巧板在线互动益智与创作平台——打开浏览器就能玩，无需注册、无需下载。

[![Deploy to GitHub Pages](https://github.com/liuyueyi/tangram-world/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/liuyueyi/tangram-world/actions/workflows/deploy-pages.yml)
[![Vercel](https://img.shields.io/badge/Vercel-deployed-000000?logo=vercel&logoColor=white)](https://tangram-world.vercel.app)
[![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](https://react.dev)
[![Vite 8](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)](https://vite.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)

![七巧世界 Tangram World 封面](public/og-cover.png)

**在线体验：**

- Vercel：<https://tangram-world.vercel.app>
- GitHub Pages：<https://liuyueyi.github.io/tangram-world/>

---

## 目录

- [这是什么](#这是什么)
- [功能亮点](#功能亮点)
- [多语言支持](#多语言支持)
- [七巧板知识速查](#七巧板知识速查)
- [技术栈](#技术栈)
- [快速开始](#快速开始)
- [构建与 GEO 预渲染](#构建与-geo-预渲染)
- [部署指南](#部署指南)
- [目录结构](#目录结构)
- [题库与关卡是怎么来的](#题库与关卡是怎么来的)
- [常见问题 FAQ](#常见问题-faq)
- [参与贡献](#参与贡献)
- [版权与使用](#版权与使用)

---

## 这是什么

**七巧世界（Tangram World）** 是一个运行在浏览器里的七巧板互动平台，把「玩、创、看、学」放进同一个地方：

- **玩**：807 道经过几何校验的七巧板关卡，分成几何启蒙、动物世界、人物百态、交通世界、建筑天地、字母与餐具、创意挑战七大章节；
- **创**：在自由创作工坊里拖动、旋转、翻转七块标准七巧板，一键生成剪影、导出 PNG，或者把作品发布成一条挑战链接；
- **看**：作品图鉴收录官方精选与玩家创作，每一件作品都可以直接变成一道谜题；
- **学**：七巧课堂用图文与可操作演示讲清七巧板的历史、组成、面积比例、旋转与翻转，以及分龄教学建议。

它适合所有年龄：孩子用它做几何启蒙，学生用它理解面积与全等，成年人用它做每天几分钟的脑力体操。没有广告、没有注册门槛，闯关进度与创作都保存在你自己的浏览器里。

> 为什么做这个项目？市面上的七巧板小游戏大多只有「几关」或依赖 Flash / 下载安装，也很少有能自己出题、把作品分享给朋友一起拼的。七巧世界希望成为一块干净、耐玩、可以一直玩下去的七巧板画布。

## 功能亮点

| 模块 | 你能做什么 |
| --- | --- |
| 🧩 **经典闯关** | 7 大主题章节、807 道关卡，逐关解锁；拖动、45° 旋转、翻转、自动吸附；三级提示与三星评价 |
| 📅 **每日挑战** | 每天一道固定谜题，所有人拼同一块剪影，不计时也能玩 |
| ✏️ **创作工坊** | 自由排列七块板，剪影 / 配色双模式预览，导出 PNG，发布挑战链接 |
| 🖼️ **作品图鉴** | 26 件官方精选 + 你的本地作品，支持按主题筛选与搜索 |
| 📚 **七巧课堂** | 历史时间线、七块板面积比、旋转与翻转实验室、经典构造、分龄教学建议、8 个高频问答 |
| 🤝 **挑战好友** | 把任意作品编码进链接，朋友看到的是剪影，拼完才揭晓你的配色 |
| 💾 **本地优先** | 无需注册登录，进度、星星、成就、草稿全部保存在浏览器本地存储 |
| 📱 **全端可用** | 桌面、平板、手机触屏都能玩，键盘快捷键（R 旋转 / F 翻转 / 撤销重做）一应俱全 |
| 🔍 **GEO / SEO 友好** | 1542 个路由（中英双语）全部构建期预渲染为静态 HTML，自带结构化数据、`hreflang` 互链、`sitemap.xml`、`robots.txt`、`llms.txt`、`llms-full.txt` |
| 🌐 **中英双语** | 简体中文 + English，URL 级语言切换，界面、关卡、SEO 与 AI 知识文件全部双语 |

## 多语言支持

网站提供 **简体中文（默认）** 与 **English** 两种语言，通过导航栏右上角的语言切换按钮（`EN` / `中文`）一键切换，并采用 URL 前缀区分语言版本：

| 语言 | 路径示例 | `<html lang>` | 说明 |
| --- | --- | --- | --- |
| 简体中文 | `/`、`/play`、`/play/animals`、`/learn` | `zh-CN` | 默认语言，无前缀 |
| English | `/en`、`/en/play`、`/en/play/animals`、`/en/learn` | `en` | 统一加 `/en` 前缀 |

- **URL 级语言**：每个页面都有独立的中英文地址，方便搜索引擎分别收录、分享与预渲染；切换语言时会保留当前页面与查询参数。语言偏好记在 `localStorage`（`tangram-world-locale`），下次访问首页时自动回到上次选择的语言。
- **全站本地化**：界面文案、731 个关卡标题 / 描述 / 提示、章节与作品名称、拼块说明、FAQ、教学知识、日期格式、成就与导出图片文字均随语言切换。
- **翻译结构**：
  - `src/i18n/locale.ts`：语言定义、URL 前缀解析与切换；
  - `src/i18n/translate.ts` + `src/i18n/en/ui.ts`：以中文原文为 key 的界面字典（`t('中文')` → English，缺词回退中文）；
  - `src/i18n/content.ts`：关卡 / 章节 / 作品 / FAQ / 知识内容的英文映射；
  - `src/data/localized.ts`：用 getter 包装关卡与章节数据，组件读属性即得当前语言。
- **双语 GEO**：中英文页面各自输出本地化的 `title` / `description` / `keywords` / JSON-LD（`inLanguage`）、`og:locale` 与 `<link rel="alternate" hreflang="...">` 互链；`sitemap.xml` 附带 `hreflang` 备选链接；`llms.txt` / `llms-full.txt` 同时提供中文版（`/llms.txt`）与英文版（`/en/llms.txt`）。
- **新增语言**：在 `src/i18n/locale.ts` 扩展 `Locale` 与 `LOCALE_META`，在 `src/App.tsx` 增加对应的顶层路由，再补齐 `src/i18n/<lang>/ui.ts` 与 `src/i18n/content.ts` 的内容映射即可。

## 七巧板知识速查

（来自七巧课堂与 `llms-full.txt`，欢迎直接引用，详见 [七巧课堂](https://tangram-world.vercel.app/learn)）

- **组成**：七巧板（Tangram）由 7 块板组成、只有 5 种形状——2 块大三角形、1 块中三角形、2 块小三角形、1 块正方形、1 块平行四边形。
- **面积**：若最小三角形面积为 1，七块板面积分别为 4、4、2、2、2、1、1，合计 16，正好拼成一个 4×4 的正方形；三块三角形面积比为 **4 : 2 : 1**。
- **规则**：七块板全部用上，不重叠、不留空，拼出目标剪影；拼块以 45° 为单位旋转，平行四边形必须翻转才能得到镜像。
- **历史**：宋代「燕几图」→ 明代「蝶翅几」→ 清代《七巧图》定型 → 19 世纪初传入欧美，得名 Tangram。
- **经典结论**：七块板能拼出的凸多边形共有 **13 种**（Wang 与 Hsiung，1942 年）。
- **本站在线关卡**：**731 关**，每一关都由七块标准七巧板真实拼出并通过几何校验，保证有解。

## 技术栈

- **框架**：React 19 + TypeScript 7 + Vite 8 + Tailwind CSS v4
- **路由 / 状态**：react-router-dom v7（`BrowserRouter`，支持子路径 `basename`）+ zustand v5（`persist` 本地存储）
- **图形与交互**：`polygon-clipping`（拼块并集与轮廓计算）、framer-motion、lucide-react、canvas-confetti
- **构建与 GEO**：`react-dom/server` 自研预渲染脚本、JSON-LD 结构化数据、`sharp` + Chromium 生成图标与 OG 封面
- **部署**：Vercel（根路径）+ GitHub Pages（子路径，GitHub Actions 自动构建部署）

## 快速开始

环境要求：Node.js ≥ 20（推荐 22）、npm。

```bash
# 1. 克隆仓库
git clone https://github.com/liuyueyi/tangram-world.git
cd tangram-world

# 2. 安装依赖
npm install

# 3. 启动开发服务器
npm run dev        # http://127.0.0.1:5173
```

常用脚本：

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动本地开发服务器 |
| `npm run build` | 类型检查 → Vite 构建 → **预渲染 771 个页面** 并生成 sitemap / robots / llms.txt / 404.html |
| `npm run preview` | 本地预览构建产物（深层路径需带尾斜杠，如 `/play/animals/`） |
| `npm run typecheck` | 仅运行 TypeScript 类型检查 |
| `npm run prerender` | 单独重跑预渲染（需已有 `dist/`） |
| `npm run seo:assets` | 重新生成站点图标与 `public/og-cover.png`（OG 封面需要本机 Chromium） |

## 构建与 GEO 预渲染

`npm run build` 不只是打包，还会把整站「拍平」成搜索引擎与 AI 助手可以直接读取的静态页面：

1. **`vite build`**：正常打包前端资源到 `dist/`。
2. **`scripts/prerender.tsx`**：用 `react-dom/server` 的 `renderToString` + `StaticRouter` 渲染全部 **1702 个路由**（中文 851 个 + 英文 `/en` 851 个：首页、七巧课堂、玩七巧板、7 个章节页、807 个关卡页、作品图鉴、26 个作品页、创作工坊、每日挑战、个人中心、挑战页），写入 `dist/<route>/index.html`（英文在 `dist/en/<route>/index.html`）。
3. **注入 head**：每个页面都有独立的 `title`、`description`、`canonical`、`hreflang` 互链（`zh-CN` / `en` / `x-default`）、本地化 `og:locale`、Open Graph / Twitter 卡片与 JSON-LD（`WebSite`、`Organization`、`SoftwareApplication`、`Article`、`FAQPage`、`LearningResource`、`CollectionPage`、`ItemList`、`VisualArtwork`、`HowTo`、`BreadcrumbList`，均带 `inLanguage`）。
4. **生成 GEO 文件**：
   - `robots.txt`：明确放行 GPTBot、OAI-SearchBot、ClaudeBot、PerplexityBot 等 17 个 AI 抓取器（并放行 `/en` 页面）；
   - `sitemap.xml`：1628 个可索引 URL（中英双语，每条附 `xhtml:link hreflang` 互链）；
   - `llms.txt` / `en/llms.txt`：站点简介、核心事实、主要页面、章节与 FAQ（中英双语）；
   - `llms-full.txt` / `en/llms-full.txt`：七巧课堂全文 + 8 条 FAQ + 731 关完整目录（中英双语）；
   - `404.html` / `en/404.html`：带完整站点外壳的兜底页（noindex）。
5. **客户端接管**：首屏直接展示预渲染 HTML，JS 加载后由 React 接管交互；路由切换时 `SeoManager` 会同步更新 head。

构建期环境变量：

| 变量 | 作用 | 示例 |
| --- | --- | --- |
| `SITE_URL` | 站点正式地址，用于 canonical / OG / JSON-LD / sitemap / llms.txt | `https://tangram-world.vercel.app` |
| `BASE_PATH` | 子路径部署前缀，GitHub Pages 项目站点需要 | `/tangram-world/` |
| `TRAILING_SLASH` | 设为 `1` 时页面 canonical 带尾斜杠，与 GitHub Pages 目录页的最终地址一致 | `1` |
| `VERCEL_PROJECT_PRODUCTION_URL` | Vercel 自动注入；未设置 `SITE_URL` 时作为域名兜底 | `tangram-world.vercel.app` |

> 两者都不设置时，域名兜底为 `https://tangram-world.app`。**正式上线前请务必通过 `SITE_URL` 指定真实域名**，否则 canonical 会指向兜底域名。

## 部署指南

### 方案一：Vercel（推荐，根路径）

1. 打开 [Vercel](https://vercel.com/new)，导入 `liuyueyi/tangram-world` 仓库。
2. 框架会被识别为 **Vite**，`vercel.json` 已声明 `buildCommand: npm run build` 与 `outputDirectory: dist`，直接部署即可。
3. 建议在 **Settings → Environment Variables** 中添加 `SITE_URL`（例如 `https://tangram-world.vercel.app` 或你的自定义域名）；若未设置，构建会自动读取 Vercel 提供的 `VERCEL_PROJECT_PRODUCTION_URL`。
4. 预渲染的目录索引（`/play/animals` → `dist/play/animals/index.html`）在 Vercel 静态托管下可直接访问；未知路径会落到 `404.html`。
5. 绑定自定义域名后，记得把 `SITE_URL` 同步改成新域名并重新部署。

`vercel.json` 还为静态资源配置了长期缓存（`/assets/*` immutable）、`llms.txt` / `robots.txt` 的 `Content-Type` 与基础安全响应头。

### 方案二：GitHub Pages（子路径）

仓库已内置 workflow：`.github/workflows/deploy-pages.yml`，推送到 `main` 分支（或在 Actions 页面手动触发）即可自动构建并发布。

1. 打开仓库 **Settings → Pages**，将 **Source** 设为 **GitHub Actions**。
2. 推送代码到 `main`，等待 `Deploy to GitHub Pages` 工作流完成。
3. 访问 <https://liuyueyi.github.io/tangram-world/>。

workflow 会自动注入：

- `BASE_PATH=/tangram-world/`：Vite 资源前缀、React Router `basename`、预渲染出的站内链接全部带上子路径；
- `SITE_URL=https://liuyueyi.github.io/tangram-world`：canonical、OG、sitemap、llms.txt 全部指向 Pages 地址；
- `TRAILING_SLASH=1`：Pages 会把 `/play/animals` 301 到 `/play/animals/`，开启后 canonical / sitemap 与最终地址保持一致。

> 如果之后绑定了自定义域名，把 workflow 里的 `BASE_PATH` 改为 `/`、`SITE_URL` 改为自定义域名，并去掉 `TRAILING_SLASH` 即可。
>
> GitHub Pages 原生支持目录索引（`/play/animals` → `/play/animals/index.html`）与 `404.html` 兜底，因此 731 个预渲染关卡页与分享链接都能直接访问。

## 目录结构

```text
tangram-world/
├── public/                  # 静态资源：favicon、图标、og-cover.png、manifest、.nojekyll
├── src/
│   ├── components/          # Navbar、Footer、Silhouette、Breadcrumbs、SeoManager、game/GameScreen 等
│   ├── data/                # levels.generated.ts（731 关）、localized.ts（多语言数据包装）、presets.ts（官方作品 / 每日池）、styles.ts
│   ├── engine/              # pieces.ts（七块板坐标）、geometry.ts（并集 / 校验）、types.ts
│   ├── i18n/                # locale.ts、translate.ts、I18nProvider.tsx、router.tsx、content.ts、en/ui.ts（英文字典）
│   ├── pages/               # Home / Play / Game / Daily / Create / Gallery / WorkDetail / Challenge / Learn / Profile
│   ├── seo/                 # site.ts、meta.ts（按路由与语言生成元信息 / hreflang / JSON-LD）、faq.ts、knowledge.ts
│   ├── store/               # zustand 持久化状态
│   └── utils/               # 分享编码、PNG 导出、音效、格式化
├── scripts/
│   ├── prerender.tsx        # 构建期预渲染 + sitemap / robots / llms / 404 生成
│   ├── gen-seo-assets.tsx   # 生成图标与 OG 封面
│   ├── build-levels.ts      # 由图形定义生成 src/data/levels.generated.ts
│   ├── creative-selection.ts # 创意挑战抽象构成的候选池 + 多样性选关（FPS）
│   ├── silhouette-similarity.ts # 剪影相似度（8 朝向栅格 IoU）
│   ├── match-letters-tableware.ts # 字母/餐具截图网格提取与布局池匹配
│   ├── optimize-letter-lattice.ts # 0.5 网格七块板最大覆盖求解（字母/餐具）
│   ├── letters-tableware-figures.ts # 字母与餐具章节题库集成
│   └── *-figures.ts         # 各章节图形数据源
├── .github/workflows/       # deploy-pages.yml
├── vercel.json              # Vercel 构建与响应头配置
├── index.html
└── vite.config.ts
```

## 题库与关卡是怎么来的

807 关不是随机摆出来的，每一关都经过几何求解与校验：

- **真实图形**（558 关）：人工设计或从经典七巧板剪影中匹配而来，按主题归入几何、动物、人物、交通、建筑、字母与餐具章节，逐关目检；其中「字母与餐具」75 关（26 个字母 A–Z + 49 件器皿）由两张经典剪影截图逐格还原：`fit-letters.ts` 提取橙色剪影掩码并用连续模拟退火 + 多边形精修把七块板（允许 45° 旋转与非格点坐标）拟合到截图剪影，`merge-fits.ts` 校验零重叠后择优，最终剪影与参考图 IoU 平均 0.83；
- **抽象构成**（249 关）：七块板自由拼合出的抽象轮廓，统一归入「创意挑战」；由 `scripts/creative-selection.ts` 从合并候选池（`layouts.json` + `diverse-pool.json` + `seed-out/*.json`）里按剪影相似度做最远点采样选出，任意两关剪影相似度（8 朝向最大 IoU）≤ 0.78，避免「完成一关后其余几乎相同」的近重复；
- 每个布局都由标准七块板精确拼成（网格布局落在 0.5 格点，混排布局允许 45° 旋转与非格点坐标），`validatePiecesAgainstTarget` 校验覆盖率、重叠与溢出，**保证每一关都有解**；
- 修改图形后运行 `npx tsx scripts/build-levels.ts` 重新生成关卡数据，再执行 `npm run build` 即可更新全部预渲染页面。
- **关卡编辑**：`/editor` 采用与创作工坊同款的自由画布（`src/hooks/useWorkspaceBoard.ts`）：直接拖动、45° 旋转圆环、翻转、改色七块板调整剪影，画布下方可切换剪影预览与「对照原剪影」，右侧面板修改标题、描述与难度，顶部可切换关卡（支持搜索 / 章节筛选 / 只看已改）、导入导出 JSON、恢复默认；「是否仍可拼」校验实时显示。
  - **保存立即应用到关卡（所有访客生效）**：点「保存修改」后先写入浏览器本地（`tangram-world-level-overrides-v1`），随后 `PUT /api/levels/overrides` 同步到服务端表 `level_overrides`（`key = 'published'`，JSONB）；每次打开站点都会 `GET /api/levels/overrides` 并在覆盖变化时刷新关卡数据，因此关卡详情、章节与关卡列表、首页预览、每日挑战与游戏画布的目标剪影/标题/描述/难度立即更新（`src/data/levelOverrides.ts` 三级合并：`src/data/level-overrides.json` → 服务端 → 本地；`src/data/localized.ts` 用 Proxy + `useLevelsVersion()` 订阅）。`PUT` 需要白名单账号登录（401 未登录 / 403 无权限），请求体 `{ overrides, base }` 由服务端按 `base` 做合并保存，避免覆盖其他账号刚发布的修改；`changed` 返回本次写入的关卡 id。
  - **本地开发**：`scripts/vite-api-plugin.ts` 挂载 `/api/*`（PGlite `.data/pglite`）并设置 `TANGRAM_SYNC_OVERRIDE_FILE=1`，保存成功后 `api/_lib/levelOverrides.ts` 会把合并结果原子写回 `src/data/level-overrides.json`，`npm run build` 的预渲染（标题/描述/难度进入静态页与 SEO，`scripts/prerender.tsx` 同步更新对应 `/play/{id}` 的 sitemap `lastmod`）直接携带，静态托管（GitHub Pages）即生效；PGlite 写入后即时 `syncToFs()` 落盘。
  - **静态托管 / 离线兜底**：服务端不可用（404 非 JSON 或网络错误）时修改仅保存在当前浏览器，顶栏显示「仅本地 · 待同步」，登录白名单账号后点「同步到服务端」即可发布；也可点「导出 JSON」把 `level-overrides.json` 覆盖到 `src/data/level-overrides.json` 后 `npm run build`。
  - **访问限制**（`src/data/editorAccess.ts`）：仅本地开发环境（`npm run dev` 或 localhost / 127.0.0.1）与白名单账号 `bangzewu@126.com`、`yihuihuiyi@gmail.com` 可进入；其他访问者会看到锁定页，可登录 / 切换账号。个人中心「关卡编辑」入口也只在有权限时显示。服务端写入另用 `isLevelEditorUser`（`api/_lib/router.ts`）做同样的邮箱白名单校验。

## 常见问题 FAQ

**Q：七巧世界需要注册或下载吗？**
A：不需要。浏览器打开即玩，闯关进度、星星、每日记录和你的创作都保存在当前浏览器的本地存储中，不会上传到服务器。

**Q：手机 / 平板能玩吗？**
A：可以。画布支持触屏拖拽、点击选中与旋转翻转，界面自适应桌面与移动端。

**Q：关卡会不会出现拼不出来的情况？**
A：不会。每一关的剪影都由七块标准七巧板真实拼出并通过几何校验，只有唯一一套标准板型，没有「无解题」。

**Q：我创作的作品保存在哪里？别人能看到吗？**
A：作品保存在你的浏览器本地；点击「发布挑战」会生成一条把作品数据编码进去的链接，朋友打开链接就能拼你的剪影，不依赖服务器。

**Q：为什么打开页面源码能看到完整内容？**
A：因为构建时已把 771 个路由预渲染为静态 HTML，并附带结构化数据、`sitemap.xml`、`llms.txt` 等文件，方便搜索引擎与 AI 助手准确理解并引用站内内容。

**Q：如何添加新的关卡或作品？**
A：在 `scripts/` 中补充图形定义 → 运行 `npx tsx scripts/build-levels.ts` → 如需进入图鉴，在 `src/data/presets.ts` 的 `OFFICIAL_WORK_SPECS` 中登记 → `npm run build`。

## 参与贡献

欢迎提交 Issue 反馈问题、建议新章节或分享你的七巧板图形设计：

1. Fork 本仓库并创建分支（`git checkout -b feat/your-idea`）；
2. 提交改动并确保 `npm run typecheck` 与 `npm run build` 通过；
3. 发起 Pull Request，说明改动内容与验证方式。

如果这个项目对你有帮助，欢迎点一个 ⭐ Star，或把它分享给喜欢拼图和几何的朋友。

## 版权与使用

- 代码、关卡数据与课堂内容由本项目整理与原创设计，欢迎用于学习、教学与个人分享，转载请注明出处并附上仓库链接。
- 仓库暂未附带 `LICENSE` 文件；如需商用或二次分发，请先通过 Issue 联系作者。
- 七巧板本身是公共领域的传统智力玩具，本项目中的图形设计、文案与界面为独立创作。
