import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import {
  fitLayout,
  getPiecePolygon,
  multiPolygonToPath,
  pointsToSvg,
  unionPieces,
} from '../src/engine/geometry'
import type { PieceId, PiecePlacement, PieceType } from '../src/engine/types'
import { growLayouts } from './growth'

function P(id: PieceId, type: PieceType, x: number, y: number, rotation = 0, flipped = false): PiecePlacement {
  return { id, type, x, y, rotation, flipped, color: '#000' }
}

export const SEEDS: Record<string, { pieces: PiecePlacement[]; maxW?: number; maxH?: number; maxResults?: number; shuffle?: number }> = {
  catHead: {
    pieces: [
      P('Q1', 'square', 4, 4),
      P('S1', 'small_triangle', 3, 3, 0),
      P('S2', 'small_triangle', 5, 3, 0),
    ],
    maxW: 11,
    maxH: 10,
    maxResults: 72,
    shuffle: 2.2,
  },
  houseSeed: {
    pieces: [P('L1', 'large_triangle', 4, 4, 180), P('L2', 'large_triangle', 4, 4, 0)],
    maxW: 10,
    maxH: 10,
    maxResults: 72,
    shuffle: 2.0,
  },

  fishSeed: {
    pieces: [P('L1', 'large_triangle', 4, 4, 270), P('L2', 'large_triangle', 4, 4, 90)],
    maxW: 12,
    maxH: 7.5,
    maxResults: 72,
    shuffle: 2.2,
  },
  rocketSeed: {
    pieces: [P('L1', 'large_triangle', 4, 4, 180), P('Q1', 'square', 4, 5)],
    maxW: 9,
    maxH: 11,
    maxResults: 72,
    shuffle: 2.2,
  },
  houseSeed2: {
    pieces: [P('L1', 'large_triangle', 4, 4, 180), P('Q1', 'square', 4, 5)],
    maxW: 10,
    maxH: 9,
    maxResults: 72,
    shuffle: 2.0,
  },
  treeSeed: {
    pieces: [P('L1', 'large_triangle', 4, 4, 270), P('L2', 'large_triangle', 4, 4, 90)],
    maxW: 8,
    maxH: 11,
    maxResults: 72,
    shuffle: 2.4,
  },
  swanSeed: {
    pieces: [P('L1', 'large_triangle', 4, 5, 0), P('P1', 'parallelogram', 5.5, 3, 90), P('S1', 'small_triangle', 6, 1.5, 0)],
    maxW: 10,
    maxH: 10,
    maxResults: 72,
    shuffle: 2.2,
  },
  sailSeed: {
    pieces: [P('L1', 'large_triangle', 4, 4, 180), P('P1', 'parallelogram', 4, 5, 0)],
    maxW: 10,
    maxH: 10,
    maxResults: 72,
    shuffle: 2.2,
  },
  personSeed: {
    pieces: [P('Q1', 'square', 4, 2), P('S1', 'small_triangle', 3, 3, 0), P('S2', 'small_triangle', 5, 3, 0)],
    maxW: 8,
    maxH: 11,
    maxResults: 72,
    shuffle: 2.2,
  },

  figureSeed: {
    pieces: [P('Q1', 'square', 4, 2)],
    maxW: 8,
    maxH: 11.5,
    maxResults: 72,
    shuffle: 3.0,
  },
  bodySeed: {
    pieces: [P('Q1', 'square', 4, 2), P('L1', 'large_triangle', 4, 4.5, 180)],
    maxW: 9,
    maxH: 11,
    maxResults: 72,
    shuffle: 2.6,
  },

  personSeed2: {
    pieces: [P('Q1', 'square', 4, 1.5), P('P1', 'parallelogram', 4, 3.5, 90)],
    maxW: 10,
    maxH: 11,
    maxResults: 72,
    shuffle: 2.4,
  },
  personSeed3: {
    pieces: [P('Q1', 'square', 4, 1.5), P('M1', 'medium_triangle', 4, 4, 0)],
    maxW: 10,
    maxH: 11,
    maxResults: 72,
    shuffle: 2.4,
  },
  personSeed4: {
    pieces: [P('Q1', 'square', 4, 1.5), P('L1', 'large_triangle', 4, 5, 180)],
    maxW: 10,
    maxH: 11,
    maxResults: 72,
    shuffle: 2.4,
  },

  towerSeed: {
    pieces: [P('L1', 'large_triangle', 4, 4, 180), P('P1', 'parallelogram', 4, 5.5, 90)],
    maxW: 8.5,
    maxH: 11.5,
    maxResults: 72,
    shuffle: 2.2,
  },
  towerSeed2: {
    pieces: [P('L1', 'large_triangle', 4, 4, 180), P('Q1', 'square', 4, 5.5), P('P1', 'parallelogram', 4, 7, 90)],
    maxW: 8.5,
    maxH: 12,
    maxResults: 72,
    shuffle: 2.0,
  },
}

const name = process.argv[2] ?? 'catHead'
const seed = SEEDS[name]
if (!seed) throw new Error('unknown seed ' + name)
const layouts = growLayouts(seed.pieces, seed)
console.log(name, 'layouts:', layouts.length)
const outDir = path.resolve('scripts/seed-out')
fs.mkdirSync(outDir, { recursive: true })
fs.writeFileSync(path.join(outDir, `${name}.json`), JSON.stringify(layouts, null, 2))

if (!layouts.length) { console.log('no layouts'); process.exit(0) }
const cols = 8
const rows = Math.ceil(layouts.length / cols)
const cellW = 220
const cellH = 150
const parts: string[] = []
layouts.forEach((layout, i) => {
  const ox = (i % cols) * cellW
  const oy = Math.floor(i / cols) * cellH
  parts.push(`<rect x="${ox + 3}" y="${oy + 3}" width="${cellW - 6}" height="${cellH - 6}" rx="14" fill="#FBFAF7" stroke="#ECEAE4"/>`)
  parts.push(`<text x="${ox + 12}" y="${oy + 22}" font-family="Arial" font-size="13" font-weight="700" fill="#8A8F9C">${i}</text>`)
  const sil = fitLayout(layout, ox + 60, oy + 86, 86, 92)
  parts.push(`<path d="${multiPolygonToPath(unionPieces(sil))}" fill="#20242E" fill-rule="evenodd"/>`)
  const col = fitLayout(layout, ox + 158, oy + 86, 86, 92)
  for (const p of col) {
    parts.push(`<polygon points="${pointsToSvg(getPiecePolygon(p))}" fill="${p.color}" stroke="#FBFAF7" stroke-width="1.2" stroke-linejoin="round"/>`)
  }
})
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cellW}" height="${rows * cellH}" viewBox="0 0 ${cols * cellW} ${rows * cellH}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('\n')}</svg>`
const outFile = path.join(outDir, `${name}.png`)
await sharp(Buffer.from(svg)).png().toFile(outFile)
console.log('wrote', outFile)
