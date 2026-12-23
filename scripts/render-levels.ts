import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { LEVELS } from '../src/data/levels.generated'
import {
  fitLayout,
  getPiecePolygon,
  multiPolygonToPath,
  pointsToSvg,
  unionPieces,
} from '../src/engine/geometry'

const start = Number(process.argv[2] ?? 0)
const count = Number(process.argv[3] ?? 50)
const cols = 5
const rows = Math.ceil(count / cols)
const cellW = 250
const cellH = 190
const parts: string[] = []
for (let i = 0; i < count && start + i < LEVELS.length; i++) {
  const level = LEVELS[start + i]
  const ox = (i % cols) * cellW
  const oy = Math.floor(i / cols) * cellH
  parts.push(`<rect x="${ox + 5}" y="${oy + 5}" width="${cellW - 10}" height="${cellH - 10}" rx="16" fill="#FBFAF7" stroke="#ECEAE4"/>`)
  parts.push(`<text x="${ox + 16}" y="${oy + 26}" font-family="Microsoft YaHei, sans-serif" font-size="14" font-weight="700" fill="#20242E">${level.index}. ${level.title}</text>`)
  parts.push(`<text x="${ox + 16}" y="${oy + 44}" font-family="Arial, sans-serif" font-size="11" fill="#9AA0AD">${level.id} · ${level.chapterId}</text>`)
  const sil = fitLayout(level.solution, ox + 72, oy + 116, 112, 112)
  parts.push(`<path d="${multiPolygonToPath(unionPieces(sil))}" fill="#20242E" fill-rule="evenodd"/>`)
  const col = fitLayout(level.solution, ox + 186, oy + 116, 104, 112)
  for (const p of col) {
    parts.push(`<polygon points="${pointsToSvg(getPiecePolygon(p))}" fill="${p.color}" stroke="#FBFAF7" stroke-width="1.3" stroke-linejoin="round"/>`)
  }
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cellW}" height="${rows * cellH}" viewBox="0 0 ${cols * cellW} ${rows * cellH}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('\n')}</svg>`
const outDir = path.resolve('scripts/sheets')
fs.mkdirSync(outDir, { recursive: true })
const outFile = path.join(outDir, `levels-${start}.png`)
await sharp(Buffer.from(svg)).png().toFile(outFile)
console.log('wrote', outFile)
