import QRCode from 'qrcode'
import { fitLayout, getPiecePolygon, multiPolygonToPath, pointsToSvg, unionPieces } from '../engine/geometry'
import type { PiecePlacement } from '../engine/types'
import { categoryStyle } from '../data/styles'
import { CHAPTERS, LEVELS } from '../data/levels.generated'
import { SQUARE_PLACEMENTS } from '../data/presets'
import { authorLabel, categoryLabel, localizeLevelDescription, localizeLevelTitle } from '../i18n/content'
import { tx, type Locale } from '../i18n'
import { formatTime } from './format'

export type PosterStyle = 'paper' | 'ink' | 'candy' | 'split'
export type PosterRatio = 'poster' | 'square' | 'wide'

export const POSTER_STYLES: { id: PosterStyle; label: string }[] = [
  { id: 'paper', label: '纸感留白' },
  { id: 'ink', label: '午夜墨色' },
  { id: 'candy', label: '六色糖果' },
  { id: 'split', label: '撞色分栏' },
]

export const POSTER_RATIOS: { id: PosterRatio; label: string; size: string }[] = [
  { id: 'poster', label: '竖版海报', size: '3 : 4' },
  { id: 'square', label: '方形分享', size: '1 : 1' },
  { id: 'wide', label: '横版封面', size: '16 : 9' },
]

/** 闯关成绩：闯关成功后分享时附带，用于和朋友对比耗时与步数 */
export interface PosterScore {
  elapsed: number
  moves: number
  stars: 1 | 2 | 3
}

export interface PosterWork {
  title: string
  author: string
  category: string
  description?: string
  difficulty?: 1 | 2 | 3 | 4 | 5
  pieces: PiecePlacement[]
  /** 可选：闯关成绩，仅在完成后分享时展示 */
  score?: PosterScore
}

export interface PosterInput {
  work: PosterWork
  url: string
  style: PosterStyle
  ratio: PosterRatio
  locale?: Locale
}

export interface PosterResult {
  svg: string
  width: number
  height: number
}

const FONT = "'PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans SC','Source Han Sans SC',sans-serif"
const RING_COLORS = ['#5B8DEF', '#5DBB80', '#EF8A4E', '#F4CF4B', '#B18CE8', '#EF8FB4']

interface Tokens {
  ink: string
  sub: string
  muted: string
  silhouette: string
  inviteBg: string
  inviteText: string
  promoBg: string
  promoBorder: string
  promoText: string
  qrBg: string
  qrInk: string
  qrBorder: string
  dotOff: string
  divider: string
  artBg: string
  ringOpacity: number
  dots: string
  dotsOpacity: number
}

const TOKENS: Record<Exclude<PosterStyle, 'split'>, Tokens> = {
  paper: {
    ink: '#20242E',
    sub: '#5E6472',
    muted: '#9AA0AD',
    silhouette: '#20242E',
    inviteBg: '#20242E',
    inviteText: '#FFFFFF',
    promoBg: '#FFFFFF',
    promoBorder: '#ECE8DD',
    promoText: '#3A3F4B',
    qrBg: '#FFFFFF',
    qrInk: '#20242E',
    qrBorder: '#E7E2D6',
    dotOff: 'rgba(32,36,46,0.14)',
    divider: '#E9E5DA',
    artBg: '#F3F1EA',
    ringOpacity: 0.95,
    dots: '#20242E',
    dotsOpacity: 0.1,
  },
  ink: {
    ink: '#FFFFFF',
    sub: 'rgba(255,255,255,0.72)',
    muted: 'rgba(255,255,255,0.45)',
    silhouette: '#FFFFFF',
    inviteBg: 'rgba(255,255,255,0.14)',
    inviteText: '#FFFFFF',
    promoBg: 'rgba(255,255,255,0.08)',
    promoBorder: 'rgba(255,255,255,0.14)',
    promoText: 'rgba(255,255,255,0.88)',
    qrBg: '#FFFFFF',
    qrInk: '#14161D',
    qrBorder: 'rgba(255,255,255,0.24)',
    dotOff: 'rgba(255,255,255,0.24)',
    divider: 'rgba(255,255,255,0.14)',
    artBg: 'rgba(255,255,255,0.05)',
    ringOpacity: 0.95,
    dots: '#FFFFFF',
    dotsOpacity: 0.14,
  },
  candy: {
    ink: '#20242E',
    sub: '#4B5160',
    muted: '#7B8190',
    silhouette: '#20242E',
    inviteBg: 'rgba(255,255,255,0.86)',
    inviteText: '#20242E',
    promoBg: 'rgba(255,255,255,0.82)',
    promoBorder: 'rgba(255,255,255,0.95)',
    promoText: '#20242E',
    qrBg: '#FFFFFF',
    qrInk: '#20242E',
    qrBorder: 'rgba(32,36,46,0.1)',
    dotOff: 'rgba(32,36,46,0.16)',
    divider: 'rgba(32,36,46,0.12)',
    artBg: '#FFFFFF',
    ringOpacity: 0.9,
    dots: '#20242E',
    dotsOpacity: 0.08,
  },
}

/** 撞色分栏风格：上半部分在主题色块上用白色文字 */
const SPLIT_TOP: Tokens = {
  ink: '#FFFFFF',
  sub: 'rgba(255,255,255,0.86)',
  muted: 'rgba(255,255,255,0.62)',
  silhouette: '#FFFFFF',
  inviteBg: 'rgba(255,255,255,0.2)',
  inviteText: '#FFFFFF',
  promoBg: 'rgba(255,255,255,0.16)',
  promoBorder: 'rgba(255,255,255,0.24)',
  promoText: '#FFFFFF',
  qrBg: '#FFFFFF',
  qrInk: '#20242E',
  qrBorder: 'rgba(255,255,255,0.3)',
  dotOff: 'rgba(255,255,255,0.28)',
  divider: 'rgba(255,255,255,0.22)',
  artBg: 'rgba(255,255,255,0.1)',
  ringOpacity: 0.34,
  dots: '#FFFFFF',
  dotsOpacity: 0.18,
}

/* -------------------------------------------------------------------------- */
/* 基础绘制工具                                                                */
/* -------------------------------------------------------------------------- */

function esc(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

function n(value: number): number {
  return Math.round(value * 100) / 100
}

function measure(text: string, size: number, tracking = 0): number {
  let width = 0
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0
    if (code > 0x2e80) width += size
    else if (ch === ' ') width += size * 0.32
    else if (ch === '·' || ch === '•') width += size * 0.5
    else if (ch >= 'A' && ch <= 'Z') width += size * 0.68
    else if (ch >= '0' && ch <= '9') width += size * 0.6
    else if (ch >= 'a' && ch <= 'z') width += size * 0.56
    else width += size * 0.42
  }
  return width + Math.max(0, [...text].length - 1) * tracking
}

function tokenize(text: string): string[] {
  const tokens: string[] = []
  let buffer = ''
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0
    if (code > 0x2e80) {
      if (buffer) {
        tokens.push(buffer)
        buffer = ''
      }
      tokens.push(ch)
    } else if (ch === ' ') {
      buffer += ch
      tokens.push(buffer)
      buffer = ''
    } else {
      buffer += ch
    }
  }
  if (buffer) tokens.push(buffer)
  return tokens
}

function ellipsize(text: string, maxWidth: number, size: number, tracking = 0): string {
  if (measure(text, size, tracking) <= maxWidth) return text
  let out = ''
  for (const ch of text) {
    if (measure(out + ch + '…', size, tracking) > maxWidth) break
    out += ch
  }
  return `${out}…`
}

function wrapText(text: string, maxWidth: number, size: number, maxLines: number, tracking = 0): string[] {
  const tokens = tokenize(text)
  const lines: string[] = []
  let current = ''
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    const candidate = current + token
    if (current && measure(candidate.trimEnd(), size, tracking) > maxWidth) {
      if (lines.length === maxLines - 1) {
        let rest = candidate
        for (let j = i + 1; j < tokens.length; j++) rest += tokens[j]
        lines.push(ellipsize(rest.trimEnd(), maxWidth, size, tracking))
        return lines
      }
      lines.push(current.trimEnd())
      current = token.trimStart()
    } else {
      current = candidate
    }
  }
  if (current.trim()) lines.push(current.trimEnd())
  return lines.length ? lines : ['']
}

function fitBlock(text: string, maxWidth: number, maxSize: number, minSize: number, maxLines: number, tracking = 0): { size: number; lines: string[] } {
  for (let size = maxSize; size >= minSize; size -= 2) {
    const lines = wrapText(text, maxWidth, size, 99, tracking)
    if (lines.length <= maxLines) return { size, lines }
  }
  return { size: minSize, lines: wrapText(text, maxWidth, minSize, maxLines, tracking) }
}

interface TextOptions {
  size: number
  fill: string
  weight?: number
  anchor?: 'start' | 'middle' | 'end'
  tracking?: number
  opacity?: number
}

function textEl(x: number, y: number, content: string, opts: TextOptions): string {
  const { size, fill, weight = 700, anchor = 'start', tracking = 0, opacity } = opts
  const attrs = [
    `x="${n(x)}"`,
    `y="${n(y)}"`,
    `font-family="${FONT}"`,
    `font-size="${n(size)}"`,
    `font-weight="${weight}"`,
    `fill="${fill}"`,
    anchor !== 'start' ? `text-anchor="${anchor}"` : '',
    tracking ? `letter-spacing="${n(tracking)}"` : '',
    opacity !== undefined ? `opacity="${n(opacity)}"` : '',
  ]
    .filter(Boolean)
    .join(' ')
  return `<text ${attrs}>${esc(content)}</text>`
}

function circleEl(cx: number, cy: number, r: number, fill: string, opacity?: number): string {
  return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${fill}"${opacity !== undefined ? ` opacity="${n(opacity)}"` : ''}/>`
}

function rectEl(x: number, y: number, w: number, h: number, r: number, fill: string, extra = ''): string {
  return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(r)}" fill="${fill}"${extra ? ` ${extra}` : ''}/>`
}

function ringMotif(cx: number, cy: number, radius: number, thickness: number, opacity: number, colors = RING_COLORS): string {
  const gapDeg = 6
  let out = `<g fill="none" stroke-linecap="round" stroke-width="${n(thickness)}" opacity="${n(opacity)}">`
  for (let i = 0; i < 6; i++) {
    const a0 = ((i * 60 + gapDeg / 2 - 90) * Math.PI) / 180
    const a1 = (((i + 1) * 60 - gapDeg / 2 - 90) * Math.PI) / 180
    const x0 = cx + radius * Math.cos(a0)
    const y0 = cy + radius * Math.sin(a0)
    const x1 = cx + radius * Math.cos(a1)
    const y1 = cy + radius * Math.sin(a1)
    out += `<path d="M${n(x0)} ${n(y0)} A${n(radius)} ${n(radius)} 0 0 1 ${n(x1)} ${n(y1)}" stroke="${colors[i]}"/>`
  }
  return `${out}</g>`
}

function dotGrid(x: number, y: number, cols: number, rows: number, gap: number, r: number, fill: string, opacity: number): string {
  let out = `<g fill="${fill}" opacity="${n(opacity)}">`
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      out += `<circle cx="${n(x + col * gap)}" cy="${n(y + row * gap)}" r="${n(r)}"/>`
    }
  }
  return `${out}</g>`
}

function logoMark(x: number, y: number, size: number): string {
  const scale = size / 40
  const polygons = SQUARE_PLACEMENTS.map(
    (p) => `<polygon points="${pointsToSvg(getPiecePolygon(p))}" fill="${p.color}" stroke="#20242E" stroke-width="0.16" stroke-linejoin="round"/>`,
  ).join('')
  return `<g transform="translate(${n(x)} ${n(y)}) scale(${n(scale)})"><rect width="40" height="40" rx="12" fill="#20242E"/><g transform="translate(8 8) scale(6)">${polygons}</g></g>`
}

function silhouettePath(pieces: PiecePlacement[], cx: number, cy: number, maxW: number, maxH: number): string {
  const fitted = fitLayout(pieces, cx, cy, maxW, maxH)
  return multiPolygonToPath(unionPieces(fitted))
}

/* -------------------------------------------------------------------------- */
/* 二维码                                                                      */
/* -------------------------------------------------------------------------- */

interface QrMatrix {
  size: number
  data: Uint8Array
}

interface QrGeometry {
  matrix: QrMatrix
  moduleSize: number
  qrSize: number
  quiet: number
  captionH: number
  cardW: number
  cardH: number
}

function buildQrGeometry(url: string, maxQrSize: number): QrGeometry {
  const qr = QRCode.create(url, { errorCorrectionLevel: 'M' })
  const size = qr.modules.size
  const data = qr.modules.data as unknown as Uint8Array
  const moduleSize = Math.max(2, Math.floor(maxQrSize / size))
  const qrSize = moduleSize * size
  const quiet = Math.max(12, moduleSize * 4)
  const captionH = 30
  const cardW = qrSize + quiet * 2
  const cardH = qrSize + quiet * 2 + captionH
  return { matrix: { size, data }, moduleSize, qrSize, quiet, captionH, cardW, cardH }
}

function qrPath(matrix: QrMatrix, x: number, y: number, moduleSize: number): string {
  let d = ''
  for (let row = 0; row < matrix.size; row++) {
    let col = 0
    while (col < matrix.size) {
      if (matrix.data[row * matrix.size + col]) {
        let run = 1
        while (col + run < matrix.size && matrix.data[row * matrix.size + col + run]) run++
        const rx = x + col * moduleSize
        const ry = y + row * moduleSize
        const rw = run * moduleSize
        d += `M${rx} ${ry}h${rw}v${moduleSize}h-${rw}z`
        col += run
      } else {
        col++
      }
    }
  }
  return d
}

function drawQrCard(geometry: QrGeometry, x: number, y: number, tokens: Tokens, caption: string): string {
  const { cardW, cardH, qrSize, quiet, matrix, moduleSize } = geometry
  let out = rectEl(x, y, cardW, cardH, 24, tokens.qrBg, `stroke="${tokens.qrBorder}" stroke-width="2"`)
  out += `<path d="${qrPath(matrix, Math.round(x + quiet), Math.round(y + quiet), moduleSize)}" fill="${tokens.qrInk}"/>`
  out += textEl(x + cardW / 2, y + quiet + qrSize + 22, caption, {
    size: 15,
    weight: 800,
    fill: '#20242E',
    anchor: 'middle',
  })
  return out
}

/* -------------------------------------------------------------------------- */
/* 背景与装饰                                                                  */
/* -------------------------------------------------------------------------- */

function renderBackground(style: PosterStyle, w: number, h: number, accent: string, tint: string, splitEnd = 0): string {
  if (style === 'paper') {
    return (
      `<rect width="${w}" height="${h}" fill="#FBFAF7"/>` +
      circleEl(w * 0.94, h * 0.04, w * 0.2, '#F3F1EA', 0.9) +
      circleEl(w * 0.02, h * 0.98, w * 0.16, tint, 0.55)
    )
  }
  if (style === 'ink') {
    return (
      `<defs><linearGradient id="posterInk" x1="0" y1="0" x2="1" y2="1">` +
      `<stop offset="0" stop-color="#14161D"/><stop offset="0.55" stop-color="#1E222D"/><stop offset="1" stop-color="#2A3042"/>` +
      `</linearGradient></defs>` +
      `<rect width="${w}" height="${h}" fill="url(#posterInk)"/>` +
      circleEl(w * 0.9, h * 0.05, w * 0.22, accent, 0.16) +
      circleEl(w * 0.04, h * 0.96, w * 0.2, '#5B8DEF', 0.1)
    )
  }
  if (style === 'candy') {
    return (
      `<defs><linearGradient id="posterCandy" x1="0" y1="0" x2="1" y2="1">` +
      `<stop offset="0" stop-color="#EAF0FD"/><stop offset="0.2" stop-color="#E8F5EC"/><stop offset="0.4" stop-color="#FDF0E8"/>` +
      `<stop offset="0.6" stop-color="#FCF6DF"/><stop offset="0.8" stop-color="#F2ECFC"/><stop offset="1" stop-color="#FDEDF3"/>` +
      `</linearGradient></defs>` +
      `<rect width="${w}" height="${h}" fill="url(#posterCandy)"/>` +
      circleEl(w * 0.92, h * 0.07, w * 0.18, '#FFFFFF', 0.55) +
      circleEl(w * 0.06, h * 0.93, w * 0.15, '#FFFFFF', 0.45)
    )
  }
  // split：浅色底 + 顶部主题色块（底部圆角）
  const radius = 56
  const block =
    `<path d="M0 0 H${w} V${splitEnd - radius} Q${w} ${splitEnd} ${w - radius} ${splitEnd} H${radius} Q0 ${splitEnd} 0 ${splitEnd - radius} Z" fill="${accent}"/>` +
    circleEl(w * 0.88, 80, 150, '#FFFFFF', 0.1) +
    circleEl(w * 0.06, splitEnd - 60, 110, '#FFFFFF', 0.08)
  return `<rect width="${w}" height="${h}" fill="#FBFAF7"/>${block}`
}

function renderArt(style: PosterStyle, tokens: Tokens, cx: number, cy: number, maxW: number, maxH: number, pieces: PiecePlacement[], accent: string): string {
  let out = ''
  const radius = Math.min(maxH * 0.52, 310)
  // 装饰环与点阵放在剪影包围盒之外，避免挡住主体轮廓
  const ringR = Math.max(26, Math.min(44, maxH * 0.085))
  const ringX = cx - maxW / 2 - ringR - 14
  const ringY = cy - maxH / 2 + ringR + 6
  const dotsX = cx + maxW / 2 - 16
  const dotsY = cy - maxH / 2 + 6
  if (style === 'candy') {
    // 白色卡片 + 柔和投影
    out += rectEl(cx - maxW / 2 - 24, cy - maxH / 2 - 20, maxW + 48, maxH + 40, 48, '#20242E', 'opacity="0.07"')
    out += rectEl(cx - maxW / 2 - 24, cy - maxH / 2 - 30, maxW + 48, maxH + 40, 48, '#FFFFFF')
    out += ringMotif(ringX, ringY, ringR, Math.max(9, ringR * 0.26), 0.95)
    out += dotGrid(dotsX, dotsY, 4, 3, 20, 2.4, '#20242E', 0.1)
  } else if (style === 'split') {
    out += circleEl(cx, cy, radius, '#FFFFFF', 0.12)
    out += ringMotif(ringX, ringY, ringR, Math.max(9, ringR * 0.26), 0.4, ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF'])
    out += dotGrid(dotsX, dotsY, 4, 3, 20, 2.6, '#FFFFFF', 0.22)
  } else {
    out += circleEl(cx, cy, radius, tokens.artBg, style === 'ink' ? 0.6 : 1)
    if (style === 'ink') {
      out += circleEl(cx, cy, radius * 0.72, accent, 0.22)
      out += circleEl(cx, cy, radius * 0.45, accent, 0.16)
    }
    out += ringMotif(ringX, ringY, ringR, Math.max(9, ringR * 0.26), tokens.ringOpacity)
    out += dotGrid(dotsX, dotsY, 4, 3, 20, 2.6, tokens.dots, tokens.dotsOpacity)
  }
  out += `<path d="${silhouettePath(pieces, cx, cy, maxW, maxH)}" fill="${tokens.silhouette}" fill-rule="evenodd"/>`
  return out
}

/* -------------------------------------------------------------------------- */
/* 文案                                                                        */
/* -------------------------------------------------------------------------- */

interface PosterStrings {
  headline: string
  subline: string
  invite: string
  scanTitle: string
  scanCta: string
  creator: string
  piecesLabel: string
  promo: string[]
  promoStacked: string[]
  slogan: string
  myResult: string
  timeLabel: string
  movesLabel: string
}

function getStrings(locale: Locale): PosterStrings {
  return {
    headline: tx(locale, '你能拼出这个剪影吗？'),
    subline: tx(locale, '七块标准板，还原这个剪影；拼对之后，才看得到作者藏起来的配色。'),
    invite: tx(locale, '挑战邀请'),
    scanTitle: tx(locale, '扫码直达挑战'),
    scanCta: tx(locale, '扫码来挑战 · 无需下载与注册'),
    creator: tx(locale, '创作者'),
    piecesLabel: tx(locale, '7 块标准板 · 面积 16'),
    promo: [tx(locale, '{p0} 道关卡', { p0: LEVELS.length }), tx(locale, '{p0} 大主题', { p0: CHAPTERS.length }), tx(locale, '全年龄'), tx(locale, '无需登录')],
    promoStacked: [tx(locale, '{p0} 道关卡 · {p1} 大主题', { p0: LEVELS.length, p1: CHAPTERS.length }), tx(locale, '7 块标准板 · 无需登录')],
    slogan: tx(locale, '七块板，拼出无限可能'),
    myResult: tx(locale, '我的成绩'),
    timeLabel: tx(locale, '耗时'),
    movesLabel: tx(locale, '步数'),
  }
}

/* -------------------------------------------------------------------------- */
/* 通用版式组件                                                                */
/* -------------------------------------------------------------------------- */

function drawHeader(x: number, y: number, logoSize: number, brand: string, brandEn: string, tokens: Tokens, invite: string, inviteRightX: number): string {
  let out = logoMark(x, y, logoSize)
  const textX = x + logoSize + 16
  out += textEl(textX, y + logoSize * 0.46, brand, { size: logoSize * 0.52, weight: 900, fill: tokens.ink })
  out += textEl(textX + 1, y + logoSize * 0.82, brandEn, { size: logoSize * 0.22, weight: 700, fill: tokens.muted, tracking: logoSize * 0.08 })
  // 右上角邀请胶囊
  const size = Math.max(13, logoSize * 0.28)
  const label = `${invite} · CHALLENGE`
  const pillH = Math.max(34, logoSize * 0.62)
  const pillW = measure(label, size, 0.6) + 34
  const pillX = inviteRightX - pillW
  const pillY = y + (logoSize - pillH) / 2
  out += rectEl(pillX, pillY, pillW, pillH, pillH / 2, tokens.inviteBg)
  out += circleEl(pillX + 16, pillY + pillH / 2, 3.5, RING_COLORS[2])
  out += textEl(pillX + 26, pillY + pillH / 2 + size * 0.36, label, { size, weight: 800, fill: tokens.inviteText, tracking: 0.6 })
  return out
}

function drawCategoryChip(x: number, y: number, h: number, label: string, size: number, bg: string, color: string, dot: string): string {
  const width = 18 + 8 + 10 + measure(label, size) + 18
  let out = rectEl(x, y, width, h, h / 2, bg)
  out += circleEl(x + 18 + 4, y + h / 2, 4, dot)
  out += textEl(x + 18 + 8 + 10, y + h / 2 + size * 0.36, label, { size, weight: 800, fill: color })
  return out
}

function drawMeta(x: number, y: number, strings: PosterStrings, author: string, difficulty: number, accent: string, tokens: Tokens, size: number): string {
  let out = ''
  let cursor = x
  const label = `${strings.creator} · ${author}`
  out += textEl(cursor, y, label, { size, weight: 600, fill: tokens.sub })
  cursor += measure(label, size) + 18
  out += circleEl(cursor, y - size * 0.32, 2.2, tokens.muted)
  cursor += 14
  for (let i = 0; i < 5; i++) {
    out += circleEl(cursor + i * 12, y - size * 0.32, 3.6, i < difficulty ? accent : tokens.dotOff)
  }
  cursor += 5 * 12 + 8
  out += textEl(cursor, y, strings.piecesLabel, { size, weight: 600, fill: tokens.sub })
  return out
}

function drawPromoRow(x: number, y: number, h: number, items: string[], size: number, tokens: Tokens): string {
  let out = ''
  let cursor = x
  items.forEach((label, index) => {
    const width = 16 + 8 + 10 + measure(label, size) + 16
    out += rectEl(cursor, y, width, h, h / 2, tokens.promoBg, `stroke="${tokens.promoBorder}" stroke-width="1.5"`)
    out += circleEl(cursor + 16 + 4, y + h / 2, 4, RING_COLORS[index % RING_COLORS.length])
    out += textEl(cursor + 16 + 8 + 10, y + h / 2 + size * 0.36, label, { size, weight: 700, fill: tokens.promoText })
    cursor += width + 10
  })
  return out
}

/** 闯关成绩横条：展示星级、耗时、步数，方便和朋友对比 */
function drawResultBar(
  x: number,
  y: number,
  w: number,
  h: number,
  score: PosterScore,
  strings: PosterStrings,
  tokens: Tokens,
  accent: string,
  size: number,
): string {
  let out = rectEl(x, y, w, h, h / 2, tokens.promoBg, `stroke="${tokens.promoBorder}" stroke-width="1.5"`)
  const cy = y + h / 2
  const base = cy + size * 0.36
  const labelSize = size * 0.86
  const numSize = size * 1.2
  const starSize = size * 1.12

  // 左侧「我的成绩」标签胶囊
  const tagSize = size * 0.82
  const tagW = measure(strings.myResult, tagSize) + 24
  out += rectEl(x + 10, y + (h - tagSize * 2) / 2, tagW, tagSize * 2, tagSize, accent)
  out += textEl(x + 10 + tagW / 2, base - size * 0.04, strings.myResult, { size: tagSize, weight: 800, fill: '#FFFFFF', anchor: 'middle' })

  let cursor = x + 10 + tagW + 16
  const divider = (sx: number) => rectEl(sx, cy - h * 0.24, 1.5, h * 0.48, 0.75, tokens.divider)

  // 星级
  const stars = '★'.repeat(score.stars) + '☆'.repeat(3 - score.stars)
  out += textEl(cursor, base, stars, { size: starSize, weight: 800, fill: accent, tracking: 2 })
  cursor += measure(stars, starSize, 2) + 16
  out += divider(cursor - 8)

  // 耗时
  cursor += 10
  const timeText = formatTime(score.elapsed)
  out += textEl(cursor, base, `${strings.timeLabel} `, { size: labelSize, weight: 700, fill: tokens.sub })
  cursor += measure(`${strings.timeLabel} `, labelSize)
  out += textEl(cursor, base, timeText, { size: numSize, weight: 900, fill: tokens.ink })
  cursor += measure(timeText, numSize) + 16
  out += divider(cursor - 8)

  // 步数
  cursor += 10
  out += textEl(cursor, base, `${strings.movesLabel} `, { size: labelSize, weight: 700, fill: tokens.sub })
  cursor += measure(`${strings.movesLabel} `, labelSize)
  out += textEl(cursor, base, `${score.moves}`, { size: numSize, weight: 900, fill: tokens.ink })

  return out
}

/* -------------------------------------------------------------------------- */
/* 竖版 / 方形版式                                                             */
/* -------------------------------------------------------------------------- */

interface VerticalSpec {
  w: number
  h: number
  pad: number
  headerY: number
  headerLogo: number
  headlineBase: number
  headlineMax: number
  headlineMin: number
  headlineLines: number
  subGap: number
  subSize: number
  subLines: number
  artBottom: number
  artMaxW: number
  chipTop: number
  chipH: number
  chipSize: number
  titleBase: number
  titleSize: number
  metaBase: number
  metaSize: number
  descBase: number
  descSize: number
  descLines: number
  promoTop: number
  promoH: number
  promoSize: number
  sloganBase: number
  sloganSize: number
  ctaBase: number
  ctaSize: number
  urlBase: number
  urlSize: number
  qrMax: number
  qrBottom: number
  qrRight: number
  splitBlockEnd: number
}

const VERTICAL: Record<'poster' | 'square', VerticalSpec> = {
  poster: {
    w: 1080,
    h: 1440,
    pad: 72,
    headerY: 64,
    headerLogo: 56,
    headlineBase: 214,
    headlineMax: 76,
    headlineMin: 44,
    headlineLines: 2,
    subGap: 52,
    subSize: 24,
    subLines: 2,
    artBottom: 900,
    artMaxW: 700,
    chipTop: 930,
    chipH: 40,
    chipSize: 18,
    titleBase: 1020,
    titleSize: 44,
    metaBase: 1058,
    metaSize: 19,
    descBase: 1096,
    descSize: 20,
    descLines: 2,
    promoTop: 1138,
    promoH: 42,
    promoSize: 18,
    sloganBase: 1288,
    sloganSize: 32,
    ctaBase: 1332,
    ctaSize: 20,
    urlBase: 1368,
    urlSize: 18,
    qrMax: 255,
    qrBottom: 1408,
    qrRight: 1008,
    splitBlockEnd: 912,
  },
  square: {
    w: 1080,
    h: 1080,
    pad: 64,
    headerY: 52,
    headerLogo: 50,
    headlineBase: 190,
    headlineMax: 62,
    headlineMin: 38,
    headlineLines: 2,
    subGap: 44,
    subSize: 21,
    subLines: 2,
    artBottom: 600,
    artMaxW: 540,
    chipTop: 622,
    chipH: 38,
    chipSize: 17,
    titleBase: 704,
    titleSize: 38,
    metaBase: 738,
    metaSize: 18,
    descBase: 772,
    descSize: 19,
    descLines: 1,
    promoTop: 796,
    promoH: 40,
    promoSize: 17,
    sloganBase: 902,
    sloganSize: 28,
    ctaBase: 938,
    ctaSize: 19,
    urlBase: 968,
    urlSize: 17,
    qrMax: 255,
    qrBottom: 1024,
    qrRight: 1016,
    splitBlockEnd: 604,
  },
}

function renderVertical(input: PosterInput, ratio: 'poster' | 'square'): PosterResult {
  const L = VERTICAL[ratio]
  const { work, url, style } = input
  const locale = input.locale ?? 'zh'
  const strings = getStrings(locale)
  const { color: accent, tint } = categoryStyle(work.category)
  const topTokens: Tokens = style === 'split' ? SPLIT_TOP : TOKENS[style]
  const bottomTokens: Tokens = style === 'split' ? TOKENS.paper : TOKENS[style]
  const contentW = L.w - L.pad * 2
  const difficulty = Math.max(1, Math.min(5, work.difficulty ?? 3))

  let out = renderBackground(style, L.w, L.h, accent, tint, L.splitBlockEnd)

  // 顶部品牌与邀请胶囊
  out += drawHeader(L.pad, L.headerY, L.headerLogo, tx(locale, '七巧世界'), 'TANGRAM WORLD', topTokens, strings.invite, L.w - L.pad)

  // 标题与副标题
  const head = fitBlock(strings.headline, contentW, L.headlineMax, L.headlineMin, L.headlineLines)
  const lineHeight = head.size * 1.14
  out += rectEl(L.pad, L.headlineBase - head.size * 0.98, 56, 7, 3.5, style === 'split' ? '#FFFFFF' : accent, style === 'split' ? 'opacity="0.9"' : '')
  head.lines.forEach((line, i) => {
    out += textEl(L.pad, L.headlineBase + i * lineHeight, line, { size: head.size, weight: 900, fill: topTokens.ink })
  })
  const headBottom = L.headlineBase + (head.lines.length - 1) * lineHeight
  const subBase = headBottom + L.subGap
  const subLines = wrapText(strings.subline, contentW, L.subSize, L.subLines)
  subLines.forEach((line, i) => {
    out += textEl(L.pad, subBase + i * L.subSize * 1.45, line, { size: L.subSize, weight: 500, fill: topTokens.sub })
  })
  const subBottom = subBase + (subLines.length - 1) * L.subSize * 1.45

  // 剪影区
  const artTop = subBottom + 26
  const artBottom = style === 'split' ? L.artBottom - 34 : L.artBottom
  const artCy = (artTop + artBottom) / 2
  const artMaxH = Math.max(160, artBottom - artTop - 8)
  out += renderArt(style, topTokens, L.w / 2, artCy, L.artMaxW, artMaxH, work.pieces, accent)

  // 作品信息
  const chipColors =
    style === 'split'
      ? { bg: accent, color: '#FFFFFF', dot: '#FFFFFF' }
      : style === 'paper'
        ? { bg: tint, color: accent, dot: accent }
        : style === 'candy'
          ? { bg: '#FFFFFF', color: accent, dot: accent }
          : { bg: 'rgba(255,255,255,0.14)', color: '#FFFFFF', dot: accent }
  out += drawCategoryChip(L.pad, L.chipTop, L.chipH, categoryLabel(work.category, locale), L.chipSize, chipColors.bg, chipColors.color, chipColors.dot)
  out += textEl(L.pad, L.titleBase, ellipsize(work.title || tx(locale, '未命名作品'), contentW, L.titleSize), {
    size: L.titleSize,
    weight: 900,
    fill: bottomTokens.ink,
  })
  out += drawMeta(L.pad, L.metaBase, strings, work.author, difficulty, accent, bottomTokens, L.metaSize)

  // 右下角二维码卡片（先算尺寸，正文据此避让）
  const qr = buildQrGeometry(url, L.qrMax)
  const cardX = Math.round(L.qrRight - qr.cardW)
  const cardY = Math.round(L.qrBottom - qr.cardH)
  const leftW = cardX - L.pad - 28

  const description = (work.description ?? '').trim()
  if (description) {
    const descLines = wrapText(description, Math.min(contentW, leftW), L.descSize, L.descLines)
    descLines.forEach((line, i) => {
      out += textEl(L.pad, L.descBase + i * L.descSize * 1.42, line, { size: L.descSize, weight: 500, fill: bottomTokens.sub })
    })
  }

  // 有成绩时把下方 Slogan 组略微下移，给成绩条留出呼吸空间
  const sloganShift = work.score ? (ratio === 'poster' ? 18 : 24) : 0
  out += drawPromoRow(L.pad, L.promoTop, L.promoH, strings.promo, L.promoSize, bottomTokens)
  if (work.score) {
    const barY = L.promoTop + L.promoH + (ratio === 'poster' ? 16 : 8)
    const barH = ratio === 'poster' ? 58 : 44
    const barSize = ratio === 'poster' ? 19 : 15
    out += drawResultBar(L.pad, barY, leftW, barH, work.score, strings, bottomTokens, accent, barSize)
  }
  out += drawQrCard(qr, cardX, cardY, bottomTokens, strings.scanTitle)

  // 左下角推广信息
  const slogan = fitBlock(strings.slogan, leftW, L.sloganSize, 22, 1)
  out += textEl(L.pad, L.sloganBase + sloganShift, slogan.lines[0], { size: slogan.size, weight: 900, fill: bottomTokens.ink })
  out += textEl(L.pad, L.ctaBase + sloganShift, ellipsize(strings.scanCta, leftW, L.ctaSize), { size: L.ctaSize, weight: 600, fill: bottomTokens.sub })
  let host = ''
  try {
    host = new URL(url).host
  } catch {
    host = ''
  }
  if (host) out += textEl(L.pad, L.urlBase + sloganShift, host, { size: L.urlSize, weight: 700, fill: bottomTokens.muted, tracking: 0.4 })

  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${L.w}" height="${L.h}" viewBox="0 0 ${L.w} ${L.h}">${out}</svg>`,
    width: L.w,
    height: L.h,
  }
}

/* -------------------------------------------------------------------------- */
/* 横版封面                                                                    */
/* -------------------------------------------------------------------------- */

function renderWide(input: PosterInput): PosterResult {
  const W = 1200
  const H = 675
  const { work, url, style } = input
  const locale = input.locale ?? 'zh'
  const strings = getStrings(locale)
  const { color: accent, tint } = categoryStyle(work.category)
  const tokens: Tokens = style === 'split' ? TOKENS.paper : TOKENS[style]
  const difficulty = Math.max(1, Math.min(5, work.difficulty ?? 3))

  const leftX = 56
  const leftW = 660
  const panelX = 748
  const panelY = 34
  const panelW = 408
  const panelH = 607

  let out = renderBackground(style, W, H, accent, tint, 0)

  // 左侧品牌与标题
  out += drawHeader(leftX, 40, 46, tx(locale, '七巧世界'), 'TANGRAM WORLD', tokens, strings.invite, panelX - 24)
  const head = fitBlock(strings.headline, leftW, 50, 30, 2)
  const lineHeight = head.size * 1.14
  out += rectEl(leftX, 132 - head.size * 0.98, 44, 6, 3, accent)
  head.lines.forEach((line, i) => {
    out += textEl(leftX, 132 + i * lineHeight, line, { size: head.size, weight: 900, fill: tokens.ink })
  })
  const headBottom = 132 + (head.lines.length - 1) * lineHeight
  const subBase = headBottom + 36
  const subLines = wrapText(strings.subline, leftW, 18, 2)
  subLines.forEach((line, i) => {
    out += textEl(leftX, subBase + i * 26, line, { size: 18, weight: 500, fill: tokens.sub })
  })
  const subBottom = subBase + (subLines.length - 1) * 26

  // 剪影
  const artTop = subBottom + 12
  const artBottom = 452
  const artCy = (artTop + artBottom) / 2
  const artMaxH = Math.max(130, artBottom - artTop - 6)
  out += renderArt(style, tokens, leftX + leftW / 2 - 20, artCy, 380, artMaxH, work.pieces, accent)

  // 作品信息
  out += textEl(leftX, 500, ellipsize(work.title || tx(locale, '未命名作品'), leftW, 32), { size: 32, weight: 900, fill: tokens.ink })
  out += drawMeta(leftX, 536, strings, work.author, difficulty, accent, tokens, 17)
  const description = (work.description ?? '').trim()
  if (description) {
    out += textEl(leftX, 570, ellipsize(description, leftW, 17), { size: 17, weight: 500, fill: tokens.sub })
  }
  let host = ''
  try {
    host = new URL(url).host
  } catch {
    host = ''
  }
  if (host) out += textEl(leftX, 606, host, { size: 15, weight: 700, fill: tokens.muted, tracking: 0.3 })
  if (work.score) {
    out += drawResultBar(leftX, 616, leftW, 44, work.score, strings, tokens, accent, 14)
  }

  // 右侧信息面板
  const panel =
    style === 'paper'
      ? { bg: tint, border: 'rgba(32,36,46,0.08)', ink: '#20242E', sub: '#5E6472', pillBg: accent, pillText: '#FFFFFF' }
      : style === 'ink'
        ? { bg: 'rgba(255,255,255,0.06)', border: 'rgba(255,255,255,0.14)', ink: '#FFFFFF', sub: 'rgba(255,255,255,0.7)', pillBg: 'rgba(255,255,255,0.14)', pillText: '#FFFFFF' }
        : style === 'candy'
          ? { bg: '#FFFFFF', border: 'rgba(255,255,255,0.9)', ink: '#20242E', sub: '#5E6472', pillBg: accent, pillText: '#FFFFFF' }
          : { bg: accent, border: 'rgba(255,255,255,0.2)', ink: '#FFFFFF', sub: 'rgba(255,255,255,0.84)', pillBg: 'rgba(255,255,255,0.2)', pillText: '#FFFFFF' }
  out += rectEl(panelX, panelY, panelW, panelH, 40, panel.bg, `stroke="${panel.border}" stroke-width="2"`)
  const innerX = panelX + 32
  const innerW = panelW - 64

  // 面板顶部标签
  const pillLabel = `${strings.invite} · CHALLENGE`
  const pillW = measure(pillLabel, 14, 0.5) + 28
  out += rectEl(innerX, panelY + 28, pillW, 32, 16, panel.pillBg)
  out += textEl(innerX + 14, panelY + 28 + 21, pillLabel, { size: 14, weight: 800, fill: panel.pillText, tracking: 0.5 })

  // 标语
  const slogan = fitBlock(strings.slogan, innerW, 34, 24, 2)
  slogan.lines.forEach((line, i) => {
    out += textEl(innerX, panelY + 118 + i * (slogan.size * 1.18), line, { size: slogan.size, weight: 900, fill: panel.ink })
  })

  // 推广要点
  const promoStartY = panelY + 118 + (slogan.lines.length - 1) * (slogan.size * 1.18) + 52
  strings.promoStacked.forEach((label, i) => {
    const y = promoStartY + i * 36
    out += circleEl(innerX + 5, y - 6, 4.5, RING_COLORS[i % RING_COLORS.length])
    out += textEl(innerX + 20, y, label, { size: 17, weight: 700, fill: panel.sub })
  })

  // 二维码卡片（右下角）
  const qr = buildQrGeometry(url, 255)
  const qrCardX = Math.round(panelX + panelW - 30 - qr.cardW)
  const qrCardY = Math.round(panelY + panelH - 28 - qr.cardH)
  const qrTokens: Tokens = { ...TOKENS.paper, qrBorder: style === 'candy' ? 'rgba(32,36,46,0.1)' : 'rgba(255,255,255,0.35)' }
  out += drawQrCard(qr, qrCardX, qrCardY, qrTokens, strings.scanTitle)

  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out}</svg>`,
    width: W,
    height: H,
  }
}

/* -------------------------------------------------------------------------- */
/* 入口与导出                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * 按语言本地化海报的作品展示字段。
 * 标题/介绍用关卡模板翻译，作者名走 AUTHOR_EN 映射；用户自创的昵称或自由文本不在词表中则原样保留。
 * 这样无论从关卡、每日、作品详情还是挑战链接进入，英文海报都不会残留中文。
 */
function localizePosterWork(work: PosterWork, locale: Locale): PosterWork {
  if (locale !== 'en') return work
  return {
    ...work,
    title: localizeLevelTitle(work.title, locale),
    description: work.description ? localizeLevelDescription(work.description, locale) : work.description,
    author: authorLabel(work.author, locale),
  }
}

export function buildPosterSvg(input: PosterInput): PosterResult {
  const localized = { ...input, work: localizePosterWork(input.work, input.locale ?? 'zh') }
  if (localized.ratio === 'wide') return renderWide(localized)
  return renderVertical(localized, localized.ratio)
}

async function svgToPngBlob(svg: string, width: number, height: number): Promise<Blob> {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('无法渲染分享图'))
      img.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('当前浏览器不支持 Canvas 导出')
    ctx.drawImage(img, 0, 0, width, height)
    const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!pngBlob) throw new Error('导出分享图失败')
    return pngBlob
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function posterFileName(work: Pick<PosterWork, 'title'>, ratio: PosterRatio): string {
  const suffix = ratio === 'poster' ? '竖版' : ratio === 'square' ? '方形' : '横版'
  const base = (work.title || '七巧挑战').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 24)
  return `${base}-挑战分享图-${suffix}.png`
}

export async function downloadPoster(input: PosterInput): Promise<void> {
  const { svg, width, height } = buildPosterSvg(input)
  const pngBlob = await svgToPngBlob(svg, width, height)
  const pngUrl = URL.createObjectURL(pngBlob)
  try {
    const a = document.createElement('a')
    a.href = pngUrl
    a.download = posterFileName(input.work, input.ratio)
    document.body.appendChild(a)
    a.click()
    a.remove()
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(pngUrl), 2000)
  }
}

export async function copyPosterImage(input: PosterInput): Promise<boolean> {
  try {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') return false
    const { svg, width, height } = buildPosterSvg(input)
    const pngBlob = await svgToPngBlob(svg, width, height)
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })])
    return true
  } catch {
    return false
  }
}
