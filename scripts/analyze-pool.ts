import fs from 'node:fs'
import path from 'node:path'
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
import type { PieceId, PiecePlacement } from '../src/engine/types'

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

function silhouetteKey(pieces: PiecePlacement[]): string {
  const target = getTargetSilhouette(pieces)
  const b = boundsOfPieces(pieces)
  return target
    .flatMap((poly) => poly.map((ring) => ring.map(([x, y]) => `${roundTo(x - b.minX, 0.01)},${roundTo(y - b.minY, 0.01)}`).join(';')))
    .sort()
    .join('|')
}

function check(raw: PiecePlacement[]): { ok: boolean; reason?: string; key?: string; w?: number; h?: number } {
  if (!raw || raw.length !== 7) return { ok: false, reason: 'pieces' }
  const solution = normalizePieces(raw)
  const ids = solution.map((p) => p.id).sort().join(',')
  if (ids !== STANDARD_PIECES.map((s) => s.id).sort().join(',')) return { ok: false, reason: 'ids' }
  const overlap = getOverlapInfo(solution)
  if (overlap.total > 1e-4) return { ok: false, reason: 'overlap' }
  const area = multiPolygonArea(getTargetSilhouette(solution))
  if (Math.abs(area - 16) > 1e-3) return { ok: false, reason: 'area' }
  const b = boundsOfPieces(solution)
  if (b.width > TARGET_MAX_SIZE.width || b.height > TARGET_MAX_SIZE.height) return { ok: false, reason: `size ${b.width}x${b.height}` }
  if (b.minX < 1 || b.maxX > CANVAS.width - 1 || b.minY < 0.25 || b.maxY > CANVAS.trayTop - 0.2) return { ok: false, reason: 'zone' }
  return { ok: true, key: silhouetteKey(solution), w: b.width, h: b.height }
}

const globalKeys = new Set<string>()
const report: Record<string, { total: number; ok: number; unique: number; dup: number; invalid: Record<string, number> }> = {}

function analyze(name: string, layouts: PiecePlacement[][], maxW = 99, maxH = 99) {
  const r = { total: layouts.length, ok: 0, unique: 0, dup: 0, invalid: {} as Record<string, number> }
  for (const raw of layouts) {
    const res = check(raw)
    if (!res.ok) {
      const k = (res.reason ?? 'unknown').split(' ')[0]
      r.invalid[k] = (r.invalid[k] ?? 0) + 1
      continue
    }
    if ((res.w ?? 0) > maxW || (res.h ?? 0) > maxH) {
      r.invalid.tooTall = (r.invalid.tooTall ?? 0) + 1
      continue
    }
    r.ok++
    if (globalKeys.has(res.key!)) r.dup++
    else {
      globalKeys.add(res.key!)
      r.unique++
    }
  }
  report[name] = r
}

const seedDir = path.join(root, 'scripts/seed-out')
const seedNames = fs.readdirSync(seedDir).filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', '')).sort()
for (const name of seedNames) {
  const layouts = readJson(`scripts/seed-out/${name}.json`) as PiecePlacement[][]
  analyze(`seed:${name}`, layouts)
}
const lib = readJson('scripts/layouts.json') as { pieces: PiecePlacement[] }[]
analyze('layouts.json', lib.map((l) => l.pieces))

console.log(JSON.stringify(report, null, 1))
console.log('global unique keys:', globalKeys.size)

// size stats for layouts.json
const dims = lib.map((l) => boundsOfPieces(normalizePieces(l.pieces))).filter((b) => b.width > 0)
const overW = dims.filter((b) => b.width > TARGET_MAX_SIZE.width || b.height > TARGET_MAX_SIZE.height).length
console.log('layouts.json dims: total', dims.length, 'over max', overW, 'maxW', Math.max(...dims.map((b) => b.width)).toFixed(1), 'maxH', Math.max(...dims.map((b) => b.height)).toFixed(1))
