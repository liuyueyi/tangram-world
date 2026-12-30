/**
 * match-letters-tableware.ts — 英文字母 / 餐具剪影截图匹配到合法七巧板布局。
 *
 * 来源：用户提供的两张经典七巧板剪影截图（橙色 #CB6441）。
 * 流程：提取橙色连通块 → 16×16 粗筛 → 64×64 位运算平移/缩放精修 IoU → 输出对照图。
 *
 * Run: npx tsx scripts/match-letters-tableware.ts [--render]
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { PIECE_COLORS, PIECE_ID_TO_TYPE } from '../src/engine/pieces'
import { boundsOfPieces, centerLayout, cleanFloat, getPiecePolygon, getTargetSilhouette, roundTo } from '../src/engine/geometry'
import { CANVAS } from '../src/engine/types'
import type { PiecePlacement } from '../src/engine/types'
import { figureFromVertices } from './figure-kit'

const root = path.resolve('.')
const SIL = [203, 100, 65]

const FILES: { group: 'letters' | 'tableware'; file: string }[] = [
  { group: 'letters', file: 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-29T01-33-36-407Z-aa45c5b5.png' },
  { group: 'tableware', file: 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-29T01-33-36-410Z-a23ac5d2.png' },
]

function normalizePieces(raw: PiecePlacement[]): PiecePlacement[] {
  const cleaned = raw.map((p) => ({
    ...p,
    id: p.id,
    type: PIECE_ID_TO_TYPE[p.id],
    x: roundTo(p.x, 0.5),
    y: roundTo(p.y, 0.5),
    rotation: ((p.rotation % 360) + 360) % 360,
    color: PIECE_COLORS[p.id],
    scale: undefined,
  }))
  return centerLayout(cleaned, CANVAS.targetCenterX, CANVAS.targetCenterY, 0.5).map((p) => ({ ...p, x: cleanFloat(p.x), y: cleanFloat(p.y) }))
}

function transformPieces(pieces: PiecePlacement[], tIndex: number): PiecePlacement[] {
  const k = Math.floor(tIndex / 2)
  const flip = tIndex % 2 === 1
  const polys = pieces.map((p) => getPiecePolygon(p))
  const xs = polys.flat().map((v) => v.x)
  const ys = polys.flat().map((v) => v.y)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2
  const moved = polys.map((poly) =>
    poly.map((v) => {
      let x = v.x
      let y = v.y
      for (let i = 0; i < k; i++) {
        const nx = cx - (y - cy)
        const ny = cy + (x - cx)
        x = nx
        y = ny
      }
      if (flip) x = 2 * cx - x
      return [roundTo(x, 0.5), roundTo(y, 0.5)] as [number, number]
    }),
  )
  return figureFromVertices({ title: 'matched', chapter: 'creative', pieces: moved }).pieces
}

function popcount(v: number): number {
  v = v - ((v >>> 1) & 0x55555555)
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333)
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
}

// 64×64 位图
const G = 64
const WORDS = G * G / 32
const WORDS_PER_ROW = G / 32

function toWords(mask: Uint8Array, size: number): Uint32Array {
  const out = new Uint32Array(size * size / 32)
  for (let i = 0; i < mask.length; i++) if (mask[i]) out[i >>> 5] |= 1 << (i & 31)
  return out
}
function iouWords(a: Uint32Array, b: Uint32Array, bitsA: number, bitsB: number): number {
  let inter = 0
  for (let i = 0; i < a.length; i++) inter += popcount(a[i] & b[i])
  return inter / (bitsA + bitsB - inter)
}
function bitCount(mask: Uint8Array): number {
  let n = 0
  for (let i = 0; i < mask.length; i++) n += mask[i]
  return n
}
function wordsBitCount(w: Uint32Array): number {
  let n = 0
  for (let i = 0; i < w.length; i++) n += popcount(w[i])
  return n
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
function shiftWords(w: Uint32Array, dx: number, dy: number): { words: Uint32Array; bits: number } {
  const out = new Uint32Array(WORDS)
  for (let y = 0; y < G; y++) {
    const gy = y + dy
    if (gy < 0 || gy >= G) continue
    const [lo, hi] = shiftRow(w[y * WORDS_PER_ROW], w[y * WORDS_PER_ROW + 1], dx)
    out[gy * WORDS_PER_ROW] = lo
    out[gy * WORDS_PER_ROW + 1] = hi
  }
  return { words: out, bits: wordsBitCount(out) }
}

/** 把七块板轮廓按 bbox 等比归一化到 G×G 网格，带缩放与平移偏移。 */
function polygonMask(pieces: PiecePlacement[], size = G, scale = 1, dx = 0, dy = 0): Uint8Array {
  const polys = getTargetSilhouette(pieces).flatMap((poly) => poly)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const poly of polys) for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
  const w = x1 - x0, h = y1 - y0
  const out = new Uint8Array(size * size)
  const scale0 = Math.min(size / w, size / h) * scale
  const nw = Math.max(1, Math.round(w * scale0)), nh = Math.max(1, Math.round(h * scale0))
  const ox = Math.round((size - nw) / 2 + dx), oy = Math.round((size - nh) / 2 + dy)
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
      const sx = ((xs[k] - x0) / w) * nw + ox
      const ex = ((xs[k + 1] - x0) / w) * nw + ox
      const a = Math.max(0, Math.ceil(sx - 0.5)), b = Math.min(size - 1, Math.floor(ex - 0.5))
      for (let gx = a; gx <= b; gx++) out[gy * size + gx] = 1
    }
  }
  return out
}

function componentMask(cw: number, ch: number, mask: Uint8Array): Uint8Array {
  const out = new Uint8Array(G * G)
  const scale = Math.min(G / cw, G / ch)
  const nw = Math.max(1, Math.round(cw * scale)), nh = Math.max(1, Math.round(ch * scale))
  const ox = Math.floor((G - nw) / 2), oy = Math.floor((G - nh) / 2)
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const sx = Math.min(cw - 1, Math.floor((x / nw) * cw))
    const sy = Math.min(ch - 1, Math.floor((y / nh) * ch))
    if (mask[sy * cw + sx]) out[(oy + y) * G + ox + x] = 1
  }
  return out
}

interface Component { x0: number; y0: number; x1: number; y1: number; area: number; mask: Uint8Array }
/** 按单元格网格提取剪影：一个格子里的所有橙色区域（含细缝分隔的碎片）合并为一张掩码。 */
async function extractCells(file: string): Promise<Component[]> {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true })
  const w = info.width!, h = info.height!, C = info.channels
  const isBorder = (x: number, y: number) => {
    const i = (y * w + x) * C
    return data[i] === 212 && data[i + 1] === 130 && data[i + 2] === 100
  }
  const isSil = (x: number, y: number) => {
    const i = (y * w + x) * C
    return data[i] === SIL[0] && data[i + 1] === SIL[1] && data[i + 2] === SIL[2]
  }
  // 检测圆角矩形的水平/垂直边框线，聚簇出列/行边界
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
    const sorted = [...vals].sort((a, b) => a - b)
    const groups: number[][] = []
    for (const v of sorted) {
      const last = groups[groups.length - 1]
      if (!last || v - last[last.length - 1] > 5) groups.push([v])
      else last.push(v)
    }
    return groups.map((g) => Math.round(g.reduce((a, b) => a + b, 0) / g.length))
  }
  const colsX0 = cluster(hs.map((s) => s[0]))
  const colsX1 = cluster(hs.map((s) => s[1]))
  const rowsY0 = cluster(vs.map((s) => s[0]))
  const rowsY1 = cluster(vs.map((s) => s[1]))
  console.log(`  grid ${colsX0.length}x${rowsY0.length}`)

  const out: Component[] = []
  for (let r = 0; r < rowsY0.length; r++) {
    for (let c = 0; c < colsX0.length; c++) {
      const cx0 = colsX0[c] + 2, cx1 = colsX1[c] - 2
      const cy0 = rowsY0[r] + 2, cy1 = rowsY1[r] - 2
      let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1, area = 0
      for (let y = cy0; y <= cy1; y++) for (let x = cx0; x <= cx1; x++) {
        if (isSil(x, y)) {
          x0 = Math.min(x0, x); y0 = Math.min(y0, y)
          x1 = Math.max(x1, x); y1 = Math.max(y1, y)
          area++
        }
      }
      if (area < 250 || x1 < 0) continue
      const cw = x1 - x0 + 1, ch = y1 - y0 + 1
      const mask = new Uint8Array(cw * ch)
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (isSil(x, y)) mask[(y - y0) * cw + (x - x0)] = 1
      out.push({ x0, y0, x1, y1, area, mask })
    }
  }
  return out
}

interface Variant { index: number; transform: number; words: Uint32Array; bits: number; coarse: Uint32Array; coarseBits: number; pieces: PiecePlacement[] }

const OFFS = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5]
const SCALES = [1, 0.94, 1.06, 0.88, 1.12]

async function main() {
  const render = process.argv.includes('--render')
  const pool = (JSON.parse(fs.readFileSync(path.join(root, 'scripts/screenshot-pool-cache.json'), 'utf-8')) as PiecePlacement[][]).map(normalizePieces)
  console.log('pool', pool.length)

  const variants: Variant[] = []
  for (let i = 0; i < pool.length; i++) {
    for (let t = 0; t < 8; t++) {
      const pieces = transformPieces(pool[i], t)
      const mask = polygonMask(pieces)
      const coarseMask = polygonMask(pieces, 16)
      variants.push({
        index: i, transform: t, pieces,
        words: toWords(mask, G), bits: bitCount(mask),
        coarse: toWords(coarseMask, 16), coarseBits: bitCount(coarseMask),
      })
    }
  }
  console.log('variants', variants.length)

  const results: {
    group: string; n: number; index: number; transform: number; scale: number; dx: number; dy: number; score: number
    pieces: PiecePlacement[]; bbox: [number, number, number, number]
  }[] = []

  for (const { group, file } of FILES) {
    const comps = await extractCells(file)
    console.log(`${group}: ${comps.length} components`)
    comps.forEach((comp, n) => {
      const src = componentMask(comp.x1 - comp.x0 + 1, comp.y1 - comp.y0 + 1, comp.mask)
      const srcWords = toWords(src, G)
      const srcBits = bitCount(src)
      const srcCoarse = toWords(polygonMaskSolid(src, 16), 16)
      const srcCoarseBits = bitCount(polygonMaskSolid(src, 16))

      // 阶段 1：16×16 粗筛
      const scored = variants.map((v) => ({ v, sc: iouWords(srcCoarse, v.coarse, srcCoarseBits, v.coarseBits) }))
      scored.sort((a, b) => b.sc - a.sc)
      const coarse = scored.slice(0, 240)

      // 阶段 2：64×64 + 平移
      let best = coarse[0].v, bestScore = coarse[0].sc, bestScale = 1, bestDx = 0, bestDy = 0
      const shifted: { v: Variant; sc: number; dx: number; dy: number }[] = []
      for (const { v } of coarse) {
        let bSc = v.sc, bdx = 0, bdy = 0
        for (const dx of OFFS) for (const dy of OFFS) {
          if (dx === 0 && dy === 0) continue
          const { words, bits } = shiftWords(v.words, dx, dy)
          const sc = iouWords(srcWords, words, srcBits, bits)
          if (sc > bSc) { bSc = sc; bdx = dx; bdy = dy }
        }
        shifted.push({ v, sc: bSc, dx: bdx, dy: bdy })
        if (bSc > bestScore) { bestScore = bSc; best = v; bestScale = 1; bestDx = bdx; bestDy = bdy }
      }
      shifted.sort((a, b) => b.sc - a.sc)

      // 阶段 3：缩放 + 平移
      for (const item of shifted.slice(0, 45)) {
        for (const s of SCALES) {
          if (s === 1) continue
          const base = toWords(polygonMask(item.v.pieces, G, s), G)
          for (const dx of OFFS) for (const dy of OFFS) {
            const { words, bits } = shiftWords(base, dx, dy)
            const sc = iouWords(srcWords, words, srcBits, bits)
            if (sc > bestScore) { bestScore = sc; best = item.v; bestScale = s; bestDx = dx; bestDy = dy }
          }
        }
      }
      results.push({
        group, n, index: best.index, transform: best.transform, scale: bestScale, dx: bestDx, dy: bestDy,
        score: bestScore, pieces: best.pieces, bbox: [comp.x0, comp.y0, comp.x1, comp.y1],
      })
    })
    const cur = results.filter((r) => r.group === group)
    console.log(`  ${group} mean=${(cur.reduce((a, b) => a + b.score, 0) / cur.length).toFixed(3)} min=${Math.min(...cur.map((r) => r.score)).toFixed(3)} <0.55: ${cur.filter((r) => r.score < 0.55).length}`)
  }

  fs.writeFileSync(path.join(root, 'scripts/extra-matches.json'), JSON.stringify(results.map(({ group, n, index, transform, scale, dx, dy, score, bbox }) => ({ group, n, index, transform, scale, dx, dy, score, bbox })), null, 2))
  fs.writeFileSync(path.join(root, 'scripts/extra-matched-pieces.json'), JSON.stringify(results.map(({ group, n, index, transform, score, pieces }) => ({ group, n, index, transform, score, pieces })), null, 2))
  console.log('saved scripts/extra-matches.json, scripts/extra-matched-pieces.json')

  if (render) await renderSheet(results, FILES)
}

function polygonMaskSolid(mask: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const sx = Math.min(G - 1, Math.floor((x / size) * G))
    const sy = Math.min(G - 1, Math.floor((y / size) * G))
    if (mask[sy * G + sx]) out[y * size + x] = 1
  }
  return out
}

async function renderSheet(results: Awaited<ReturnType<typeof main>> extends never ? never : {
  group: string; n: number; score: number; pieces: PiecePlacement[]; bbox: [number, number, number, number]
}[], files: { group: string; file: string }[]) {
  const { fitLayout, multiPolygonToPath, unionPieces } = await import('../src/engine/geometry')
  const cols = 6
  const cellW = 210
  const cellH = 152
  for (const { group, file } of files) {
    const items = results.filter((m) => m.group === group)
    const rows = Math.ceil(items.length / cols)
    const parts: string[] = []
    for (let i = 0; i < items.length; i++) {
      const m = items[i]
      const ox = (i % cols) * cellW
      const oy = Math.floor(i / cols) * cellH
      const low = m.score < 0.55
      parts.push(`<rect x="${ox + 4}" y="${oy + 4}" width="${cellW - 8}" height="${cellH - 8}" rx="10" fill="${low ? '#FFF3EE' : '#FBFAF7'}" stroke="${low ? '#F0B49E' : '#ECEAE4'}"/>`)
      parts.push(`<text x="${ox + 12}" y="${oy + 22}" font-family="Consolas, monospace" font-size="12" fill="${low ? '#C0392B' : '#20242E'}">${group}#${m.n} ${m.score.toFixed(2)}</text>`)
      const [x0, y0, x1, y1] = m.bbox
      const buf = await sharp(file).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).png().toBuffer()
      parts.push(`<image x="${ox + 12}" y="${oy + 32}" width="82" height="98" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,${buf.toString('base64')}"/>`)
      const sil = fitLayout(m.pieces, ox + 158, oy + 82, 86, 86)
      parts.push(`<path d="${multiPolygonToPath(unionPieces(sil))}" fill="#20242E" fill-rule="evenodd"/>`)
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cellW}" height="${rows * cellH}" viewBox="0 0 ${cols * cellW} ${rows * cellH}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('\n')}</svg>`
    const out = path.join(root, `scripts/sheets/extra-${group}.png`)
    await sharp(Buffer.from(svg)).png().toFile(out)
    console.log('sheet', out)
  }
}

main()
