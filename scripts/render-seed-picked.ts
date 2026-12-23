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
import type { PiecePlacement } from '../src/engine/types'

const file = process.argv[2]
const ids = process.argv.slice(3).map(Number)
const layouts = JSON.parse(fs.readFileSync(path.resolve(file), 'utf-8')) as PiecePlacement[][]
const cols = Math.min(4, ids.length)
const rows = Math.ceil(ids.length / cols)
const cellW = 300
const cellH = 200
const parts: string[] = []
ids.forEach((idx, i) => {
  const layout = layouts[idx]
  if (!layout) return
  const ox = (i % cols) * cellW
  const oy = Math.floor(i / cols) * cellH
  parts.push(`<rect x="${ox + 4}" y="${oy + 4}" width="${cellW - 8}" height="${cellH - 8}" rx="16" fill="#FBFAF7" stroke="#ECEAE4"/>`)
  parts.push(`<text x="${ox + 16}" y="${oy + 28}" font-family="Arial" font-size="16" font-weight="700" fill="#8A8F9C">#${idx}</text>`)
  const sil = fitLayout(layout, ox + 80, oy + 110, 116, 124)
  parts.push(`<path d="${multiPolygonToPath(unionPieces(sil))}" fill="#20242E" fill-rule="evenodd"/>`)
  const col = fitLayout(layout, ox + 216, oy + 110, 116, 124)
  for (const p of col) {
    parts.push(`<polygon points="${pointsToSvg(getPiecePolygon(p))}" fill="${p.color}" stroke="#FBFAF7" stroke-width="1.5" stroke-linejoin="round"/>`)
  }
})
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cellW}" height="${rows * cellH}" viewBox="0 0 ${cols * cellW} ${rows * cellH}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('\n')}</svg>`
const outDir = path.resolve('scripts/sheets')
fs.mkdirSync(outDir, { recursive: true })
const base = path.basename(file, '.json')
const outFile = path.join(outDir, `${base}-picked.png`)
await sharp(Buffer.from(svg)).png().toFile(outFile)
console.log('wrote', outFile)
