/**
 * classic-figures.ts — 用户提供的经典七巧板动物剪影截图，逐张匹配到合法布局后的集成数据。
 *
 * 来源：clipboard-2026-12-22T10-58-06-*.png 五张截图。
 * 流程：提取橙色剪影 → 在 6863 个合法布局中按 IoU 检索 → 记录旋转/镜像变换 →
 *       把七块板摆回与原图一致的朝向 → 逐张目检对照图 → 保留可用结果。
 */
import fs from 'node:fs'
import path from 'node:path'
import { boundsOfPieces, getPiecePolygon, getTargetSilhouette, roundTo } from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'
import type { GenuineFigure } from './genuine-figures'

const root = path.resolve('.')
const matched = JSON.parse(fs.readFileSync(path.join(root, 'scripts/screenshot-matched-pieces.json'), 'utf-8')) as {
  group: 'general-1' | 'general-2' | 'fish' | 'cat' | 'dog'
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

const NAMES: Record<string, { title: string; description: string }> = {
  'general-1': { title: '经典动物剪影', description: '七巧板经典动物剪影，轮廓与七块板一一对应。' },
  'general-2': { title: '经典动物剪影', description: '七巧板经典动物剪影，轮廓与七块板一一对应。' },
  fish: { title: '经典鱼形', description: '经典七巧板鱼形剪影：鱼身、鱼鳍与尾鳍都由七块板拼出。' },
  cat: { title: '经典猫形', description: '经典七巧板猫形剪影：尖耳朵、躯干与尾巴清楚可辨。' },
  dog: { title: '经典狗形', description: '经典七巧板狗形剪影：头、身体、腿与尾巴都能找到。' },
}

export const CLASSIC_FIGURES: GenuineFigure[] = []
const seen = new Set<string>()
// 与已有「小鸟（十六）」剪影重复，剔除后不再生成重复关卡。
const SKIP = new Set(['general-2#2'])
let counter = 0
const MIN_SCORE = 0.55
for (const m of matched) {
  if (m.score < MIN_SCORE) continue
  if (SKIP.has(`${m.group}#${m.n}`)) continue
  const k = key(m.pieces)
  if (seen.has(k)) continue
  seen.add(k)
  counter++
  const meta = NAMES[m.group]
  CLASSIC_FIGURES.push({
    title: `${meta.title} ${String(counter).padStart(2, '0')}`,
    chapter: 'animals',
    description: meta.description,
    difficulty: m.score >= 0.7 ? 2 : 3,
    pieces: m.pieces.map((p) =>
      getPiecePolygon(p).map((v) => [roundTo(v.x, 0.5), roundTo(v.y, 0.5)] as [number, number]),
    ),
  })
}
