/**
 * match-refine.ts — 改进版截图剪影匹配：粗筛 + 位运算平移/缩放精细对齐。
 *
 * 相比 match-screenshot.ts（32×32、单一居中对齐）的改进：
 *   1. 提高到 64×64 栅格，保留更多轮廓细节；
 *   2. 粗筛后做 ±6 格平移对齐（位运算实现，消除 bbox 居中错位）；
 *   3. 对 top 候选再做多档缩放 + 平移的精细 IoU；
 *   4. 输出新旧分数对比，供逐主题目检。
 *
 * Run: npx tsx scripts/match-refine.ts [prefix] [groupFilter]
 *   prefix 省略或 'all' 表示四批全跑。
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { PIECE_COLORS, PIECE_ID_TO_TYPE } from '../src/engine/pieces'
import {
  boundsOfPieces,
  centerLayout,
  cleanFloat,
  getTargetSilhouette,
  roundTo,
} from '../src/engine/geometry'
import { CANVAS } from '../src/engine/types'
import { figureFromVertices } from './figure-kit'
import { getPiecePolygon } from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'

const root = path.resolve('.')
const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf-8'))
const SIL = [203, 100, 65]
const G = 64
const WORDS = G * G / 32 // 128
const WORDS_PER_ROW = G / 32 // 2

function normalizePieces(raw: PiecePlacement[]): PiecePlacement[] {
  const cleaned = raw.map((p) => ({
    ...p, id: p.id, type: PIECE_ID_TO_TYPE[p.id], x: roundTo(p.x, 0.5), y: roundTo(p.y, 0.5),
    rotation: ((p.rotation % 360) + 360) % 360, color: PIECE_COLORS[p.id], scale: undefined,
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
      let x = v.x, y = v.y
      for (let i = 0; i < k; i++) {
        const nx = cx - (y - cy)
        const ny = cy + (x - cx)
        x = nx; y = ny
      }
      if (flip) x = 2 * cx - x
      return [roundTo(x, 0.5), roundTo(y, 0.5)] as [number, number]
    }),
  )
  return figureFromVertices({ title: 'matched', chapter: 'animals', pieces: moved }).pieces
}

function popcount(v: number): number {
  v = v - ((v >>> 1) & 0x55555555)
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333)
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
}
function toWords(mask: Uint8Array): Uint32Array {
  const out = new Uint32Array(WORDS)
  for (let i = 0; i < mask.length; i++) if (mask[i]) out[i >>> 5] |= 1 << (i & 31)
  return out
}
function iouWords(a: Uint32Array, b: Uint32Array, bitsA: number, bitsB: number): number {
  let inter = 0
  for (let i = 0; i < WORDS; i++) inter += popcount(a[i] & b[i])
  return inter / (bitsA + bitsB - inter)
}
function bitCount(mask: Uint8Array): number {
  let n = 0
  for (let i = 0; i < mask.length; i++) n += mask[i]
  return n
}
function wordsBitCount(w: Uint32Array): number {
  let n = 0
  for (let i = 0; i < WORDS; i++) n += popcount(w[i])
  return n
}
/** 水平平移一行的 64 bit（lo=低32位, hi=高32位）。dx>0 向右。 */
function shiftRow(lo: number, hi: number, dx: number): [number, number] {
  if (dx === 0) return [lo, hi]
  if (dx > 0) {
    if (dx >= 64) return [0, 0]
    if (dx < 32) return [(lo >>> dx) | (hi << (32 - dx)) >>> 0, hi >>> dx]
    return [hi >>> (dx - 32), 0]
  }
  const s = -dx
  if (s >= 64) return [0, 0]
  if (s < 32) return [(lo << s) >>> 0, ((hi << s) | (lo >>> (32 - s))) >>> 0]
  return [0, (lo << (s - 32)) >>> 0]
}
/** 对 64×64 位图按 (dx, dy) 平移，返回 words 与 bit 数。 */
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
function polygonMask(pieces: PiecePlacement[], scale = 1, dx = 0, dy = 0): Uint8Array {
  const polys = getTargetSilhouette(pieces).flatMap((poly) => poly)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const poly of polys) for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
  const w = x1 - x0, h = y1 - y0
  const out = new Uint8Array(G * G)
  const scale0 = Math.min(G / w, G / h) * scale
  const nw = Math.max(1, Math.round(w * scale0)), nh = Math.max(1, Math.round(h * scale0))
  const ox = Math.round((G - nw) / 2 + dx), oy = Math.round((G - nh) / 2 + dy)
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
    if (gy < 0 || gy >= G) continue
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const sx = ((xs[k] - x0) / w) * nw + ox
      const ex = ((xs[k + 1] - x0) / w) * nw + ox
      const a = Math.max(0, Math.ceil(sx - 0.5)), b = Math.min(G - 1, Math.floor(ex - 0.5))
      for (let gx = a; gx <= b; gx++) out[gy * G + gx] = 1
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
async function extractComponents(file: string): Promise<Component[]> {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true })
  const w = info.width!, h = info.height!
  const isSil = new Uint8Array(w * h)
  for (let i = 0, p = 0; i < data.length; i += info.channels, p++) {
    if (data[i] === SIL[0] && data[i + 1] === SIL[1] && data[i + 2] === SIL[2]) isSil[p] = 1
  }
  const seen = new Uint8Array(w * h)
  const out: Component[] = []
  const stack: number[] = []
  for (let p = 0; p < w * h; p++) {
    if (!isSil[p] || seen[p]) continue
    stack.length = 0; stack.push(p); seen[p] = 1
    let x0 = w, y0 = h, x1 = -1, y1 = -1, area = 0
    while (stack.length) {
      const q = stack.pop()!
      const x = q % w, y = (q / w) | 0
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); area++
      const nb = [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, y > 0 ? q - w : -1, y < h - 1 ? q + w : -1]
      for (const n of nb) if (n >= 0 && isSil[n] && !seen[n]) { seen[n] = 1; stack.push(n) }
    }
    if (area < 300) continue
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1
    const mask = new Uint8Array(cw * ch)
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (isSil[y * w + x]) mask[(y - y0) * cw + (x - x0)] = 1
    out.push({ x0, y0, x1, y1, area, mask })
  }
  return out
}

const FILES: Record<string, [string, string][]> = {
  geometry: [
    ['geo-1', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-23T03-10-26-195Z-4c8850ed.png'],
    ['geo-2', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-23T03-10-26-198Z-0bc135de.png'],
    ['geo-3', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-23T03-10-26-199Z-3618df5c.png'],
  ],
  people: [
    ['people-1', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-11-12-688Z-4a096f98.png'],
    ['people-2', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-11-12-692Z-0067cb3c.png'],
    ['people-3', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-11-12-696Z-721c750b.png'],
  ],
  building: [
    ['building-1', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-38-01-662Z-077ef007.png'],
    ['building-2', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-38-01-666Z-447d4bc8.png'],
  ],
  transport: [
    ['boat-1', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-18-52-689Z-8055cc66.png'],
    ['boat-2', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-18-52-691Z-1fcc7591.png'],
  ],
  screenshot: [
    ['general-1', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-102Z-77bf6948.png'],
    ['general-2', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-106Z-961c2dc0.png'],
    ['fish', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-107Z-5f0b66b9.png'],
    ['cat', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-109Z-9bfa889d.png'],
    ['dog', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-110Z-0a29a61e.png'],
  ],
}

interface Variant { index: number; transform: number; words: Uint32Array; bits: number; pieces: PiecePlacement[] }

async function main() {
  const arg = process.argv[2] ?? 'all'
  const groupFilter = process.argv[3]
  const prefixes = arg === 'all' ? ['screenshot', 'people', 'transport', 'building'] : [arg]
  const pool = (readJson('scripts/screenshot-pool-cache.json') as PiecePlacement[][]).map(normalizePieces)
  console.log('pool', pool.length)

  // 预计算所有 8 变换的 64×64 基础 mask
  const variants: Variant[] = []
  for (let i = 0; i < pool.length; i++) {
    for (let t = 0; t < 8; t++) {
      const pieces = transformPieces(pool[i], t)
      const mask = polygonMask(pieces)
      variants.push({ index: i, transform: t, words: toWords(mask), bits: bitCount(mask), pieces })
    }
  }
  console.log('variants', variants.length)

  const OFFS = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6]
  const SCALES = [1, 0.94, 1.06, 0.88, 1.12, 0.82, 1.18]
  const COARSE_TOP = 250
  const FINE_TOP = 40

  for (const prefix of prefixes) {
    const oldPath = path.join(root, `scripts/${prefix}-matches.json`)
    const oldMatches = fs.existsSync(oldPath)
      ? (readJson(`scripts/${prefix}-matches.json`) as { group: string; n: number; score: number }[])
      : []
    const oldScore = new Map(oldMatches.map((m) => [`${m.group}#${m.n}`, m.score]))
    const results: { group: string; n: number; index: number; transform: number; scale: number; dx: number; dy: number; score: number; oldScore: number; pieces: PiecePlacement[]; bbox: [number, number, number, number] }[] = []

    for (const [group, file] of FILES[prefix]) {
      if (groupFilter && group !== groupFilter) continue
      const comps = await extractComponents(file)
      comps.forEach((comp, n) => {
        const src = componentMask(comp.x1 - comp.x0 + 1, comp.y1 - comp.y0 + 1, comp.mask)
        const srcWords = toWords(src)
        const srcBits = bitCount(src)

        // 阶段1：粗筛（居中对齐，全池）
        const scored = variants.map((v) => ({ v, sc: iouWords(srcWords, v.words, srcBits, v.bits) }))
        scored.sort((a, b) => b.sc - a.sc)
        const coarse = scored.slice(0, COARSE_TOP)

        // 阶段2：位运算平移对齐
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

        // 阶段3：缩放 + 平移精细搜索
        for (const item of shifted.slice(0, FINE_TOP)) {
          for (const s of SCALES) {
            if (s === 1) continue
            const base = toWords(polygonMask(item.v.pieces, s))
            for (const dx of OFFS) for (const dy of OFFS) {
              const { words, bits } = shiftWords(base, dx, dy)
              const sc = iouWords(srcWords, words, srcBits, bits)
              if (sc > bestScore) { bestScore = sc; best = item.v; bestScale = s; bestDx = dx; bestDy = dy }
            }
          }
        }
        results.push({
          group, n, index: best.index, transform: best.transform, scale: bestScale, dx: bestDx, dy: bestDy,
          score: bestScore, oldScore: oldScore.get(`${group}#${n}`) ?? 0,
          pieces: transformPieces(pool[best.index], best.transform),
          bbox: [comp.x0, comp.y0, comp.x1, comp.y1],
        })
      })
      const cur = results.filter((r) => r.group === group)
      console.log(`  ${prefix}/${group}: n=${cur.length} mean ${(cur.reduce((a, b) => a + b.score, 0) / cur.length).toFixed(3)} (was ${(cur.reduce((a, b) => a + b.oldScore, 0) / cur.length).toFixed(3)}) low<0.55: ${cur.filter(r => r.score < 0.55).length}`)
    }
    if (!groupFilter) {
      fs.writeFileSync(path.join(root, `scripts/${prefix}-matches-refined.json`), JSON.stringify(results.map(({ group, n, index, transform, scale, dx, dy, score, oldScore, bbox }) => ({ group, n, index, transform, scale, dx, dy, score, oldScore, bbox })), null, 2))
      fs.writeFileSync(path.join(root, `scripts/${prefix}-matched-pieces-refined.json`), JSON.stringify(results.map(({ group, n, index, transform, score, pieces }) => ({ group, n, index, transform, score, pieces })), null, 2))
    }
    console.log(`== ${prefix} total mean ${(results.reduce((a, b) => a + b.score, 0) / results.length).toFixed(3)} (was ${(results.reduce((a, b) => a + b.oldScore, 0) / results.length).toFixed(3)})`)
  }
}

main()
