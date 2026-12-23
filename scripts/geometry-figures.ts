/**
 * geometry-figures.ts — 用户提供的三张经典七巧板几何剪影截图，逐张匹配到合法布局后的集成数据。
 *
 * 来源：clipboard-2026-12-23T03-10-26-*.png 三张截图（拱门、桥、箭头、菱形、带孔方形等）。
 * 流程：提取橙色剪影 → 64×64 栅格 + 平移/缩放精细对齐检索 → MIN_SCORE 过滤 → 去重。
 */
import fs from 'node:fs'
import path from 'node:path'
import { boundsOfPieces, getPiecePolygon, getTargetSilhouette, roundTo } from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'
import type { GenuineFigure } from './genuine-figures'

const root = path.resolve('.')
const matched = JSON.parse(fs.readFileSync(path.join(root, 'scripts/geometry-matched-pieces.json'), 'utf-8')) as {
  group: 'geo-1' | 'geo-2' | 'geo-3'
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

export const GEOMETRY_FIGURES: GenuineFigure[] = []
const seen = new Set<string>()
const MIN_SCORE = 0.55
let counter = 0
for (const m of matched) {
  if (m.score < MIN_SCORE) continue
  const k = key(m.pieces)
  if (seen.has(k)) continue
  seen.add(k)
  counter++
  GEOMETRY_FIGURES.push({
    title: `经典几何 ${String(counter).padStart(2, '0')}`,
    chapter: 'geometry',
    description: '经典七巧板几何剪影：由水平、垂直与 45° 斜线围成，观察对称、直角与缺口。',
    difficulty: m.score >= 0.72 ? 1 : m.score >= 0.62 ? 2 : 3,
    pieces: m.pieces.map((p) =>
      getPiecePolygon(p).map((v) => [roundTo(v.x, 0.5), roundTo(v.y, 0.5)] as [number, number]),
    ),
  })
}
