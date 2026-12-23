/**
 * pool-figures.ts — 从合法布局池中人工挑选出的「名实相符」图形。
 *
 * 数量优先不再是目标：这里只收录人工看图后确认能对应到具体事物的剪影。
 * 候选编号对应 scripts/render-pool-sheet.ts 输出的同一份去重布局池。
 * 参考 Brainzilla 的分类思路（动物/人物/交通/建筑等），用本项目的七巧板布局重新筛选。
 */
import fs from 'node:fs'
import path from 'node:path'
import { PIECE_COLORS, PIECE_ID_TO_TYPE, STANDARD_PIECES } from '../src/engine/pieces'
import {
  boundsOfPieces,
  centerLayout,
  cleanFloat,
  getOverlapInfo,
  getPiecePolygon,
  getTargetSilhouette,
  multiPolygonArea,
  roundTo,
} from '../src/engine/geometry'
import { CANVAS, TARGET_MAX_SIZE } from '../src/engine/types'
import type { PiecePlacement } from '../src/engine/types'
import type { GenuineFigure } from './genuine-figures'

const root = path.resolve('.')
const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf-8'))

function normalizePieces(raw: PiecePlacement[]): PiecePlacement[] {
  const cleaned = raw.map((p) => ({
    ...p,
    id: p.id,
    type: PIECE_ID_TO_TYPE[p.id],
    x: roundTo(p.x, 0.5),
    y: roundTo(p.y, 0.5),
    rotation: ((p.rotation % 360) + 360) % 360,
    color: PIECE_COLORS[p.id],
    scale: undefined,
  }))
  return centerLayout(cleaned, CANVAS.targetCenterX, CANVAS.targetCenterY, 0.5).map((p) => ({
    ...p,
    x: cleanFloat(p.x),
    y: cleanFloat(p.y),
  }))
}

function silhouetteKey(pieces: PiecePlacement[]): string {
  const target = getTargetSilhouette(pieces)
  const b = boundsOfPieces(pieces)
  return target
    .flatMap((poly) =>
      poly.map((ring) =>
        ring.map(([x, y]) => `${roundTo(x - b.minX, 0.02)},${roundTo(y - b.minY, 0.02)}`).join(';'),
      ),
    )
    .sort()
    .join('|')
}

function valid(pieces: PiecePlacement[]): boolean {
  if (pieces.length !== 7) return false
  const ids = pieces.map((p) => p.id).sort().join(',')
  if (ids !== STANDARD_PIECES.map((s) => s.id).sort().join(',')) return false
  if (getOverlapInfo(pieces).total > 1e-4) return false
  if (Math.abs(multiPolygonArea(getTargetSilhouette(pieces)) - 16) > 1e-3) return false
  const b = boundsOfPieces(pieces)
  if (b.width > TARGET_MAX_SIZE.width || b.height > TARGET_MAX_SIZE.height) return false
  if (b.minX < 1 || b.maxX > CANVAS.width - 1 || b.minY < 0.25 || b.maxY > CANVAS.trayTop - 0.2) return false
  return true
}

function loadPool(): PiecePlacement[][] {
  const files: string[] = ['scripts/layouts.json']
  for (const f of fs.readdirSync(path.join(root, 'scripts/seed-out'))) {
    if (f.endsWith('.json')) files.push(`scripts/seed-out/${f}`)
  }
  const pool: PiecePlacement[][] = []
  const seen = new Set<string>()
  for (const rel of files) {
    const raw = readJson(rel)
    const list: PiecePlacement[][] =
      Array.isArray(raw) && raw[0] && (raw[0] as { pieces?: PiecePlacement[] }).pieces
        ? (raw as { pieces: PiecePlacement[] }[]).map((x) => x.pieces)
        : (raw as PiecePlacement[][])
    for (const candidate of list) {
      if (!Array.isArray(candidate) || candidate.length !== 7) continue
      const pieces = normalizePieces(candidate)
      if (!valid(pieces)) continue
      const key = silhouetteKey(pieces)
      if (seen.has(key)) continue
      seen.add(key)
      pool.push(pieces)
    }
  }
  return pool
}

interface Selection {
  index: number
  chapter: GenuineFigure['chapter']
  title: string
  description: string
  difficulty: 1 | 2 | 3 | 4 | 5
}

const BIRD = '鸟头、尖嘴与尾羽清楚可辨，身体由七块板自然衔接。'

const SELECTIONS: Selection[] = [
  // 动物：鱼
  { index: 3003, chapter: 'animals', title: '游鱼', description: '菱形鱼身、右侧分叉尾鳍，还有一片背鳍——一条向右游的小鱼。', difficulty: 2 },
  { index: 3024, chapter: 'animals', title: '摆尾的鱼', description: '宽厚的鱼身与高高挑起的尾鳍，像一条正在摆尾的鱼。', difficulty: 2 },
  // 动物：鸟（参考 Brainzilla 的 Birds 分类，逐张看图筛选）
  { index: 6500, chapter: 'animals', title: '小鸟（一）', description: BIRD, difficulty: 2 },
  { index: 6501, chapter: 'animals', title: '小鸟（二）', description: BIRD, difficulty: 2 },
  { index: 6502, chapter: 'animals', title: '小鸟（三）', description: BIRD, difficulty: 2 },
  { index: 6504, chapter: 'animals', title: '小鸟（四）', description: BIRD, difficulty: 2 },
  { index: 6506, chapter: 'animals', title: '小鸟（五）', description: BIRD, difficulty: 2 },
  { index: 6508, chapter: 'animals', title: '小鸟（六）', description: BIRD, difficulty: 2 },
  { index: 6510, chapter: 'animals', title: '小鸟（七）', description: BIRD, difficulty: 2 },
  { index: 6512, chapter: 'animals', title: '小鸟（八）', description: BIRD, difficulty: 2 },
  { index: 6516, chapter: 'animals', title: '小鸟（九）', description: BIRD, difficulty: 2 },
  { index: 6520, chapter: 'animals', title: '小鸟（十）', description: BIRD, difficulty: 2 },
  { index: 6522, chapter: 'animals', title: '小鸟（十一）', description: BIRD, difficulty: 2 },
  { index: 6524, chapter: 'animals', title: '小鸟（十二）', description: BIRD, difficulty: 2 },
  { index: 6530, chapter: 'animals', title: '小鸟（十三）', description: BIRD, difficulty: 2 },
  { index: 6532, chapter: 'animals', title: '小鸟（十四）', description: BIRD, difficulty: 2 },
  { index: 6536, chapter: 'animals', title: '小鸟（十五）', description: BIRD, difficulty: 2 },
]

export const POOL_FIGURE_ERRORS: string[] = []
const pool = loadPool()

export const POOL_FIGURES: GenuineFigure[] = SELECTIONS.flatMap((s) => {
  const pieces = pool[s.index]
  if (!pieces) {
    POOL_FIGURE_ERRORS.push(`pool index ${s.index} out of range`)
    return []
  }
  return [
    {
      title: s.title,
      chapter: s.chapter,
      description: s.description,
      difficulty: s.difficulty,
      pieces: pieces.map((p) =>
        getPiecePolygon(p).map((v) => [roundTo(v.x, 0.5), roundTo(v.y, 0.5)] as [number, number]),
      ),
    },
  ]
})
