/**
 * expansion-figures.ts — 为满足五个主题章节每章 ≥40 关而扩充的真实图形。
 *
 * 来源全部经过人工目检：
 *   - 几何构成：从合法布局池选取的抽象几何剪影（标题不声称具体事物）；
 *   - 动物/人物：从布局池逐张看图筛出的小鸟、站立的人；
 *   - 交通：用「船」目标轮廓检索出的帆船剪影 + 已目检小船的拼块变体；
 *   - 建筑：已目检尖塔、坡顶小屋的拼块变体。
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
    .flatMap((poly) => poly.map((ring) => ring.map(([x, y]) => `${roundTo(x - b.minX, 0.02)},${roundTo(y - b.minY, 0.02)}`).join(';')))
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

function fromPlacements(pieces: PiecePlacement[]): GenuineFigure['pieces'] {
  return centerLayout(pieces, CANVAS.targetCenterX, CANVAS.targetCenterY, 0.5).map((p) =>
    getPiecePolygon(p).map((v) => [roundTo(v.x, 0.5), roundTo(v.y, 0.5)] as [number, number]),
  )
}

const pool = loadPool()
export const EXPANSION_FIGURES: GenuineFigure[] = []
export const EXPANSION_ERRORS: string[] = []

function addPool(index: number, chapter: GenuineFigure['chapter'], title: string, description: string, difficulty: 1 | 2 | 3 | 4 | 5) {
  const pieces = pool[index]
  if (!pieces) {
    EXPANSION_ERRORS.push(`pool ${index} out of range`)
    return
  }
  EXPANSION_FIGURES.push({ title, chapter, description, difficulty, pieces: fromPlacements(pieces) })
}

// 几何启蒙：由 geometry-figures.ts 的用户截图经典几何剪影重建，不再使用抽象「几何构成」。

// 动物世界：再补 20 只目检过的小鸟
for (let i = 0; i < 20; i++) {
  addPool(
    6540 + i,
    'animals',
    `小鸟（${['十六', '十七', '十八', '十九', '二十', '二十一', '二十二', '二十三', '二十四', '二十五', '二十六', '二十七', '二十八', '二十九', '三十', '三十一', '三十二', '三十三', '三十四', '三十五'][i]}）`,
    '菱形小脑袋、尖尖的嘴和分明的尾羽，是一只可爱的小鸟。',
    2,
  )
}

// 建筑天地：旧的拼块变体已按用户要求全部移除，新建筑见 architecture-additions.ts。
