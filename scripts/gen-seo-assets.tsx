/**
 * 生成 GEO / 分享所需的静态图片资源：
 *  - public/icon-192.png、public/icon-512.png（站点图标）
 *  - public/og-cover.png（1200×630 社交分享封面）
 *
 * 用法：npm run seo:assets
 * 依赖本机 Chromium 渲染 OG 封面；找不到浏览器时只跳过封面并给出提示。
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { fitLayout, getPiecePolygon, pointsToSvg } from '../src/engine/geometry'
import { SQUARE_PLACEMENTS } from '../src/data/presets'
import { LEVELS } from '../src/data/levels.generated'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PUBLIC = path.join(ROOT, 'public')

/* ---------------------------- 图标 ---------------------------- */

const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="16" fill="#20242E"/>
  <g stroke="#FBFAF7" stroke-width="1.4" stroke-linejoin="round">
    <polygon points="16,44 16,20 32,32" fill="#5B8DEF"/>
    <polygon points="16,20 48,20 32,32" fill="#B18CE8"/>
    <polygon points="16,44 32,44 24,38" fill="#F4CF4B"/>
    <polygon points="32,44 32,36 40,40" fill="#EF8FB4"/>
    <polygon points="32,36 44,32 40,40" fill="#EF8A4E"/>
    <polygon points="44,32 48,20 32,32" fill="#5DBB80"/>
    <polygon points="32,32 48,20 44,32" fill="#7EA9F6"/>
  </g>
</svg>`

async function makeIcons() {
  for (const size of [180, 192, 512]) {
    const out = path.join(PUBLIC, size === 180 ? 'apple-touch-icon.png' : `icon-${size}.png`)
    await sharp(Buffer.from(iconSvg)).resize(size, size).png().toFile(out)
    console.log(`  icon → public/${path.basename(out)} (${size}×${size})`)
  }
}

/* ---------------------------- OG 封面 ---------------------------- */

function tangramSvg(): string {
  const fitted = fitLayout(SQUARE_PLACEMENTS, 60, 60, 104, 104)
  const polys = fitted
    .map(
      (p) =>
        `<polygon points="${pointsToSvg(getPiecePolygon(p))}" fill="${p.color}" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round" />`,
    )
    .join('\n        ')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="340" height="340">
        ${polys}
      </svg>`
}

function ogHtml(): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  body {
    background: #FBFAF7;
    color: #20242E;
    font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Hiragino Sans GB", sans-serif;
    position: relative;
  }
  .blob { position: absolute; border-radius: 999px; filter: blur(10px); }
  .b1 { width: 420px; height: 420px; right: -80px; top: -120px; background: rgba(91,141,239,0.10); }
  .b2 { width: 320px; height: 320px; left: -100px; bottom: -120px; background: rgba(244,207,75,0.16); }
  .grid {
    position: absolute; inset: 0;
    background-image: radial-gradient(rgba(32,36,46,0.10) 1.4px, transparent 1.4px);
    background-size: 26px 26px; opacity: .5;
  }
  .wrap { position: relative; display: flex; height: 100%; padding: 64px 72px; gap: 40px; align-items: center; }
  .left { flex: 1; min-width: 0; }
  .brand { display: flex; align-items: center; gap: 14px; font-size: 22px; font-weight: 800; letter-spacing: .02em; }
  .brand .logo { width: 44px; height: 44px; border-radius: 13px; overflow: hidden; }
  .eyebrow {
    display: inline-flex; align-items: center; gap: 10px; margin-top: 34px;
    padding: 9px 18px; border-radius: 999px; background: #fff; border: 1px solid #E7E3DA;
    font-size: 17px; font-weight: 700; color: #5C6270;
  }
  .eyebrow i { width: 9px; height: 9px; border-radius: 999px; background: #5DBB80; display: inline-block; }
  h1 { margin: 22px 0 0; font-size: 92px; line-height: 1.02; letter-spacing: -0.045em; font-weight: 900; }
  h1 span { color: #5B8DEF; }
  .en { margin-top: 10px; font-size: 34px; font-weight: 800; color: #6B7280; letter-spacing: .01em; }
  .slogan { margin-top: 22px; font-size: 28px; font-weight: 700; color: #3A3F4B; }
  .chips { display: flex; gap: 12px; margin-top: 30px; flex-wrap: wrap; }
  .chip { padding: 10px 18px; border-radius: 14px; background: #fff; border: 1px solid #E7E3DA; font-size: 19px; font-weight: 700; color: #3A3F4B; }
  .chip b { color: #20242E; font-weight: 900; }
  .right { width: 400px; flex: none; display: flex; align-items: center; justify-content: center; position: relative; }
  .card {
    width: 392px; height: 392px; border-radius: 52px; background: #fff;
    border: 1px solid #ECE8DF; box-shadow: 0 34px 60px rgba(32,36,46,0.14);
    display: flex; align-items: center; justify-content: center; transform: rotate(-4deg);
    position: relative;
  }
  .card::before {
    content: ""; position: absolute; inset: 18px; border-radius: 38px;
    background: #F4F7FE;
  }
  .card svg { position: relative; }
  .ring { position: absolute; right: -46px; top: -58px; width: 180px; height: 180px; border-radius: 999px; border: 22px solid #F4CF4B; opacity: .55; }
  .footer { position: absolute; left: 72px; bottom: 30px; font-size: 17px; font-weight: 600; color: #8A8F9C; }
</style>
</head>
<body>
  <div class="grid"></div>
  <div class="blob b1"></div>
  <div class="blob b2"></div>
  <div class="wrap">
    <div class="left">
      <div class="brand">
        <div class="logo">${iconSvg.replace('viewBox="0 0 64 64"', 'viewBox="0 0 64 64" width="44" height="44"')}</div>
        <span>七巧世界 · Tangram World</span>
      </div>
      <div class="eyebrow"><i></i>全年龄七巧板在线互动平台</div>
      <h1>七块板，<br/>拼出<span>无限可能</span>。</h1>
      <div class="en">Tangram World</div>
      <div class="chips">
        <div class="chip"><b>${LEVELS.length}</b> 道验证关卡</div>
        <div class="chip"><b>6</b> 大主题章节</div>
        <div class="chip">自由创作 · 七巧课堂</div>
        <div class="chip">无需注册 · 打开就能玩</div>
      </div>
    </div>
    <div class="right">
      <div class="ring"></div>
      <div class="card">${tangramSvg()}</div>
    </div>
  </div>
  <div class="footer">tangram-world.app · 玩七巧板 / 创作工坊 / 作品图鉴 / 七巧课堂</div>
</body>
</html>`
}

function findChrome(): string | null {
  const candidates = [
    process.env.CHROME_PATH,
    path.join(os.homedir(), 'AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe'),
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean) as string[]
  return candidates.find((p) => fs.existsSync(p)) ?? null
}

function makeOgCover() {
  const chrome = findChrome()
  if (!chrome) {
    console.warn('  [skip] 未找到 Chromium/Chrome，跳过 og-cover.png（可设置 CHROME_PATH 后重试）')
    return
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tangram-og-'))
  const htmlPath = path.join(tmpDir, 'og.html')
  fs.writeFileSync(htmlPath, ogHtml(), 'utf8')
  const out = path.join(PUBLIC, 'og-cover.png')
  const fileUrl = `file:///${htmlPath.replace(/\\/g, '/')}`
  try {
    execFileSync(
      chrome,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        '--window-size=1200,630',
        `--screenshot=${out}`,
        fileUrl,
      ],
      { stdio: 'pipe', timeout: 60000 },
    )
    console.log(`  og → public/og-cover.png (1200×630)`)
  } catch (error) {
    console.warn('  [skip] 生成 og-cover.png 失败：', error instanceof Error ? error.message.split('\n')[0] : String(error))
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

async function main() {
  await makeIcons()
  makeOgCover()
}

main()
