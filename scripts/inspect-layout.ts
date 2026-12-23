import fs from 'node:fs'
import { getPiecePolygon, boundsOfPieces } from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'
const layouts = JSON.parse(fs.readFileSync(new URL('./layouts.json', import.meta.url), 'utf-8')) as { pieces: PiecePlacement[] }[]
const idx = Number(process.argv[2] ?? 32)
const pieces = layouts[idx].pieces
console.log('bounds', boundsOfPieces(pieces))
for (const p of pieces) {
  console.log(p.id, p.type, 'rot', p.rotation, 'flip', p.flipped, 'pos', p.x, p.y, 'verts', getPiecePolygon(p).map(v => `(${v.x},${v.y})`).join(' '))
}
