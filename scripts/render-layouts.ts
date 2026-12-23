import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import {
  boundsOfPieces,
  fitLayout,
  getPiecePolygon,
  multiPolygonToPath,
  pointsToSvg,
  unionPieces,
} from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'

const layouts = JSON.parse(fs.readFileSync(new URL('./layouts.json', import.meta.url), 'utf-8')) as {
  pieces: PiecePlacement[]
}[]

const start = Number(process.argv[2] ?? 0)
const count = Number(process.argv[3] ?? 480)
const cols = 12
const rows = Math.ceil(Math.min(count, layouts.length - start) / cols)
const cellW = 132
const cellH = 148
const margin = 12

const parts: string[] = []
for (let i = 0; i < count && start + i < layouts.length; i++) {
  const idx = start + i
  const layout = layouts[idx].pieces
  const col = i % cols
  const row = Math.floor(i / cols)
  const ox = col * cellW
  const oy = row * cellH
  const b = boundsOfPieces(layout)
  const scale = Math.min(104 / b.width, 104 / b.height)
  const cx = ox + cellW / 2
  const cy = oy + 16 + 54
  const fitted = fitLayout(layout, cx, cy, b.width * scale, b.height * scale)
  const union = unionPieces(fitted)
  parts.push(
    `<rect x="${ox + 2}" y="${oy + 2}" width="${cellW - 4}" height="${cellH - 4}" rx="12" fill="#F7F6F2" stroke="#ECEAE4"/>`,
  )
  parts.push(`<path d="${multiPolygonToPath(union)}" fill="#20242E" fill-rule="evenodd"/>`)
  parts.push(
    `<text x="${ox + 12}" y="${oy + 22}" font-family="Arial, sans-serif" font-size="14" font-weight="700" fill="#8A8F9C">${idx}</text>`,
  )
  // small colored version at bottom-right? Keep silhouette only for clarity.
  void getPiecePolygon
  void pointsToSvg
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cellW}" height="${rows * cellH}" viewBox="0 0 ${cols * cellW} ${rows * cellH}">
<rect width="100%" height="100%" fill="#ffffff"/>
${parts.join('\n')}
</svg>`

const outDir = path.resolve('scripts/sheets')
fs.mkdirSync(outDir, { recursive: true })
const outFile = path.join(outDir, `sheet-${start}.png`)
await sharp(Buffer.from(svg)).png().toFile(outFile)
console.log('wrote', outFile)
