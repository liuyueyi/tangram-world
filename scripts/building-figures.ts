/**
 * building-figures.ts — 用户提供的两张经典建筑剪影截图，逐张匹配到合法布局后的集成数据。
 *
 * 来源：clipboard-2026-12-22T11-38-01-*.png 两张截图。
 * 流程：提取橙色剪影 → 在 6863 个合法布局中按 IoU 检索 → 记录旋转/镜像变换 →
 *       把七块板摆回与原图一致的朝向 → 逐张目检对照图 → 保留可用结果。
 */
import fs from 'node:fs'
import path from 'node:path'
import { boundsOfPieces, getPiecePolygon, getTargetSilhouette, roundTo } from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'
import type { GenuineFigure } from './genuine-figures'

const root = path.resolve('.')
const matched = JSON.parse(fs.readFileSync(path.join(root, 'scripts/building-matched-pieces.json'), 'utf-8')) as {
  group: 'building-1' | 'building-2'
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

export const BUILDING_FIGURES: GenuineFigure[] = []
const seen = new Set<string>()
const MIN_SCORE = 0.55
let counter = 0
for (const m of matched) {
  if (m.score < MIN_SCORE) continue
  const k = key(m.pieces)
  if (seen.has(k)) continue
  seen.add(k)
  counter++
  BUILDING_FIGURES.push({
    title: `经典建筑 ${String(counter).padStart(2, '0')}`,
    chapter: 'architecture',
    description: '经典七巧板建筑剪影：屋顶、塔尖与屋身都由七块板拼出。',
    difficulty: m.score >= 0.7 ? 2 : 3,
    pieces: m.pieces.map((p) =>
      getPiecePolygon(p).map((v) => [roundTo(v.x, 0.5), roundTo(v.y, 0.5)] as [number, number]),
    ),
  })
}
