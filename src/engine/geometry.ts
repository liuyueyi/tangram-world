import polygonClipping from 'polygon-clipping'
import { PIECE_DEFS, normalizeAngle } from './pieces'
import type { MultiPolygon, PiecePlacement, Point, Polygon, Ring } from './types'

export const TARGET_AREA = 16

export function roundTo(value: number, step = 0.5): number {
  return Math.round(value / step) * step
}

export function snapPoint(point: Point, step = 0.5): Point {
  return { x: roundTo(point.x, step), y: roundTo(point.y, step) }
}

export function rotateVector(point: Point, degrees: number): Point {
  const rad = (degrees * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return {
    x: point.x * cos - point.y * sin,
    y: point.x * sin + point.y * cos,
  }
}

/** Transform a point from a piece's local coordinates into canvas coordinates. */
export function localToWorld(piece: PiecePlacement, local: Point): Point {
  const mirrored = piece.flipped ? { x: -local.x, y: local.y } : local
  const scale = piece.scale ?? 1
  const rotated = rotateVector({ x: mirrored.x * scale, y: mirrored.y * scale }, piece.rotation)
  return { x: piece.x + rotated.x, y: piece.y + rotated.y }
}

export function getPiecePolygon(piece: PiecePlacement): Point[] {
  const def = PIECE_DEFS[piece.type]
  return def.local.map((local) => {
    const p = localToWorld(piece, local)
    return { x: cleanFloat(p.x), y: cleanFloat(p.y) }
  })
}

export function cleanFloat(n: number): number {
  const r = Math.round(n * 1e6) / 1e6
  return Object.is(r, -0) ? 0 : r
}

export function ringArea(ring: Ring): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i]
    const [x2, y2] = ring[(i + 1) % ring.length]
    sum += x1 * y2 - x2 * y1
  }
  return Math.abs(sum) / 2
}

export function polygonArea(polygon: Polygon): number {
  if (!polygon.length) return 0
  const outer = ringArea(polygon[0])
  const holes = polygon.slice(1).reduce((sum, ring) => sum + ringArea(ring), 0)
  return Math.max(0, outer - holes)
}

export function multiPolygonArea(multi: MultiPolygon): number {
  return multi.reduce((sum, polygon) => sum + polygonArea(polygon), 0)
}

export function pieceToPolygon(piece: PiecePlacement): Polygon {
  const ring: Ring = getPiecePolygon(piece).map((p) => [p.x, p.y])
  return [ring]
}

export function piecesToMultiPolygon(pieces: PiecePlacement[]): MultiPolygon {
  return pieces.map(pieceToPolygon)
}

export function unionPieces(pieces: PiecePlacement[]): MultiPolygon {
  if (!pieces.length) return []
  const geoms = piecesToMultiPolygon(pieces)
  if (geoms.length === 1) return [geoms[0]]
  try {
    return polygonClipping.union(geoms[0], ...geoms.slice(1))
  } catch {
    return []
  }
}

export function unionMultiPolygons(geoms: MultiPolygon[]): MultiPolygon {
  const nonEmpty = geoms.filter((g) => g.length > 0)
  if (!nonEmpty.length) return []
  if (nonEmpty.length === 1) return nonEmpty[0]
  try {
    return polygonClipping.union(nonEmpty[0], ...nonEmpty.slice(1))
  } catch {
    return []
  }
}

export function intersectMultiPolygons(a: MultiPolygon, b: MultiPolygon): MultiPolygon {
  if (!a.length || !b.length) return []
  try {
    return polygonClipping.intersection(a, b)
  } catch {
    return []
  }
}

export function intersectionArea(a: MultiPolygon, b: MultiPolygon): number {
  return multiPolygonArea(intersectMultiPolygons(a, b))
}

export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
  width: number
  height: number
  cx: number
  cy: number
}

export function boundsOfPoints(points: Point[]): Bounds {
  if (!points.length) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0, cx: 0, cy: 0 }
  }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of points) {
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  }
}

export function boundsOfMulti(multi: MultiPolygon): Bounds {
  const points: Point[] = []
  for (const polygon of multi) {
    for (const ring of polygon) {
      for (const [x, y] of ring) points.push({ x, y })
    }
  }
  return boundsOfPoints(points)
}

export function boundsOfPieces(pieces: PiecePlacement[]): Bounds {
  const points: Point[] = []
  for (const piece of pieces) points.push(...getPiecePolygon(piece))
  return boundsOfPoints(points)
}

export function multiPolygonToPath(multi: MultiPolygon): string {
  const parts: string[] = []
  for (const polygon of multi) {
    for (const ring of polygon) {
      if (ring.length < 3) continue
      const cmds = ring.map(([x, y], i) => {
        const px = Math.round(x * 1000) / 1000
        const py = Math.round(y * 1000) / 1000
        return `${i === 0 ? 'M' : 'L'}${px} ${py}`
      })
      parts.push(`${cmds.join(' ')} Z`)
    }
  }
  return parts.join(' ')
}

export function pointsToSvg(points: Point[]): string {
  return points.map((p) => `${Math.round(p.x * 1000) / 1000},${Math.round(p.y * 1000) / 1000}`).join(' ')
}

/** Translate a layout so its bounding box is centered on (cx, cy), keeping the snap lattice. */
export function centerLayout(
  pieces: PiecePlacement[],
  cx: number,
  cy: number,
  step = 0.5,
): PiecePlacement[] {
  const b = boundsOfPieces(pieces)
  const dx = roundTo(cx - b.cx, step)
  const dy = roundTo(cy - b.cy, step)
  return pieces.map((p) => ({ ...p, x: cleanFloat(p.x + dx), y: cleanFloat(p.y + dy) }))
}

/** 是否全部拼块都落在经典 0.5 网格体系（90° 倍数朝向 + 0.5 格点）。 */
export function isLatticeLayout(pieces: PiecePlacement[]): boolean {
  return pieces.every((p) => {
    const rot = ((p.rotation % 360) + 360) % 360
    const rotOk = Math.abs(rot / 90 - Math.round(rot / 90)) < 1e-6
    const gridOk =
      Math.abs(p.x * 2 - Math.round(p.x * 2)) < 1e-6 &&
      Math.abs(p.y * 2 - Math.round(p.y * 2)) < 1e-6
    return rotOk && gridOk
  })
}

/**
 * 居中布局：
 * - 经典 0.5 网格体系保持格点对齐（平移量为 0.5 的倍数）；
 * - 含 45° 旋转的混排布局（如经典数字造型）按精确包围盒居中，保留拼块间的相对几何关系。
 */
export function centerPieces(pieces: PiecePlacement[], cx: number, cy: number): PiecePlacement[] {
  if (!pieces.length) return pieces
  if (isLatticeLayout(pieces)) return centerLayout(pieces, cx, cy, 0.5)
  const b = boundsOfPieces(pieces)
  const dx = cx - b.cx
  const dy = cy - b.cy
  return pieces.map((p) => ({ ...p, x: cleanFloat(p.x + dx), y: cleanFloat(p.y + dy) }))
}

/** Fit a layout inside a box, used for thumbnails and exports. Not lattice-preserving. */
export function fitLayout(
  pieces: PiecePlacement[],
  cx: number,
  cy: number,
  maxWidth: number,
  maxHeight: number,
): PiecePlacement[] {
  const b = boundsOfPieces(pieces)
  if (!b.width || !b.height) return pieces
  const scale = Math.min(maxWidth / b.width, maxHeight / b.height)
  const dx = cx - b.cx * scale
  const dy = cy - b.cy * scale
  return pieces.map((p) => ({
    ...p,
    x: cleanFloat(p.x * scale + dx),
    y: cleanFloat(p.y * scale + dy),
    scale: (p.scale ?? 1) * scale,
  }))
}

export interface OverlapInfo {
  total: number
  pairs: { a: string; b: string; area: number }[]
}

export function getOverlapInfo(pieces: PiecePlacement[], tolerance = 0.004): OverlapInfo {
  const pairs: OverlapInfo['pairs'] = []
  let total = 0
  const geoms = pieces.map(pieceToPolygon)
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      let area = 0
      try {
        area = multiPolygonArea(polygonClipping.intersection(geoms[i], geoms[j]))
      } catch {
        area = 0
      }
      if (area > tolerance) {
        pairs.push({ a: pieces[i].id, b: pieces[j].id, area })
        total += area
      }
    }
  }
  return { total, pairs }
}

export interface MatchResult {
  valid: boolean
  coverage: number
  iou: number
  overlap: number
  excess: number
  unionArea: number
  intersectionArea: number
  reason: 'ok' | 'missing_pieces' | 'overlap' | 'coverage' | 'excess'
}

export interface MatchOptions {
  useAllPieces?: boolean
  minCoverage?: number
  maxOverlap?: number
  maxExcess?: number
}

/**
 * Geometric completion test: all pieces used, no meaningful overlap, and the union of
 * pieces covers the target silhouette (IoU plus explicit overlap / excess checks).
 */
export function validatePiecesAgainstTarget(
  pieces: PiecePlacement[],
  target: MultiPolygon,
  options: MatchOptions = {},
): MatchResult {
  const useAllPieces = options.useAllPieces ?? true
  const minCoverage = options.minCoverage ?? 0.965
  const maxOverlap = options.maxOverlap ?? 0.06
  const maxExcess = options.maxExcess ?? 0.18

  if (useAllPieces && pieces.length < 7) {
    return {
      valid: false,
      coverage: 0,
      iou: 0,
      overlap: 0,
      excess: 0,
      unionArea: 0,
      intersectionArea: 0,
      reason: 'missing_pieces',
    }
  }

  const userUnion = unionPieces(pieces)
  const targetArea = multiPolygonArea(target)
  const unionArea = multiPolygonArea(userUnion)
  const interArea = intersectionArea(target, userUnion)
  const coverage = targetArea > 0 ? interArea / targetArea : 0
  const iou = targetArea + unionArea - interArea > 0 ? interArea / (targetArea + unionArea - interArea) : 0
  const excess = Math.max(0, unionArea - interArea)
  const overlapInfo = getOverlapInfo(pieces)
  const overlap = overlapInfo.total

  let valid = true
  let reason: MatchResult['reason'] = 'ok'
  if (overlap > maxOverlap) {
    valid = false
    reason = 'overlap'
  } else if (coverage < minCoverage) {
    valid = false
    reason = 'coverage'
  } else if (excess > maxExcess) {
    valid = false
    reason = 'excess'
  }

  return {
    valid,
    coverage,
    iou,
    overlap,
    excess,
    unionArea,
    intersectionArea: interArea,
    reason,
  }
}

/** Compute target region polygons for a list of solution pieces. */
export function getTargetSilhouette(solution: PiecePlacement[]): MultiPolygon {
  return unionPieces(solution)
}

export function clonePieces<T extends PiecePlacement>(pieces: T[]): T[] {
  return pieces.map((p) => ({ ...p }))
}

export function normalizeAngleValue(angle: number): number {
  return normalizeAngle(angle)
}

/**
 * 计算拼块「水平翻转」（沿屏幕竖直轴左右镜像）后的状态。
 * 世界坐标下拼块姿态为 R(θ)·F^f，左右镜像后为 F·R(θ)·F^f = R(-θ)·F^(f+1)，
 * 即旋转角取反并切换翻转标记。对等腰直角三角形、正方形这类轴对称拼块，
 * 镜像结果等价于某个旋转（例如 45° 的三角形翻转后相当于 315°）。
 */
export function flipPieceHorizontally<T extends PiecePlacement>(piece: T): T {
  return {
    ...piece,
    rotation: normalizeAngleValue(-piece.rotation),
    flipped: !piece.flipped,
  }
}
