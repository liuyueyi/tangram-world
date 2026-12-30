/**
 * match-connected-tableware.ts — 为 49 个餐具参考剪影分配「严格连贯」的合法七巧板布局。
 *
 * 参考图：用户提供的经典七巧板餐具截图（橙色 #CB6441），7×7 共 49 格。
 * 候选池：scripts/connected-layouts.json（边到边贴合、零重叠、单一无洞连通多边形、面积 16）。
 * 输出：scripts/final-tableware.json + scripts/sheets/tableware-connected.png（参考图 / 新剪影对照）。
 *
 * Run: npx tsx scripts/match-connected-tableware.ts
 */
import fs from 'node:fs'
import sharp from 'sharp'
import { PIECE_COLORS, PIECE_ID_TO_TYPE } from '../src/engine/pieces'
import { boundsOfPieces, centerPieces, cleanFloat, getPiecePolygon, getTargetSilhouette, roundTo } from '../src/engine/geometry'

function silhouetteKey(pieces: PiecePlacement[]): string {
  const target = getTargetSilhouette(pieces), b = boundsOfPieces(pieces)
  return target
    .flatMap((poly) => poly.map((ring) => ring.map(([x, y]) => `${roundTo(x - b.minX, 0.01)},${roundTo(y - b.minY, 0.01)}`).join(';')))
    .sort()
    .join('|')
}
import { CANVAS } from '../src/engine/types'
import type { PiecePlacement } from '../src/engine/types'
import { figureFromVertices } from './figure-kit'

const REF = 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-29T01-33-36-410Z-a23ac5d2.png'
const SIL = [203, 100, 65]
const G = 64
const WORDS = G * G / 32
const WORDS_PER_ROW = G / 32
const OFFS = [-3, -2, -1, 0, 1, 2, 3]

function popcount(v: number): number {
  v = v - ((v >>> 1) & 0x55555555)
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333)
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
}
function toWords(mask: Uint8Array, size: number): Uint32Array {
  const out = new Uint32Array(size * size / 32)
  for (let i = 0; i < mask.length; i++) if (mask[i]) out[i >>> 5] |= 1 << (i & 31)
  return out
}
function bitCount(mask: Uint8Array): number {
  let n = 0
  for (let i = 0; i < mask.length; i++) n += mask[i]
  return n
}
function iouWords(a: Uint32Array, b: Uint32Array, ba: number, bb: number): number {
  let inter = 0
  for (let i = 0; i < a.length; i++) inter += popcount(a[i] & b[i])
  return inter / (ba + bb - inter)
}
function shiftRow(lo: number, hi: number, dx: number): [number, number] {
  if (dx === 0) return [lo, hi]
  if (dx > 0) {
    if (dx >= 64) return [0, 0]
    if (dx < 32) return [(lo >>> dx) | ((hi << (32 - dx)) >>> 0), hi >>> dx]
    return [hi >>> (dx - 32), 0]
  }
  const s = -dx
  if (s >= 64) return [0, 0]
  if (s < 32) return [(lo << s) >>> 0, (((hi << s) | (lo >>> (32 - s))) >>> 0)]
  return [0, (lo << (s - 32)) >>> 0]
}
function shiftWords(w: Uint32Array, dx: number, dy: number): Uint32Array {
  const out = new Uint32Array(WORDS)
  for (let y = 0; y < G; y++) {
    const gy = y + dy
    if (gy < 0 || gy >= G) continue
    const [lo, hi] = shiftRow(w[y * WORDS_PER_ROW], w[y * WORDS_PER_ROW + 1], dx)
    out[gy * WORDS_PER_ROW] = lo
    out[gy * WORDS_PER_ROW + 1] = hi
  }
  return out
}
function polygonMask(pieces: PiecePlacement[], size = G): Uint8Array {
  const polys = getTargetSilhouette(pieces).flatMap((p) => p)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const poly of polys) for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
  const w = x1 - x0, h = y1 - y0
  const out = new Uint8Array(size * size)
  const scale0 = Math.min(size / w, size / h)
  const nw = Math.max(1, Math.round(w * scale0)), nh = Math.max(1, Math.round(h * scale0))
  const ox = Math.round((size - nw) / 2), oy = Math.round((size - nh) / 2)
  for (let y = 0; y < nh; y++) {
    const py = y0 + ((y + 0.5) / nh) * h
    const xs: number[] = []
    for (const poly of polys) {
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j]
        if ((yi > py) !== (yj > py)) xs.push(((xj - xi) * (py - yi)) / (yj - yi) + xi)
      }
    }
    xs.sort((a, b) => a - b)
    const gy = oy + y
    if (gy < 0 || gy >= size) continue
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const sx = ((xs[k] - x0) / w) * nw + ox, ex = ((xs[k + 1] - x0) / w) * nw + ox
      const a = Math.max(0, Math.ceil(sx - 0.5)), b = Math.min(size - 1, Math.floor(ex - 0.5))
      for (let gx = a; gx <= b; gx++) out[gy * size + gx] = 1
    }
  }
  return out
}
function transformPieces(pieces: PiecePlacement[], tIndex: number): PiecePlacement[] {
  const k = Math.floor(tIndex / 2), flip = tIndex % 2 === 1
  const polys = pieces.map(getPiecePolygon)
  const xs = polys.flat().map((v) => v.x), ys = polys.flat().map((v) => v.y)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2
  const moved = polys.map((poly) => poly.map((v) => {
    let x = v.x, y = v.y
    for (let i = 0; i < k; i++) { const nx = cx - (y - cy), ny = cy + (x - cx); x = nx; y = ny }
    if (flip) x = 2 * cx - x
    return [roundTo(x, 0.5), roundTo(y, 0.5)] as [number, number]
  }))
  return figureFromVertices({ title: 'matched', chapter: 'symbols', pieces: moved }).pieces
}
function center(pieces: PiecePlacement[]): PiecePlacement[] {
  return centerPieces(pieces, CANVAS.targetCenterX, CANVAS.targetCenterY, 0.5).map((p) => ({ ...p, x: cleanFloat(p.x), y: cleanFloat(p.y) }))
}

interface Cell { x0: number; y0: number; x1: number; y1: number; mask: Uint8Array; words: Uint32Array; bits: number; coarse: Uint32Array; coarseBits: number }
async function extractCells(file: string): Promise<Cell[]> {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true })
  const w = info.width!, h = info.height!, C = info.channels
  const isBorder = (x: number, y: number) => { const i = (y * w + x) * C; return data[i] === 212 && data[i + 1] === 130 && data[i + 2] === 100 }
  const isSil = (x: number, y: number) => { const i = (y * w + x) * C; return data[i] === SIL[0] && data[i + 1] === SIL[1] && data[i + 2] === SIL[2] }
  const hs: [number, number][] = []
  for (let y = 0; y < h; y++) {
    let s = -1
    for (let x = 0; x <= w; x++) {
      const b = x < w && isBorder(x, y)
      if (b && s < 0) s = x
      else if (!b && s >= 0) { if (x - s >= 120) hs.push([s, x - 1]); s = -1 }
    }
  }
  const vs: [number, number][] = []
  for (let x = 0; x < w; x++) {
    let s = -1
    for (let y = 0; y <= h; y++) {
      const b = y < h && isBorder(x, y)
      if (b && s < 0) s = y
      else if (!b && s >= 0) { if (y - s >= 80) vs.push([s, y - 1]); s = -1 }
    }
  }
  const cluster = (vals: number[]) => {
    const sorted = [...vals].sort((a, b) => a - b), groups: number[][] = []
    for (const v of sorted) {
      const last = groups[groups.length - 1]
      if (!last || v - last[last.length - 1] > 5) groups.push([v])
      else last.push(v)
    }
    return groups.map((g) => Math.round(g.reduce((a, b) => a + b, 0) / g.length))
  }
  const colsX0 = cluster(hs.map((s) => s[0])), colsX1 = cluster(hs.map((s) => s[1]))
  const rowsY0 = cluster(vs.map((s) => s[0])), rowsY1 = cluster(vs.map((s) => s[1]))
  const out: Cell[] = []
  for (let r = 0; r < rowsY0.length; r++) for (let c = 0; c < colsX0.length; c++) {
    const cx0 = colsX0[c] + 2, cx1 = colsX1[c] - 2, cy0 = rowsY0[r] + 2, cy1 = rowsY1[r] - 2
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1, area = 0
    for (let y = cy0; y <= cy1; y++) for (let x = cx0; x <= cx1; x++) {
      if (isSil(x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); area++ }
    }
    if (area < 250 || x1 < 0) continue
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1
    const raw = new Uint8Array(cw * ch)
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (isSil(x, y)) raw[(y - y0) * cw + (x - x0)] = 1
    const scale = Math.min(G / cw, G / ch)
    const nw = Math.max(1, Math.round(cw * scale)), nh = Math.max(1, Math.round(ch * scale))
    const ox = Math.floor((G - nw) / 2), oy = Math.floor((G - nh) / 2)
    const mask = new Uint8Array(G * G)
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      if (raw[Math.min(ch - 1, Math.floor((y / nh) * ch)) * cw + Math.min(cw - 1, Math.floor((x / nw) * cw))]) mask[(oy + y) * G + ox + x] = 1
    }
    const cm = new Uint8Array(16 * 16)
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) cm[y * 16 + x] = mask[Math.floor(y * G / 16) * G + Math.floor(x * G / 16)]
    out.push({ x0, y0, x1, y1, mask, words: toWords(mask, G), bits: bitCount(mask), coarse: toWords(cm, 16), coarseBits: bitCount(cm) })
  }
  return out
}

interface Variant { key: string; pieces: PiecePlacement[]; words: Uint32Array; bits: number; coarse: Uint32Array; coarseBits: number }
const start = Date.now()
const otherKeys = new Set<string>(JSON.parse(fs.readFileSync('scripts/non-tableware-silhouette-keys.json', 'utf8')) as string[])
const layouts = JSON.parse(fs.readFileSync('scripts/connected-layouts.json', 'utf8')) as { key: string; pieces: PiecePlacement[] }[]
const variants: Variant[] = []
for (const item of layouts) for (let t = 0; t < 8; t++) {
  const pieces = center(transformPieces(item.pieces, t))
  if (otherKeys.has(silhouetteKey(pieces))) continue
  const mask = polygonMask(pieces), cm = polygonMask(pieces, 16)
  variants.push({ key: item.key, pieces, words: toWords(mask, G), bits: bitCount(mask), coarse: toWords(cm, 16), coarseBits: bitCount(cm) })
}
console.log('variants', variants.length, `${((Date.now() - start) / 1000).toFixed(1)}s`)

const cells = await extractCells(REF)
console.log('reference cells', cells.length)

const bestByCell = cells.map((cell) => {
  // 全量 64×64 精确 IoU（无粗筛漏检），再对前 80 名做平移精修
  const coarse = variants.map((v) => ({ v, sc: iouWords(cell.words, v.words, cell.bits, v.bits) }))
  coarse.sort((a, b) => b.sc - a.sc)
  const perKey = new Map<string, { key: string; score: number; pieces: PiecePlacement[] }>()
  for (const { v } of coarse.slice(0, 80)) {
    let base = iouWords(cell.words, v.words, cell.bits, v.bits)
    for (const dx of OFFS) for (const dy of OFFS) {
      if (!dx && !dy) continue
      const w = shiftWords(v.words, dx, dy)
      let bits = 0
      for (let i = 0; i < w.length; i++) bits += popcount(w[i])
      const sc = iouWords(cell.words, w, cell.bits, bits)
      if (sc > base) base = sc
    }
    const cur = perKey.get(v.key)
    if (!cur || base > cur.score) perKey.set(v.key, { key: v.key, score: base, pieces: v.pieces })
  }
  return [...perKey.values()].sort((a, b) => b.score - a.score)
})

const used = new Set<string>()
const assigned: { key: string; score: number; pieces: PiecePlacement[] }[] = []
const order = bestByCell.map((opts, n) => ({ n, top: opts[0].score })).sort((a, b) => b.top - a.top)
const result = new Array(bestByCell.length)
for (const { n } of order) {
  const pick = bestByCell[n].find((x) => !used.has(x.key))!
  used.add(pick.key)
  result[n] = pick
}
const scores = result.map((x) => x.score)
console.log('assigned mean', (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(3), 'min', Math.min(...scores).toFixed(3), 'max', Math.max(...scores).toFixed(3))

const out = cells.map((_, n) => ({
  group: 'tableware', n, iou: Number(result[n].score.toFixed(4)),
  pieces: result[n].pieces.map((p) => ({
    id: p.id, type: PIECE_ID_TO_TYPE[p.id], x: p.x, y: p.y,
    rotation: ((p.rotation % 360) + 360) % 360, flipped: !!p.flipped, color: PIECE_COLORS[p.id],
  })),
}))
fs.writeFileSync('scripts/final-tableware.json', JSON.stringify(out, null, 2) + '\n', 'utf8')
console.log('saved scripts/final-tableware.json')

// 对照图：左侧参考截图裁剪，右侧新剪影（按外接框等比适配到各自格子）
const cols = 7, cellW = 176, cellH = 128, rows = Math.ceil(cells.length / cols)
const parts: string[] = []
for (let i = 0; i < cells.length; i++) {
  const ox = (i % cols) * cellW, oy = Math.floor(i / cols) * cellH
  const cell = cells[i]
  const buf = await sharp(REF).extract({ left: cell.x0, top: cell.y0, width: cell.x1 - cell.x0 + 1, height: cell.y1 - cell.y0 + 1 }).png().toBuffer()
  parts.push(`<rect x="${ox + 3}" y="${oy + 3}" width="${cellW - 6}" height="${cellH - 6}" rx="8" fill="#FBFAF7" stroke="#ECEAE4"/>`)
  parts.push(`<text x="${ox + 10}" y="${oy + 18}" font-family="Consolas, monospace" font-size="11" fill="#20242E">#${i} IoU ${result[i].score.toFixed(2)}</text>`)
  parts.push(`<image x="${ox + 8}" y="${oy + 26}" width="76" height="92" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,${buf.toString('base64')}"/>`)
  const b = boundsOfPieces(result[i].pieces)
  const s = Math.min(76 / b.width, 92 / b.height)
  const tx = ox + 88 + (76 - b.width * s) / 2 - b.minX * s
  const ty = oy + 26 + (92 - b.height * s) / 2 - b.minY * s
  const polys = getTargetSilhouette(result[i].pieces)
  const path = polys.map((pg) => pg.map((ring) => 'M' + ring.map(([x, y], k) => `${k ? 'L' : ''}${roundTo(x, 0.001)} ${roundTo(y, 0.001)}`).join(' ') + ' Z').join('')).join(' ')
  parts.push(`<g transform="translate(${tx.toFixed(2)},${ty.toFixed(2)}) scale(${s.toFixed(4)})"><path d="${path}" fill="#20242E" fill-rule="evenodd"/></g>`)
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cellW}" height="${rows * cellH}" viewBox="0 0 ${cols * cellW} ${rows * cellH}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('\n')}</svg>`
await sharp(Buffer.from(svg)).png().toFile('scripts/sheets/tableware-connected.png')
console.log('sheet scripts/sheets/tableware-connected.png', `${((Date.now() - start) / 1000).toFixed(1)}s`)
