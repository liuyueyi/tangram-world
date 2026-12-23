import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { fitLayout, multiPolygonToPath, unionPieces } from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'

const root = path.resolve('.')
const prefix = process.argv[2] ?? 'screenshot'
const matches = JSON.parse(fs.readFileSync(path.join(root, `scripts/${prefix}-matches-refined.json`), 'utf-8')) as {
  group: string; n: number; score: number; oldScore: number
  bbox: [number, number, number, number]
}[]
const matchedPieces = JSON.parse(fs.readFileSync(path.join(root, `scripts/${prefix}-matched-pieces-refined.json`), 'utf-8')) as {
  group: string; n: number; pieces: PiecePlacement[]
}[]
const files: Record<string, string> = prefix === 'geometry'
  ? {
      'geo-1': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-23T03-10-26-195Z-4c8850ed.png',
      'geo-2': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-23T03-10-26-198Z-0bc135de.png',
      'geo-3': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-23T03-10-26-199Z-3618df5c.png',
    }
  : prefix === 'people'
  ? {
      'people-1': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-11-12-688Z-4a096f98.png',
      'people-2': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-11-12-692Z-0067cb3c.png',
      'people-3': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-11-12-696Z-721c750b.png',
    }
  : prefix === 'building'
  ? {
      'building-1': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-38-01-662Z-077ef007.png',
      'building-2': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-38-01-666Z-447d4bc8.png',
    }
  : prefix === 'transport'
  ? {
      'boat-1': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-18-52-689Z-8055cc66.png',
      'boat-2': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T11-18-52-691Z-1fcc7591.png',
    }
  : {
      'general-1': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-102Z-77bf6948.png',
      'general-2': 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-106Z-961c2dc0.png',
      fish: 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-107Z-5f0b66b9.png',
      cat: 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-109Z-9bfa889d.png',
      dog: 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-22T10-58-06-110Z-0a29a61e.png',
    }
const pieceMap = new Map(matchedPieces.map((m) => [`${m.group}#${m.n}`, m.pieces]))

const cols = 6
const cellW = 230
const cellH = 160
for (const group of Object.keys(files)) {
  const items = matches.filter((m) => m.group === group)
  const rows = Math.ceil(items.length / cols)
  const parts: string[] = []
  for (let i = 0; i < items.length; i++) {
    const m = items[i]
    const ox = (i % cols) * cellW
    const oy = Math.floor(i / cols) * cellH
    const low = m.score < 0.55
    parts.push(`<rect x="${ox + 4}" y="${oy + 4}" width="${cellW - 8}" height="${cellH - 8}" rx="10" fill="${low ? '#FFF3EE' : '#FBFAF7'}" stroke="${low ? '#F0B49E' : '#ECEAE4'}"/>`)
    parts.push(`<text x="${ox + 12}" y="${oy + 22}" font-family="Consolas, monospace" font-size="12" fill="${low ? '#C0392B' : '#20242E'}">${group}#${m.n} ${m.score.toFixed(2)} <tspan fill="#999">(${m.oldScore.toFixed(2)})</tspan></text>`)
    const [x0, y0, x1, y1] = m.bbox
    const buf = await sharp(files[group]).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).png().toBuffer()
    const b64 = buf.toString('base64')
    parts.push(`<image x="${ox + 14}" y="${oy + 32}" width="92" height="92" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,${b64}"/>`)
    const pieces = pieceMap.get(`${m.group}#${m.n}`)!
    const sil = fitLayout(pieces, ox + 174, oy + 82, 92, 92)
    parts.push(`<path d="${multiPolygonToPath(unionPieces(sil))}" fill="#20242E" fill-rule="evenodd"/>`)
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cellW}" height="${rows * cellH}" viewBox="0 0 ${cols * cellW} ${rows * cellH}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('\n')}</svg>`
  const out = path.join(root, `scripts/sheets/refined-${prefix}-${group}.png`)
  await sharp(Buffer.from(svg)).png().toFile(out)
  console.log(group, out)
}
