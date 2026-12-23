/**
 * people-figures.ts — 用户提供的三张经典人形剪影截图，逐张匹配到合法布局后的集成数据。
 */
import fs from 'node:fs'
import path from 'node:path'
import { boundsOfPieces, getPiecePolygon, getTargetSilhouette, roundTo } from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'
import type { GenuineFigure } from './genuine-figures'

const root = path.resolve('.')
const matched = JSON.parse(fs.readFileSync(path.join(root, 'scripts/people-matched-pieces.json'), 'utf-8')) as {
  group: 'people-1' | 'people-2' | 'people-3'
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

export const PEOPLE_FIGURES: GenuineFigure[] = []
const seen = new Set<string>()
// 与动物章节「经典动物剪影 158」剪影重复，剔除。
const SKIP = new Set(['people-1#32'])
let counter = 0
const MIN_SCORE = 0.55
for (const m of matched) {
  if (m.score < MIN_SCORE) continue
  if (SKIP.has(`${m.group}#${m.n}`)) continue
  const k = key(m.pieces)
  if (seen.has(k)) continue
  seen.add(k)
  counter++
  PEOPLE_FIGURES.push({
    title: `经典人形 ${String(counter).padStart(2, '0')}`,
    chapter: 'people',
    description: '经典七巧板人形剪影：头、躯干与四肢都由七块板拼出，姿态各异。',
    difficulty: m.score >= 0.68 ? 2 : 3,
    pieces: m.pieces.map((p) =>
      getPiecePolygon(p).map((v) => [roundTo(v.x, 0.5), roundTo(v.y, 0.5)] as [number, number]),
    ),
  })
}
