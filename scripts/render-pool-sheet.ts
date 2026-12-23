/**
 * render-pool-sheet.ts — 从合法七巧板布局池生成带编号的候选图集，供人工挑选“名实相符”的图形。
 *
 * Run: npx tsx scripts/render-pool-sheet.ts [start] [count] [out]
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
  getPiecePolygon,
  getTargetSilhouette,
  multiPolygonArea,
  multiPolygonToPath,
  roundTo,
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

function silhouetteKey(pieces: PiecePlacement[]): string {
  const target = getTargetSilhouette(pieces)
  const b = boundsOfPieces(pieces)
  return target
    .flatMap((poly) =>
      poly.map((ring) =>
        ring.map(([x, y]) => `${roundTo(x - b.minX, 0.02)},${roundTo(y - b.minY, 0.02)}`).join(';'),
      ),
    )
    .sort()
    .join('|')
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

const start = Number(process.argv[2] ?? 0)
const count = Number(process.argv[3] ?? 80)
const out = process.argv[4] ?? 'scripts/sheets/pool-sheet.png'

const items = pool.slice(start, start + count)
const cols = Number(process.argv[5] ?? 8)
const cellW = 190
const cellH = 160
const rows = Math.ceil(items.length / cols)
const parts: string[] = []
items.forEach((pieces, i) => {
  const ox = (i % cols) * cellW
  const oy = Math.floor(i / cols) * cellH
  const n = start + i
  parts.push(`<rect x="${ox + 4}" y="${oy + 4}" width="${cellW - 8}" height="${cellH - 8}" rx="10" fill="#FBFAF7" stroke="#ECEAE4"/>`)
  parts.push(
    `<text x="${ox + 12}" y="${oy + 24}" font-family="Consolas, monospace" font-size="14" font-weight="700" fill="#20242E">#${String(n).padStart(4, '0')}</text>`,
  )
  const sil = fitLayout(pieces, ox + cellW / 2, oy + cellH / 2 + 8, 130, 105)
  parts.push(`<path d="${multiPolygonToPath(unionPieces(sil))}" fill="#20242E" fill-rule="evenodd"/>`)
})
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cellW}" height="${rows * cellH}" viewBox="0 0 ${cols * cellW} ${rows * cellH}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('\n')}</svg>`
await sharp(Buffer.from(svg)).png().toFile(path.resolve(root, out))

fs.writeFileSync(
  path.join(root, `scripts/pool-${start}-${start + count}.json`),
  JSON.stringify(items.map((pieces, i) => ({ index: start + i, pieces })), null, 2),
)
console.log(`pool total ${pool.length}; rendered ${items.length} -> ${out}`)
