import fs from 'node:fs'
import sharp from 'sharp'
import { getTargetSilhouette } from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'

const GRID = 32
const SIL = [203, 100, 65]
const prefix = process.argv[2] ?? 'transport'
const group = process.argv[3] ?? 'boat-1'
const n = Number(process.argv[4] ?? 0)
const fileMap: Record<string, string> = {
  'boat-1': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-18-52-689Z-8055cc66.png',
  'boat-2': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-18-52-691Z-1fcc7591.png',
  'people-1': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-11-12-688Z-4a096f98.png',
  'fish': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-107Z-5f0b66b9.png',
}
const matches = JSON.parse(fs.readFileSync(`scripts/${prefix}-matches.json`, 'utf-8')) as { group: string; n: number; bbox: [number, number, number, number]; score: number }[]
const piecesFile = JSON.parse(fs.readFileSync(`scripts/${prefix}-matched-pieces.json`, 'utf-8')) as { group: string; n: number; pieces: PiecePlacement[] }[]
const m = matches.find((x) => x.group === group && x.n === n)!
const p = piecesFile.find((x) => x.group === group && x.n === n)!
const [x0, y0, x1, y1] = m.bbox
const w = x1 - x0 + 1, h = y1 - y0 + 1

function inside(x: number, y: number, poly: [number, number][]): boolean {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}
function fitMask(w0: number, h0: number, sample: (x: number, y: number) => boolean): Uint8Array {
  const out = new Uint8Array(GRID * GRID)
  const scale = Math.min(GRID / w0, GRID / h0)
  const nw = Math.max(1, Math.round(w0 * scale)), nh = Math.max(1, Math.round(h0 * scale))
  const ox = Math.floor((GRID - nw) / 2), oy = Math.floor((GRID - nh) / 2)
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    if (sample(Math.min(w0 - 1, Math.floor((x / nw) * w0)), Math.min(h0 - 1, Math.floor((y / nh) * h0)))) out[(oy + y) * GRID + ox + x] = 1
  }
  return out
}
const { data, info } = await sharp(fileMap[group]).raw().toBuffer({ resolveWithObject: true })
const srcMask = fitMask(w, h, (sx, sy) => {
  const px = x0 + sx, py = y0 + sy
  const i = (py * info.width + px) * info.channels
  return data[i] === SIL[0] && data[i + 1] === SIL[1] && data[i + 2] === SIL[2]
})
const polys = getTargetSilhouette(p.pieces).flatMap((poly) => poly)
let gx0 = Infinity, gy0 = Infinity, gx1 = -Infinity, gy1 = -Infinity
for (const poly of polys) for (const [x, y] of poly) { gx0 = Math.min(gx0, x); gy0 = Math.min(gy0, y); gx1 = Math.max(gx1, x); gy1 = Math.max(gy1, y) }
const gw = gx1 - gx0, gh = gy1 - gy0
const genMask = new Uint8Array(GRID * GRID)
{
  const scale = Math.min(GRID / gw, GRID / gh)
  const nw = Math.max(1, Math.round(gw * scale)), nh = Math.max(1, Math.round(gh * scale))
  const ox = Math.floor((GRID - nw) / 2), oy = Math.floor((GRID - nh) / 2)
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const px = gx0 + ((x + 0.5) / nw) * gw
    const py = gy0 + ((y + 0.5) / nh) * gh
    if (polys.some((poly) => inside(px, py, poly))) genMask[(oy + y) * GRID + ox + x] = 1
  }
}
let inter = 0, union = 0
for (let i = 0; i < srcMask.length; i++) { if (srcMask[i] && genMask[i]) inter++; if (srcMask[i] || genMask[i]) union++ }
console.log(group, n, 'recorded', m.score.toFixed(3), 'recomputed', (inter / union).toFixed(3), 'bbox', m.bbox, 'gen bbox', [gx0, gy0, gx1, gy1])
