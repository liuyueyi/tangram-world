/**
 * match-screenshot.ts — 从用户提供的经典七巧板剪影截图中提取每个剪影，
 * 在合法布局池中检索最相似的七巧板布局，供人工目检后集成。
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { PIECE_COLORS, PIECE_ID_TO_TYPE, STANDARD_PIECES } from '../src/engine/pieces'
import {
  boundsOfPieces,
  centerLayout,
  cleanFloat,
  getOverlapInfo,
  getTargetSilhouette,
  multiPolygonArea,
  roundTo,
} from '../src/engine/geometry'
import { CANVAS, TARGET_MAX_SIZE } from '../src/engine/types'
import { figureFromVertices } from './figure-kit'
import { getPiecePolygon } from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'

const root = path.resolve('.')
const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf-8'))
const SIL = [203, 100, 65]
const GRID = 32
const WORDS = GRID * GRID / 32

function normalizePieces(raw: PiecePlacement[]): PiecePlacement[] {
  const cleaned = raw.map((p) => ({
    ...p, id: p.id, type: PIECE_ID_TO_TYPE[p.id], x: roundTo(p.x, 0.5), y: roundTo(p.y, 0.5),
    rotation: ((p.rotation % 360) + 360) % 360, color: PIECE_COLORS[p.id], scale: undefined,
  }))
  return centerLayout(cleaned, CANVAS.targetCenterX, CANVAS.targetCenterY, 0.5).map((p) => ({ ...p, x: cleanFloat(p.x), y: cleanFloat(p.y) }))
}
function silhouetteKey(pieces: PiecePlacement[]): string {
  const target = getTargetSilhouette(pieces)
  const b = boundsOfPieces(pieces)
  return target.flatMap((poly) => poly.map((ring) => ring.map(([x, y]) => `${roundTo(x - b.minX, 0.02)},${roundTo(y - b.minY, 0.02)}`).join(';'))).sort().join('|')
}
function valid(pieces: PiecePlacement[]): boolean {
  if (pieces.length !== 7) return false
  if (pieces.map((p) => p.id).sort().join(',') !== STANDARD_PIECES.map((s) => s.id).sort().join(',')) return false
  if (getOverlapInfo(pieces).total > 1e-4) return false
  if (Math.abs(multiPolygonArea(getTargetSilhouette(pieces)) - 16) > 1e-3) return false
  const b = boundsOfPieces(pieces)
  if (b.width > TARGET_MAX_SIZE.width || b.height > TARGET_MAX_SIZE.height) return false
  return b.minX >= 1 && b.maxX <= CANVAS.width - 1 && b.minY >= 0.25 && b.maxY <= CANVAS.trayTop - 0.2
}
function loadPool(): PiecePlacement[][] {
  const files = ['scripts/layouts.json']
  for (const f of fs.readdirSync(path.join(root, 'scripts/seed-out'))) if (f.endsWith('.json')) files.push(`scripts/seed-out/${f}`)
  const pool: PiecePlacement[][] = []
  const seen = new Set<string>()
  for (const rel of files) {
    const raw = readJson(rel)
    const list: PiecePlacement[][] = Array.isArray(raw) && raw[0] && (raw[0] as { pieces?: PiecePlacement[] }).pieces
      ? (raw as { pieces: PiecePlacement[] }[]).map((x) => x.pieces) : (raw as PiecePlacement[][])
    for (const candidate of list) {
      if (!Array.isArray(candidate) || candidate.length !== 7) continue
      const pieces = normalizePieces(candidate)
      if (!valid(pieces)) continue
      const key = silhouetteKey(pieces)
      if (seen.has(key)) continue
      seen.add(key); pool.push(pieces)
    }
  }
  return pool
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

function inside(x: number, y: number, poly: [number, number][]): boolean {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}
function fit(src: Uint8Array, w: number, h: number, sampler: (x: number, y: number) => number): Uint8Array {
  void src
  const out = new Uint8Array(GRID * GRID)
  const scale = Math.min(GRID / w, GRID / h)
  const nw = Math.max(1, Math.round(w * scale)), nh = Math.max(1, Math.round(h * scale))
  const ox = Math.floor((GRID - nw) / 2), oy = Math.floor((GRID - nh) / 2)
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    if (sampler(Math.min(w - 1, Math.floor((x / nw) * w)), Math.min(h - 1, Math.floor((y / nh) * h)))) out[(oy + y) * GRID + ox + x] = 1
  }
  return out
}
function normalizeMask(comp: Component): Uint8Array {
  return fit(comp.mask, comp.x1 - comp.x0 + 1, comp.y1 - comp.y0 + 1, (x, y) => comp.mask[y * (comp.x1 - comp.x0 + 1) + x])
}
function polygonMask(pieces: PiecePlacement[]): Uint8Array {
  const polys = getTargetSilhouette(pieces).flatMap((poly) => poly)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const poly of polys) for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
  const w = x1 - x0, h = y1 - y0
  const out = new Uint8Array(GRID * GRID)
  const scale = Math.min(GRID / w, GRID / h)
  const nw = Math.max(1, Math.round(w * scale)), nh = Math.max(1, Math.round(h * scale))
  const ox = Math.floor((GRID - nw) / 2), oy = Math.floor((GRID - nh) / 2)
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const px = x0 + ((x + 0.5) / nw) * w, py = y0 + ((y + 0.5) / nh) * h
    if (polys.some((poly) => inside(px, py, poly))) out[(oy + y) * GRID + ox + x] = 1
  }
  return out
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
function transforms(mask: Uint8Array): Uint8Array[] {
  const outs: Uint8Array[] = []
  const flip = (m: Uint8Array) => { const o = new Uint8Array(m.length); for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) o[y * GRID + x] = m[y * GRID + (GRID - 1 - x)]; return o }
  const rot = (m: Uint8Array) => { const o = new Uint8Array(m.length); for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) o[y * GRID + x] = m[(GRID - 1 - x) * GRID + y]; return o }
  let a = mask
  for (let i = 0; i < 4; i++) { outs.push(a); outs.push(flip(a)); a = rot(a) }
  return outs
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

async function main() {
  const prefix = process.argv[2] ?? 'screenshot'
  const files: [string, string][] = prefix === 'people'
    ? [
        ['people-1', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-11-12-688Z-4a096f98.png'],
        ['people-2', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-11-12-692Z-0067cb3c.png'],
        ['people-3', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-11-12-696Z-721c750b.png'],
      ]
    : prefix === 'building'
    ? [
        ['building-1', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-38-01-662Z-077ef007.png'],
        ['building-2', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-38-01-666Z-447d4bc8.png'],
      ]
    : prefix === 'transport'
    ? [
        ['boat-1', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-18-52-689Z-8055cc66.png'],
        ['boat-2', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-18-52-691Z-1fcc7591.png'],
      ]
    : [
        ['general-1', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-102Z-77bf6948.png'],
        ['general-2', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-106Z-961c2dc0.png'],
        ['fish', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-107Z-5f0b66b9.png'],
        ['cat', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-109Z-9bfa889d.png'],
        ['dog', 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-110Z-0a29a61e.png'],
      ]
  const pool = loadPool()
  fs.writeFileSync(path.join(root, `scripts/${prefix}-pool-cache.json`), JSON.stringify(pool, null, 2))
  const poolVariants = pool.map((p) =>
    Array.from({ length: 8 }, (_, t) => {
      const mask = polygonMask(transformPieces(p, t))
      return { words: toWords(mask), bits: bitCount(mask) }
    }),
  )
  const results: { group: string; n: number; index: number; transform: number; score: number; pieces: PiecePlacement[]; bbox: [number, number, number, number] }[] = []

  for (const [group, file] of files) {
    const comps = await extractComponents(file)
    console.log(group, 'components', comps.length)
    comps.forEach((comp, n) => {
      const src = normalizeMask(comp)
      const srcWords = toWords(src)
      const srcBits = bitCount(src)
      let best = -1, bestT = 0, bestScore = 0
      for (let i = 0; i < pool.length; i++) {
        for (let t = 0; t < poolVariants[i].length; t++) {
          const v = poolVariants[i][t]
          const sc = iouWords(srcWords, v.words, srcBits, v.bits)
          if (sc > bestScore) { bestScore = sc; best = i; bestT = t }
        }
      }
      results.push({
        group, n, index: best, transform: bestT, score: bestScore,
        pieces: transformPieces(pool[best], bestT),
        bbox: [comp.x0, comp.y0, comp.x1, comp.y1],
      })
    })
  }
  results.sort((a, b) => a.group.localeCompare(b.group) || a.n - b.n)
  fs.writeFileSync(path.join(root, `scripts/${prefix}-matches.json`), JSON.stringify(results.map(({ group, n, index, transform, score, bbox }) => ({ group, n, index, transform, score, bbox })), null, 2))
  fs.writeFileSync(path.join(root, `scripts/${prefix}-matched-pieces.json`), JSON.stringify(results.map(({ group, n, index, transform, score, pieces }) => ({ group, n, index, transform, score, pieces })), null, 2))
  console.log('mean score', (results.reduce((a, b) => a + b.score, 0) / results.length).toFixed(3))
  console.log('low matches', results.filter((r) => r.score < 0.55).map((r) => `${r.group}#${r.n}:${r.score.toFixed(2)}`).join(' '))
}
main()
