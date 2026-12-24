import polygonClipping from 'polygon-clipping'
import { LEVELS } from '../../src/data/levels.generated.ts'
import type { PieceId, PiecePlacement, PieceType, Point } from '../../src/engine/types'

/**
 * 服务端独立几何校验：与前端 engine/geometry.ts 的判定阈值保持一致，
 * 但不引入任何 i18n / 浏览器模块，保证在 Vercel Serverless Functions 中稳定运行。
 */

const PIECE_TYPES: Record<PieceId, PieceType> = {
  L1: 'large_triangle',
  L2: 'large_triangle',
  M1: 'medium_triangle',
  S1: 'small_triangle',
  S2: 'small_triangle',
  Q1: 'square',
  P1: 'parallelogram',
}

const LOCAL_VERTICES: Record<PieceType, Point[]> = {
  large_triangle: [
    { x: -2, y: 0 },
    { x: 2, y: 0 },
    { x: 0, y: 2 },
  ],
  medium_triangle: [
    { x: -1, y: -1 },
    { x: 1, y: -1 },
    { x: -1, y: 1 },
  ],
  small_triangle: [
    { x: -1, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
  ],
  square: [
    { x: 0, y: -1 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
  ],
  parallelogram: [
    { x: -1.5, y: -0.5 },
    { x: 0.5, y: -0.5 },
    { x: 1.5, y: 0.5 },
    { x: -0.5, y: 0.5 },
  ],
}

type Ring = [number, number][]
type Polygon = Ring[]
type MultiPolygon = Polygon[]

const LEVEL_MAP = new Map(LEVELS.map((l) => [l.id, l]))
const targetCache = new Map<string, MultiPolygon>()

export function isValidLevelId(levelId: string): boolean {
  return LEVEL_MAP.has(levelId)
}

function getTargetSilhouette(levelId: string): MultiPolygon | null {
  const level = LEVEL_MAP.get(levelId)
  if (!level) return null
  const cached = targetCache.get(levelId)
  if (cached) return cached
  const union = unionPieces(level.solution)
  targetCache.set(levelId, union)
  return union
}

function ringArea(ring: Ring): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i]
    const [x2, y2] = ring[(i + 1) % ring.length]
    sum += x1 * y2 - x2 * y1
  }
  return Math.abs(sum) / 2
}

function polygonArea(poly: Ring[]): number {
  if (!poly.length) return 0
  return Math.max(0, ringArea(poly[0]) - poly.slice(1).reduce((s, r) => s + ringArea(r), 0))
}

function multiArea(multi: MultiPolygon): number {
  return multi.reduce((sum, p) => sum + polygonArea(p), 0)
}

function unionPieces(pieces: PiecePlacement[]): MultiPolygon {
  const geoms: Polygon[] = pieces.map((p) => [pieceRing(p)])
  if (!geoms.length) return []
  try {
    return polygonClipping.union(geoms[0], ...geoms.slice(1)) as MultiPolygon
  } catch {
    return []
  }
}

function pieceRing(p: PiecePlacement): Ring {
  const rad = (p.rotation * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return LOCAL_VERTICES[p.type].map((v) => {
    const mx = p.flipped ? -v.x : v.x
    const x = mx * cos - v.y * sin + p.x
    const y = mx * sin + v.y * cos + p.y
    return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000] as [number, number]
  })
}

export interface SubmittedPieceInput {
  id: PieceId
  x: number
  y: number
  rotation: number
  flipped: boolean
}

export interface VerificationOutcome {
  ok: boolean
  reason?: string
  pieces?: PiecePlacement[]
  coverage?: number
}

/** 校验提交的拼块坐标确实能拼出该关剪影，并附带时间/步数合理性检查 */
export function verifySubmission(rawPieces: unknown, levelId: string, timeMs: number, moves: number): VerificationOutcome {
  if (!isValidLevelId(levelId)) return { ok: false, reason: 'invalid_level' }
  if (!Array.isArray(rawPieces) || rawPieces.length !== 7) return { ok: false, reason: 'invalid_pieces' }
  if (!Number.isInteger(timeMs) || timeMs < 2000 || timeMs > 24 * 3600 * 1000) return { ok: false, reason: 'invalid_time' }
  if (!Number.isInteger(moves) || moves < 1 || moves > 5000) return { ok: false, reason: 'invalid_moves' }

  const seen = new Set<string>()
  const placements: PiecePlacement[] = []
  for (const item of rawPieces) {
    if (!item || typeof item !== 'object') return { ok: false, reason: 'invalid_pieces' }
    const p = item as Record<string, unknown>
    const id = p.id as PieceId
    if (typeof id !== 'string' || !(id in PIECE_TYPES) || seen.has(id)) return { ok: false, reason: 'invalid_pieces' }
    seen.add(id)
    const x = Number(p.x)
    const y = Number(p.y)
    const rotation = Number(p.rotation)
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < -1 || x > 25 || y < -1 || y > 18) {
      return { ok: false, reason: 'invalid_position' }
    }
    if (!Number.isFinite(rotation) || Math.abs(rotation) > 3600) return { ok: false, reason: 'invalid_rotation' }
    const type = PIECE_TYPES[id]
    placements.push({
      id,
      type,
      x,
      y,
      rotation: ((rotation % 360) + 360) % 360,
      flipped: Boolean(p.flipped),
      color: '',
    })
  }

  const target = getTargetSilhouette(levelId)
  if (!target) return { ok: false, reason: 'invalid_level' }

  const userUnion = unionPieces(placements)
  const targetArea = multiArea(target)
  const unionArea = multiArea(userUnion)
  let interArea = 0
  try {
    interArea = multiArea(polygonClipping.intersection(target as never, userUnion as never) as unknown as MultiPolygon)
  } catch {
    interArea = 0
  }

  // 两两相交面积之和，检测重叠摆放
  let overlapArea = 0
  for (let i = 0; i < placements.length; i++) {
    for (let j = i + 1; j < placements.length; j++) {
      const a = [[pieceRing(placements[i])]]
      const b = [[pieceRing(placements[j])]]
      try {
        overlapArea += multiArea(polygonClipping.intersection(a as never, b as never) as unknown as MultiPolygon)
      } catch {
        // ignore degenerate intersections
      }
    }
  }

  const coverage = targetArea > 0 ? interArea / targetArea : 0
  const excess = Math.max(0, unionArea - interArea)
  if (overlapArea > 0.06) return { ok: false, reason: 'overlap', coverage }
  if (coverage < 0.965) return { ok: false, reason: 'coverage', coverage }
  if (excess > 0.18) return { ok: false, reason: 'excess', coverage }

  return { ok: true, pieces: placements, coverage }
}
