/**
 * search-by-target.ts — 用目标轮廓在合法布局池中检索相似剪影。
 * 目标只是“搜索条件”，最终是否收录仍由人工目检决定。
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
  multiPolygonToPath,
  unionPieces,
  fitLayout,
} from '../src/engine/geometry'
import { CANVAS, TARGET_MAX_SIZE } from '../src/engine/types'
import type { PiecePlacement } from '../src/engine/types'

const root = path.resolve('.')
const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf-8'))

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
  return centerLayout(cleaned, CANVAS.targetCenterX, CANVAS.targetCenterY, 0.5).map((p) => ({
    ...p,
    x: cleanFloat(p.x),
    y: cleanFloat(p.y),
  }))
}

function valid(pieces: PiecePlacement[]): boolean {
  if (pieces.length !== 7) return false
  const ids = pieces.map((p) => p.id).sort().join(',')
  if (ids !== STANDARD_PIECES.map((s) => s.id).sort().join(',')) return false
  if (getOverlapInfo(pieces).total > 1e-4) return false
  if (Math.abs(multiPolygonArea(getTargetSilhouette(pieces)) - 16) > 1e-3) return false
  const b = boundsOfPieces(pieces)
  if (b.width > TARGET_MAX_SIZE.width || b.height > TARGET_MAX_SIZE.height) return false
  if (b.minX < 1 || b.maxX > CANVAS.width - 1 || b.minY < 0.25 || b.maxY > CANVAS.trayTop - 0.2) return false
  return true
}

function silhouetteKey(pieces: PiecePlacement[]): string {
  const target = getTargetSilhouette(pieces)
  const b = boundsOfPieces(pieces)
  return target
    .flatMap((poly) => poly.map((ring) => ring.map(([x, y]) => `${roundTo(x - b.minX, 0.02)},${roundTo(y - b.minY, 0.02)}`).join(';')))
    .sort()
    .join('|')
}

function loadPool(): PiecePlacement[][] {
  const files: string[] = ['scripts/layouts.json']
  for (const f of fs.readdirSync(path.join(root, 'scripts/seed-out'))) {
    if (f.endsWith('.json')) files.push(`scripts/seed-out/${f}`)
  }
  const pool: PiecePlacement[][] = []
  const seen = new Set<string>()
  for (const rel of files) {
    const raw = readJson(rel)
    const list: PiecePlacement[][] =
      Array.isArray(raw) && raw[0] && (raw[0] as { pieces?: PiecePlacement[] }).pieces
        ? (raw as { pieces: PiecePlacement[] }[]).map((x) => x.pieces)
        : (raw as PiecePlacement[][])
    for (const candidate of list) {
      if (!Array.isArray(candidate) || candidate.length !== 7) continue
      const pieces = normalizePieces(candidate)
      if (!valid(pieces)) continue
      const key = silhouetteKey(pieces)
      if (seen.has(key)) continue
      seen.add(key)
      pool.push(pieces)
    }
  }
  return pool
}

type Poly = [number, number][]
const GRID = 48

function inside(x: number, y: number, poly: Poly): boolean {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

/** 把多边形并集（可含洞）栅格化为 GRID×GRID 布尔图。 */
function raster(target: Poly[], x0: number, y0: number, w: number, h: number): Uint8Array {
  const out = new Uint8Array(GRID * GRID)
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const x = x0 + ((gx + 0.5) / GRID) * w
      const y = y0 + ((gy + 0.5) / GRID) * h
      let hit = false
      for (const poly of target) {
        if (poly.length >= 3 && inside(x, y, poly)) {
          hit = true
          break
        }
      }
      if (hit) out[gy * GRID + gx] = 1
    }
  }
  return out
}

function iou(a: Uint8Array, b: Uint8Array): number {
  let inter = 0
  let union = 0
  for (let i = 0; i < a.length; i++) {
    if (a[i] && b[i]) inter++
    if (a[i] || b[i]) union++
  }
  return union ? inter / union : 0
}

const TARGETS: Record<string, Poly[][]> = {
  boat: [
    [[[0.05, 0.62], [0.95, 0.62], [0.82, 0.82], [0.18, 0.82]]],
    [[[0.35, 0.62], [0.72, 0.62], [0.35, 0.2]]],
  ],
  house: [
    [[[0.12, 0.42], [0.88, 0.42], [0.88, 0.88], [0.12, 0.88]]],
    [[[0.05, 0.42], [0.5, 0.08], [0.95, 0.42]]],
  ],
  person: [
    [[[0.38, 0.05], [0.5, 0.17], [0.62, 0.05], [0.5, -0.07]]],
    [[[0.5, 0.17], [0.75, 0.35], [0.65, 0.6], [0.35, 0.6], [0.25, 0.35]]],
    [[[0.35, 0.6], [0.47, 0.6], [0.43, 0.95], [0.3, 0.95]]],
    [[[0.53, 0.6], [0.65, 0.6], [0.7, 0.95], [0.57, 0.95]]],
  ],
  bird: [
    [[[0.1, 0.5], [0.55, 0.25], [0.78, 0.4], [0.72, 0.62], [0.35, 0.75]]],
    [[[0.72, 0.32], [0.88, 0.4], [0.72, 0.48]]],
    [[[0.75, 0.5], [0.98, 0.68], [0.78, 0.68]]],
    [[[0.62, 0.18], [0.76, 0.24], [0.66, 0.34], [0.52, 0.28]]],
  ],
  dog: [
    [[[0.15, 0.42], [0.72, 0.42], [0.72, 0.66], [0.15, 0.66]]], // 身
    [[[0.7, 0.45], [0.92, 0.32], [0.96, 0.52], [0.72, 0.56]]], // 头
    [[[0.78, 0.34], [0.86, 0.12], [0.94, 0.34]]],               // 耳
    [[[0.15, 0.44], [0.02, 0.2], [0.12, 0.56]]],                 // 尾
    [[[0.2, 0.66], [0.3, 0.66], [0.3, 0.96], [0.2, 0.96]]],     // 后腿
    [[[0.58, 0.66], [0.68, 0.66], [0.68, 0.96], [0.58, 0.96]]], // 前腿
  ],
  fish: [
    [[[0.05, 0.5], [0.35, 0.25], [0.7, 0.25], [0.7, 0.75], [0.35, 0.75]]], // 身
    [[[0.7, 0.5], [0.98, 0.2], [0.98, 0.8]]],                               // 尾
    [[[0.35, 0.25], [0.55, 0.05], [0.6, 0.25]]],                            // 背鳍
  ],
  cat: [
    [[[0.15, 0.42], [0.75, 0.42], [0.75, 0.92], [0.15, 0.92]]], // 身
    [[[0.15, 0.42], [0.22, 0.12], [0.34, 0.42]]],                // 左耳
    [[[0.56, 0.42], [0.68, 0.12], [0.75, 0.42]]],                // 右耳
    [[[0.75, 0.7], [0.98, 0.55], [0.9, 0.92], [0.75, 0.92]]],   // 尾
  ],
}

const targetName = process.argv[2] as keyof typeof TARGETS
const limit = Number(process.argv[3] ?? 60)
const out = process.argv[4] ?? `scripts/sheets/search-${targetName}.png`
if (!TARGETS[targetName]) throw new Error(`unknown target ${targetName}`)

// 目标栅格按自身包围盒归一化
const targetPolys = TARGETS[targetName].flat() as Poly[]
let tx0 = Infinity, ty0 = Infinity, tx1 = -Infinity, ty1 = -Infinity
for (const poly of targetPolys) for (const [x, y] of poly) {
  tx0 = Math.min(tx0, x); ty0 = Math.min(ty0, y); tx1 = Math.max(tx1, x); ty1 = Math.max(ty1, y)
}
const targetMask = raster(targetPolys, tx0, ty0, tx1 - tx0, ty1 - ty0)

const pool = loadPool()
const scored: { index: number; score: number; pieces: PiecePlacement[] }[] = []
pool.forEach((pieces, index) => {
  const target = getTargetSilhouette(pieces)
  const b = boundsOfPieces(pieces)
  const mask = raster(target.flatMap((poly) => poly), b.minX, b.minY, b.width, b.height)
  scored.push({ index, score: iou(targetMask, mask), pieces })
})
scored.sort((a, b) => b.score - a.score)
const picked = scored.slice(0, limit)

const cols = Number(process.argv[5] ?? 6)
const cellW = 190
const cellH = 170
const rows = Math.ceil(picked.length / cols)
const parts: string[] = []
picked.forEach((item, i) => {
  const ox = (i % cols) * cellW
  const oy = Math.floor(i / cols) * cellH
  parts.push(`<rect x="${ox + 4}" y="${oy + 4}" width="${cellW - 8}" height="${cellH - 8}" rx="10" fill="#FBFAF7" stroke="#ECEAE4"/>`)
  parts.push(`<text x="${ox + 10}" y="${oy + 22}" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="#20242E">#${item.index} ${item.score.toFixed(2)}</text>`)
  const sil = fitLayout(item.pieces, ox + cellW / 2, oy + cellH / 2 + 10, 130, 110)
  parts.push(`<path d="${multiPolygonToPath(unionPieces(sil))}" fill="#20242E" fill-rule="evenodd"/>`)
})
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cellW}" height="${rows * cellH}" viewBox="0 0 ${cols * cellW} ${rows * cellH}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('\n')}</svg>`
await sharp(Buffer.from(svg)).png().toFile(path.resolve(root, out))
fs.writeFileSync(path.join(root, `scripts/search-${targetName}.json`), JSON.stringify(picked.map((p) => ({ index: p.index, score: p.score, pieces: p.pieces })), null, 2))
console.log(`${targetName}: top ${picked.length} -> ${out}`)
