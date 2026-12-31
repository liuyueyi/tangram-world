/**
 * 生成 Google Play 上架素材：
 *   android/play-store/icon-512.png              512×512 应用图标（与自适应图标同一套七块板）
 *   android/play-store/feature-graphic.png       1024×500 功能图
 *   android/play-store/screenshots/{en-US,zh-CN}/*.png   1080×2280（9:19，符合 Play 比例要求）
 * 运行：node scripts/gen-android-play-assets.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const ROOT = path.resolve(import.meta.dirname, '..')
const OUT = path.join(ROOT, 'android/play-store')
const SHOTS = path.join(ROOT, 'android/screenshots')

const COLORS = {
  paper: '#FBFAF7',
  ink: '#1E2433',
  muted: '#7B8190',
  blue: '#5B8DEF',
  green: '#5DBB80',
  orange: '#EF8A4E',
  yellow: '#F4CF4B',
  purple: '#B18CE8',
  pink: '#EF8FB4',
  lightBlue: '#7EA9F6',
}

// 与 android/app/src/main/res/drawable/ic_launcher_foreground.xml 完全一致的七块板路径
const TANGRAM_PATHS = [
  ['#5B8DEF', 'M26,26 L82,26 L54,54 Z'],
  ['#B18CE8', 'M26,82 L26,26 L54,54 Z'],
  ['#7EA9F6', 'M68,68 L40,68 L26,82 L54,82 Z'],
  ['#F4CF4B', 'M68,68 L40,68 L54,54 Z'],
  ['#5DBB80', 'M82,82 L82,54 L54,82 Z'],
  ['#EF8FB4', 'M82,26 L82,54 L68,40 Z'],
  ['#EF8A4E', 'M68,40 L82,54 L68,68 L54,54 Z'],
]

const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 108 108">
  <rect width="108" height="108" fill="${COLORS.paper}" />
  <g stroke="${COLORS.paper}" stroke-width="1.6" stroke-linejoin="round">
    ${TANGRAM_PATHS.map(([fill, d]) => `<path fill="${fill}" d="${d}" />`).join('\n    ')}
  </g>
</svg>`

const featureSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500" viewBox="0 0 1024 500">
  <defs>
    <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.2" fill="#E2DFD6" />
    </pattern>
    <linearGradient id="card" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#EEF3FF" />
      <stop offset="100%" stop-color="#F6EEFF" />
    </linearGradient>
  </defs>
  <rect width="1024" height="500" fill="${COLORS.paper}" />
  <rect width="1024" height="500" fill="url(#dots)" opacity="0.55" />
  <circle cx="930" cy="60" r="220" fill="url(#card)" opacity="0.9" />

  <g font-family="Microsoft YaHei, PingFang SC, Noto Sans CJK SC, Segoe UI, sans-serif">
    <text x="72" y="122" font-size="18" font-weight="700" letter-spacing="4" fill="${COLORS.blue}">TANGRAM WORLD</text>
    <text x="70" y="216" font-size="66" font-weight="900" fill="${COLORS.ink}">七巧世界</text>
    <text x="72" y="268" font-size="28" font-weight="700" fill="#4A5265">七块板，拼出无限可能</text>
    <text x="72" y="306" font-size="19" font-weight="500" fill="${COLORS.muted}">Seven pieces. Endless shapes.</text>
    <rect x="72" y="352" width="404" height="48" rx="24" fill="#FFFFFF" stroke="#E6E3DA" stroke-width="1.5" />
    <text x="96" y="382" font-size="17" font-weight="700" fill="${COLORS.ink}">807 关离线畅玩  ·  自由创作  ·  无广告</text>
  </g>

  <g transform="translate(620 62) rotate(-7 170 170) scale(3.15)">
    <rect x="-6" y="-6" width="120" height="120" rx="14" fill="#FFFFFF" opacity="0.85" />
    <g stroke="${COLORS.paper}" stroke-width="1.6" stroke-linejoin="round">
      ${TANGRAM_PATHS.map(([fill, d]) => `<path fill="${fill}" d="${d}" />`).join('\n      ')}
    </g>
  </g>
</svg>`

const SHOT_SETS = {
  'en-US': [
    ['01-home.png', '70-en-home.png'],
    ['02-game.png', '71-en-game.png'],
    ['03-complete.png', '72-en-complete.png'],
    ['04-create.png', '73-en-create.png'],
    ['05-my-silhouettes.png', '74-en-works.png'],
    ['06-challenge.png', '75-en-challenge.png'],
  ],
  'zh-CN': [
    ['01-home.png', '80-zh-home.png'],
    ['02-game.png', '81-zh-game.png'],
    ['03-complete.png', '82-zh-complete.png'],
    ['04-create.png', '83-zh-create.png'],
    ['05-my-silhouettes.png', '84-zh-works.png'],
    ['06-challenge.png', '85-zh-challenge.png'],
  ],
}

async function main() {
  fs.mkdirSync(path.join(OUT, 'screenshots/en-US'), { recursive: true })
  fs.mkdirSync(path.join(OUT, 'screenshots/zh-CN'), { recursive: true })

  await sharp(Buffer.from(iconSvg)).png().toFile(path.join(OUT, 'icon-512.png'))
  await sharp(Buffer.from(featureSvg)).png().toFile(path.join(OUT, 'feature-graphic.png'))

  for (const [locale, files] of Object.entries(SHOT_SETS)) {
    for (const [target, source] of files) {
      const input = path.join(SHOTS, source)
      if (!fs.existsSync(input)) throw new Error(`Missing screenshot: ${input}`)
      // 原图 1080×2400（9:20）超出 Play 允许的 9:19.5；裁掉底部 120px 手势条 → 1080×2280（9:19），
      // 顶部状态栏保留（飞行模式图标正好呼应「无需联网」）
      await sharp(input)
        .extract({ left: 0, top: 0, width: 1080, height: 2280 })
        .png({ compressionLevel: 9 })
        .toFile(path.join(OUT, 'screenshots', locale, target))
    }
  }
  console.log('Generated Play Store assets under', OUT)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
