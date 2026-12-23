/**
 * transport-figures.ts — 用户提供的两张经典小船剪影截图，逐张匹配到合法布局后的集成数据。
 */
import fs from 'node:fs'
import path from 'node:path'
import { boundsOfPieces, getPiecePolygon, getTargetSilhouette, roundTo } from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'
import type { GenuineFigure } from './genuine-figures'

const root = path.resolve('.')
const matched = JSON.parse(fs.readFileSync(path.join(root, 'scripts/transport-matched-pieces.json'), 'utf-8')) as {
  group: 'boat-1' | 'boat-2'
  n: number
  index: number
  transform: number
  score: number
  pieces: PiecePlacement[]
}[]

function key(pieces: PiecePlacement[]): string {
  const b = boundsOfPieces(pieces)
  return getTargetSilhouette(pieces)
    .flatMap((poly) => poly.map((ring) => ring.map(([x, y]) => `${roundTo(x - b.minX, 0.03)},${roundTo(y - b.minY, 0.03)}`).join(';')))
    .sort()
    .join('|')
}

export const TRANSPORT_FIGURES: GenuineFigure[] = []
const seen = new Set<string>()
// 与人物、动物章节已有剪影重复的匹配项，剔除。
const SKIP = new Set([
  'boat-1#2', 'boat-1#11', 'boat-1#12', 'boat-1#15', 'boat-1#20', 'boat-1#23', 'boat-1#24', 'boat-1#25',
  'boat-2#7', 'boat-2#16', 'boat-2#21',
])
const MIN_SCORE = 0.55
let counter = 0
for (const m of matched) {
  if (m.score < MIN_SCORE) continue
  if (SKIP.has(`${m.group}#${m.n}`)) continue
  const k = key(m.pieces)
  if (seen.has(k)) continue
  seen.add(k)
  counter++
  TRANSPORT_FIGURES.push({
    title: `经典小船 ${String(counter).padStart(2, '0')}`,
    chapter: 'transport',
    description: '经典七巧板小船剪影：船身、船帆与船舱都由七块板拼出。',
    difficulty: m.score >= 0.68 ? 2 : 3,
    pieces: m.pieces.map((p) =>
      getPiecePolygon(p).map((v) => [roundTo(v.x, 0.5), roundTo(v.y, 0.5)] as [number, number]),
    ),
  })
}
