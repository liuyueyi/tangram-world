import {
  cleanFloat,
  getPiecePolygon,
  intersectionArea,
  pieceToPolygon,
  unionPieces,
} from './geometry'
import type { MultiPolygon, PiecePlacement, Point } from './types'

/**
 * 画板吸附引擎。
 *
 * 早期实现只把拼块中心吸附到 0.5 网格，这只适用于「全部拼块都是 90° 倍数朝向、且落在同一套
 * 0.5 网格上」的经典布局。像经典七巧板「数字 2」这类图形，需要把若干块板旋转 45°（如正方形
 * 平放、大三角形直角边水平），各块拼块的中心坐标不再是 0.5 的倍数，网格吸附完全对不上。
 *
 * 现在改为几何吸附，与具体格点体系无关：
 *   1. 参考解槽位吸附：同形状、同朝向且未被占用的解法槽位，靠近后直接磁吸到位；
 *   2. 相对吸附：拖动拼块的顶点/边与其它拼块、目标剪影的顶点/边对齐（顶点-顶点、顶点-边、边-顶点）；
 *   3. 网格兜底：仅对 90° 倍数朝向的拼块保留 0.5 格吸附，作为空白区域摆放时的辅助。
 * 所有候选都会做重叠检查，避免把拼块吸到与其它拼块重叠的位置。
 */

export type SnapKind = 'slot' | 'vertex' | 'edge' | 'grid' | 'none'

export interface SnapGuideSegment {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface SnapGuidePoint {
  x: number
  y: number
}

export interface SnapGuides {
  /** 网格吸附的垂直参考线（世界坐标 x） */
  vertical?: number
  /** 网格吸附的水平参考线（世界坐标 y） */
  horizontal?: number
  /** 与目标边贴合的参考线段 */
  segments?: SnapGuideSegment[]
  /** 顶点吸附的接触点 */
  points?: SnapGuidePoint[]
}

export interface SnapOptions {
  /** 正在拖动的拼块（使用其 type/rotation/flipped 与候选位置 x,y） */
  piece: PiecePlacement
  /** 其它可吸附的拼块（调用方应排除被拖动拼块，通常只传已经放到画板上的拼块） */
  others?: PiecePlacement[]
  /** 目标剪影：外轮廓与孔洞的顶点、边都参与吸附 */
  silhouette?: MultiPolygon
  /** 参考解：同形状同朝向的槽位会直接磁吸到位 */
  solution?: PiecePlacement[]
  /** 网格步长，默认 0.5 */
  grid?: number
  /** 网格吸附阈值，默认 0.2 */
  gridThreshold?: number
  /** 拼块/剪影之间的吸附阈值，默认 0.55 */
  snapThreshold?: number
  /** 参考解槽位吸附阈值，默认 0.75 */
  slotThreshold?: number
  /** 是否启用网格兜底，默认 true */
  useGrid?: boolean
}

export interface SnapResult {
  x: number
  y: number
  kind: SnapKind
  guides: SnapGuides | null
}

export const DEFAULT_GRID = 0.5
export const DEFAULT_GRID_THRESHOLD = 0.2
export const DEFAULT_SNAP_THRESHOLD = 0.55
export const DEFAULT_SLOT_THRESHOLD = 0.75
/** 判定吸附结果是否与其它拼块重叠的面积阈值 */
const OVERLAP_TOLERANCE = 0.06
/** 槽位被其它拼块占用的判定距离 */
const SLOT_OCCUPIED_DISTANCE = 0.12

function normalizeDegrees(rotation: number): number {
  return ((rotation % 360) + 360) % 360
}

/** 拼块朝向是否为 90° 的倍数（即仍处在经典 0.5 网格体系内） */
export function isAxisAlignedRotation(rotation: number): boolean {
  const r = normalizeDegrees(rotation)
  return Math.abs(r / 90 - Math.round(r / 90)) < 1e-6
}

interface TargetSegment {
  a: Point
  b: Point
}

interface TargetGeometry {
  vertices: Point[]
  segments: TargetSegment[]
}

function emptyGeometry(): TargetGeometry {
  return { vertices: [], segments: [] }
}

function addRing(ring: [number, number][], geo: TargetGeometry): void {
  if (ring.length < 2) return
  const pts: Point[] = ring.map(([x, y]) => ({ x, y }))
  // 去掉首尾重复点
  if (Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 1e-9) pts.pop()
  if (pts.length < 2) return
  for (const p of pts) geo.vertices.push(p)
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    if (Math.hypot(a.x - b.x, a.y - b.y) > 1e-9) geo.segments.push({ a, b })
  }
}

function addPieceGeometry(pieces: PiecePlacement[], geo: TargetGeometry): void {
  for (const piece of pieces) {
    addRing(
      getPiecePolygon(piece).map((p) => [p.x, p.y] as [number, number]),
      geo,
    )
  }
}

function addSilhouetteGeometry(silhouette: MultiPolygon | undefined, geo: TargetGeometry): void {
  if (!silhouette?.length) return
  for (const polygon of silhouette) {
    for (const ring of polygon) addRing(ring, geo)
  }
}

function closestPointOnSegment(p: Point, a: Point, b: Point): Point {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const len2 = abx * abx + aby * aby
  if (len2 < 1e-12) return a
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2
  t = Math.max(0, Math.min(1, t))
  return { x: a.x + abx * t, y: a.y + aby * t }
}

function toGuideSegment(seg: TargetSegment): SnapGuideSegment {
  return { x1: seg.a.x, y1: seg.a.y, x2: seg.b.x, y2: seg.b.y }
}

/** 两个同形状拼块在世界中的朝向是否一致（自动兼容旋转对称与翻转等价） */
export function orientationMatches(a: PiecePlacement, b: PiecePlacement, eps = 1e-3): boolean {
  if (a.type !== b.type) return false
  const va = getPiecePolygon({ ...a, x: 0, y: 0 })
  const vb = getPiecePolygon({ ...b, x: 0, y: 0 })
  if (va.length !== vb.length) return false
  const used = new Array<boolean>(vb.length).fill(false)
  for (const p of va) {
    let found = -1
    for (let i = 0; i < vb.length; i++) {
      if (!used[i] && Math.hypot(p.x - vb[i].x, p.y - vb[i].y) <= eps) {
        found = i
        break
      }
    }
    if (found < 0) return false
    used[found] = true
  }
  return true
}

function overlapsOthers(piece: PiecePlacement, othersUnion: MultiPolygon | null): boolean {
  if (!othersUnion) return false
  return intersectionArea([pieceToPolygon(piece)], othersUnion) > OVERLAP_TOLERANCE
}

function findSolutionSlot(
  piece: PiecePlacement,
  solution: PiecePlacement[],
  others: PiecePlacement[],
  othersUnion: MultiPolygon | null,
  threshold: number,
): Point | null {
  let best: { point: Point; distance: number } | null = null
  for (const slot of solution) {
    if (!orientationMatches(piece, slot)) continue
    const distance = Math.hypot(slot.x - piece.x, slot.y - piece.y)
    if (distance > threshold) continue
    if (best && distance >= best.distance) continue
    const occupied = others.some(
      (o) => orientationMatches(o, slot) && Math.hypot(o.x - slot.x, o.y - slot.y) < SLOT_OCCUPIED_DISTANCE,
    )
    if (occupied) continue
    if (overlapsOthers({ ...piece, x: slot.x, y: slot.y }, othersUnion)) continue
    best = { point: { x: slot.x, y: slot.y }, distance }
  }
  return best?.point ?? null
}

interface SnapCandidate {
  x: number
  y: number
  kind: SnapKind
  score: number
  guides: SnapGuides
}

/**
 * 计算拖动拼块的吸附落点。
 * 返回的 x/y 为拼块中心（pivot）的世界坐标；kind 为 'none' 时保持原位置。
 */
export function snapPiecePosition(options: SnapOptions): SnapResult {
  const piece = options.piece
  const others = (options.others ?? []).filter((o) => o.id !== piece.id)
  const grid = options.grid ?? DEFAULT_GRID
  const gridThreshold = options.gridThreshold ?? DEFAULT_GRID_THRESHOLD
  const threshold = options.snapThreshold ?? DEFAULT_SNAP_THRESHOLD
  const slotThreshold = options.slotThreshold ?? DEFAULT_SLOT_THRESHOLD
  const useGrid = options.useGrid ?? true

  const othersUnion = others.length ? unionPieces(others) : null

  // 1. 参考解槽位吸附：直接落到正确槽位
  if (options.solution?.length) {
    const slot = findSolutionSlot(piece, options.solution, others, othersUnion, slotThreshold)
    if (slot) {
      return { x: cleanFloat(slot.x), y: cleanFloat(slot.y), kind: 'slot', guides: null }
    }
  }

  // 2. 相对吸附：顶点-顶点、顶点-边、边-顶点
  const piecePoly = getPiecePolygon(piece)
  const pieceGeo = emptyGeometry()
  addRing(
    piecePoly.map((p) => [p.x, p.y] as [number, number]),
    pieceGeo,
  )
  const targetGeo = emptyGeometry()
  addPieceGeometry(others, targetGeo)
  addSilhouetteGeometry(options.silhouette, targetGeo)

  let bestVertex: SnapCandidate | null = null
  let bestEdge: SnapCandidate | null = null
  const consider = (
    dx: number,
    dy: number,
    bucket: 'vertex' | 'edge',
    guides: SnapGuides,
  ): void => {
    const distance = Math.hypot(dx, dy)
    if (distance > threshold) return
    const current = bucket === 'vertex' ? bestVertex : bestEdge
    if (current && distance >= current.score - 1e-9) return
    const x = piece.x + dx
    const y = piece.y + dy
    if (overlapsOthers({ ...piece, x, y }, othersUnion)) return
    const candidate: SnapCandidate = { x, y, kind: bucket, score: distance, guides }
    if (bucket === 'vertex') bestVertex = candidate
    else bestEdge = candidate
  }

  // 2a. 顶点 - 顶点：完整的二维对齐，优先级最高
  for (const v of piecePoly) {
    for (const w of targetGeo.vertices) {
      const dx = w.x - v.x
      const dy = w.y - v.y
      if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) continue
      consider(dx, dy, 'vertex', { points: [{ x: w.x, y: w.y }] })
    }
  }

  // 2b. 拖动拼块的顶点 - 目标边（含剪影边、其它拼块的边）：沿边对齐/滑动
  for (const v of piecePoly) {
    for (const seg of targetGeo.segments) {
      const q = closestPointOnSegment(v, seg.a, seg.b)
      const dx = q.x - v.x
      const dy = q.y - v.y
      if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) continue
      consider(dx, dy, 'edge', { segments: [toGuideSegment(seg)], points: [{ x: q.x, y: q.y }] })
    }
  }

  // 2c. 目标顶点 - 拖动拼块的边（如另一块板的角顶到本块板的边中间）
  for (const seg of pieceGeo.segments) {
    for (const w of targetGeo.vertices) {
      const q = closestPointOnSegment(w, seg.a, seg.b)
      const dx = w.x - q.x
      const dy = w.y - q.y
      if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) continue
      consider(dx, dy, 'edge', {
        segments: [{ x1: seg.a.x + dx, y1: seg.a.y + dy, x2: seg.b.x + dx, y2: seg.b.y + dy }],
        points: [{ x: w.x, y: w.y }],
      })
    }
  }

  const best = bestVertex ?? bestEdge
  if (best) {
    const result: SnapCandidate = best
    return { x: cleanFloat(result.x), y: cleanFloat(result.y), kind: result.kind, guides: result.guides }
  }

  // 3. 网格兜底：仅 90° 倍数朝向的拼块落在 0.5 格点上
  if (useGrid && isAxisAlignedRotation(piece.rotation)) {
    const nx = Math.round(piece.x / grid) * grid
    const ny = Math.round(piece.y / grid) * grid
    const nearX = Math.abs(nx - piece.x) <= gridThreshold
    const nearY = Math.abs(ny - piece.y) <= gridThreshold
    if (nearX || nearY) {
      return {
        x: cleanFloat(nearX ? nx : piece.x),
        y: cleanFloat(nearY ? ny : piece.y),
        kind: 'grid',
        guides: { vertical: nearX ? nx : undefined, horizontal: nearY ? ny : undefined },
      }
    }
  }

  return { x: cleanFloat(piece.x), y: cleanFloat(piece.y), kind: 'none', guides: null }
}

/** 把吸附结果转成“松手时是否接受”的位置：无吸附且为 90° 朝向时回落到 0.5 网格 */
export function settlePiecePosition(
  piece: PiecePlacement,
  snapped: SnapResult,
  options: { grid?: number; forceGrid?: boolean } = {},
): SnapResult {
  if (snapped.kind !== 'none' || !options.forceGrid || !isAxisAlignedRotation(piece.rotation)) return snapped
  const grid = options.grid ?? DEFAULT_GRID
  return {
    x: cleanFloat(Math.round(piece.x / grid) * grid),
    y: cleanFloat(Math.round(piece.y / grid) * grid),
    kind: 'none',
    guides: null,
  }
}
