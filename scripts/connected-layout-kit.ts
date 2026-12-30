/** 严格连贯七巧板布局的几何工具：边到边贴合、凸多边形 SAT 零重叠、8 对称去重。 */
import { PIECE_COLORS, PIECE_DEFS } from '../src/engine/pieces'
import { boundsOfPieces, getPiecePolygon, roundTo } from '../src/engine/geometry'
import { TARGET_MAX_SIZE } from '../src/engine/types'
import type { PieceId, PiecePlacement, PieceType, Point } from '../src/engine/types'

export const ORIENTATIONS: { rotation: number; flipped: boolean }[] = []
for (const rotation of [0, 90, 180, 270]) {
  for (const flipped of [false, true]) ORIENTATIONS.push({ rotation, flipped })
}

export function orientedLocal(type: PieceType, rotation: number, flipped: boolean): Point[] {
  const def = PIECE_DEFS[type]
  const rad = (rotation * Math.PI) / 180
  const cos = Math.round(Math.cos(rad))
  const sin = Math.round(Math.sin(rad))
  return def.local.map((p) => {
    const x = flipped ? -p.x : p.x
    const y = p.y
    return { x: x * cos - y * sin, y: x * sin + y * cos }
  })
}

export function placementKey(p: PiecePlacement): string {
  return `${p.id}:${getPiecePolygon(p).map((v) => `${roundTo(v.x, 0.01)},${roundTo(v.y, 0.01)}`).sort().join(';')}`
}
export function stateKey(placed: PiecePlacement[]): string {
  return placed.map(placementKey).sort().join('||')
}

/** 凸多边形分离轴定理：严格相交（仅接触边/点不算重叠）返回 true。 */
export function convexOverlap(a: Point[], b: Point[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length]
      const nx = -(q.y - p.y), ny = q.x - p.x
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity
      for (const v of a) { const d = v.x * nx + v.y * ny; minA = Math.min(minA, d); maxA = Math.max(maxA, d) }
      for (const v of b) { const d = v.x * nx + v.y * ny; minB = Math.min(minB, d); maxB = Math.max(maxB, d) }
      if (maxA <= minB + 1e-7 || maxB <= minA + 1e-7) return false
    }
  }
  return true
}

/** 两个凸多边形共享边界的正长度（共线且重叠的边段）。 */
export function sharedEdgeLength(a: Point[], b: Point[]): number {
  let total = 0
  for (const polyA of [a, b]) {
    const polyB = polyA === a ? b : a
    for (let i = 0; i < polyA.length; i++) {
      const a1 = polyA[i], a2 = polyA[(i + 1) % polyA.length]
      const dx = a2.x - a1.x, dy = a2.y - a1.y
      const len = Math.hypot(dx, dy)
      if (len < 1e-9) continue
      const nx = -dy / len, ny = dx / len
      for (let j = 0; j < polyB.length; j++) {
        const b1 = polyB[j], b2 = polyB[(j + 1) % polyB.length]
        if (Math.abs((b1.x - a1.x) * nx + (b1.y - a1.y) * ny) > 1e-6) continue
        if (Math.abs((b2.x - a1.x) * nx + (b2.y - a1.y) * ny) > 1e-6) continue
        const t1 = ((b1.x - a1.x) * dx + (b1.y - a1.y) * dy) / (len * len)
        const t2 = ((b2.x - a1.x) * dx + (b2.y - a1.y) * dy) / (len * len)
        const lo = Math.max(0, Math.min(t1, t2)), hi = Math.min(1, Math.max(t1, t2))
        if (hi - lo > 1e-6) total += (hi - lo) * len
      }
    }
  }
  return total / 2
}

/** 边到边贴合（共享正长度边）+ 零重叠的候选放置。 */
export function candidatesFor(placed: PiecePlacement[], id: PieceId, type: PieceType): PiecePlacement[] {
  const out = new Map<string, PiecePlacement>()
  const edges: { a: Point; b: Point; len2: number }[] = []
  const polys = placed.map(getPiecePolygon)
  for (const verts of polys) {
    for (let i = 0; i < verts.length; i++) {
      const a = verts[i], b = verts[(i + 1) % verts.length]
      edges.push({ a, b, len2: (a.x - b.x) ** 2 + (a.y - b.y) ** 2 })
    }
  }
  for (const ori of ORIENTATIONS) {
    const local = orientedLocal(type, ori.rotation, ori.flipped)
    for (let ei = 0; ei < local.length; ei++) {
      const a = local[ei], b = local[(ei + 1) % local.length]
      const dx = b.x - a.x, dy = b.y - a.y
      const len2 = dx * dx + dy * dy
      for (const edge of edges) {
        const edx = edge.b.x - edge.a.x, edy = edge.b.y - edge.a.y
        const cross = dx * edy - dy * edx
        if (Math.abs(cross) > 1e-6) continue
        if (len2 > edge.len2 + 1e-6) continue
        const steps = Math.max(1, Math.round(Math.sqrt(edge.len2) / 0.5))
        // 沿已有边以 0.5 格滑动，覆盖「端点对齐端点」与「短边贴在长边中段」
        const aligns: Point[] = []
        for (let s = 0; s <= steps; s++) {
          const px = edge.a.x + (edx * s) / steps, py = edge.a.y + (edy * s) / steps
          aligns.push({ x: px - a.x, y: py - a.y })
          aligns.push({ x: px - b.x, y: py - b.y })
        }
        for (const t of aligns) {
          const rx = roundTo(t.x, 0.5), ry = roundTo(t.y, 0.5)
          if (Math.abs(rx - t.x) > 1e-6 || Math.abs(ry - t.y) > 1e-6) continue
          if (rx < -12 || rx > 20 || ry < -12 || ry > 16) continue
          const piece: PiecePlacement = {
            id, type, x: rx, y: ry,
            rotation: ori.rotation, flipped: ori.flipped,
            color: PIECE_COLORS[id],
          }
          const key = placementKey(piece)
          if (out.has(key)) continue
          const poly = getPiecePolygon(piece)
          let edgeOk = false, overlap = false
          for (const ep of polys) {
            if (convexOverlap(poly, ep)) { overlap = true; break }
            if (sharedEdgeLength(poly, ep) > 1e-6) edgeOk = true
          }
          if (!edgeOk || overlap) continue
          const nb = boundsOfPieces([...placed, piece])
          if (nb.width > TARGET_MAX_SIZE.width || nb.height > TARGET_MAX_SIZE.height) continue
          out.set(key, piece)
        }
      }
    }
  }
  return [...out.values()]
}

/** 对 7 块板所有刚体对称（90° 旋转 × 翻转）+ 平移取最小签名，用于跨对称去重。 */
export function canonicalKey(pieces: PiecePlacement[]): string {
  let best = ''
  for (let t = 0; t < 8; t++) {
    const k = Math.floor(t / 2), flip = t % 2 === 1
    const polys = pieces.map(getPiecePolygon)
    const all = polys.flat()
    const cx = (Math.min(...all.map((v) => v.x)) + Math.max(...all.map((v) => v.x))) / 2
    const cy = (Math.min(...all.map((v) => v.y)) + Math.max(...all.map((v) => v.y))) / 2
    const sigs = polys.map((poly) => {
      const verts = poly.map((v) => {
        let x = v.x, y = v.y
        for (let i = 0; i < k; i++) { const nx = cx - (y - cy), ny = cy + (x - cx); x = nx; y = ny }
        if (flip) x = 2 * cx - x
        return [roundTo(x, 0.01), roundTo(y, 0.01)] as [number, number]
      })
      const minX = Math.min(...verts.map((v) => v[0])), minY = Math.min(...verts.map((v) => v[1]))
      return verts.map(([x, y]) => `${roundTo(x - minX, 0.01)},${roundTo(y - minY, 0.01)}`).sort().join(';')
    }).sort()
    const sig = sigs.join('|')
    if (!best || sig < best) best = sig
  }
  return best
}
