import polygonClipping from 'polygon-clipping'
import { PIECE_DEFS } from '../src/engine/pieces'
import {
  boundsOfMulti,
  boundsOfPieces,
  getPiecePolygon,
  intersectMultiPolygons,
  multiPolygonArea,
  pieceToPolygon,
  unionMultiPolygons,
} from '../src/engine/geometry'
import type { MultiPolygon, PieceId, PiecePlacement, PieceType } from '../src/engine/types'

const ORIENTATIONS: { rotation: number; flipped: boolean }[] = []
for (const rotation of [0, 90, 180, 270]) {
  for (const flipped of [false, true]) ORIENTATIONS.push({ rotation, flipped })
}

interface Candidate {
  piece: PiecePlacement
  poly: polygonClipping.Polygon
}

export interface SolveResult {
  pieces: PiecePlacement[]
  nodes: number
}

const IDS: Record<PieceType, PieceId[]> = {
  large_triangle: ['L1', 'L2'],
  medium_triangle: ['M1'],
  small_triangle: ['S1', 'S2'],
  square: ['Q1'],
  parallelogram: ['P1'],
}

function overlapArea(a: polygonClipping.Polygon, b: polygonClipping.Polygon): number {
  try {
    return multiPolygonArea(polygonClipping.intersection(a, b) as polygonClipping.MultiPolygon)
  } catch {
    return 0
  }
}

/**
 * Find a legal tiling of a target silhouette with the standard 7 tangram pieces.
 * Pieces are restricted to 0/90/180/270 rotations (the target lattice is 0.5).
 */
export function solveTarget(target: MultiPolygon, options: { maxNodes?: number; maxSolutions?: number } = {}): SolveResult | null {
  const maxNodes = options.maxNodes ?? 300000
  const maxSolutions = options.maxSolutions ?? 1
  const targetArea = multiPolygonArea(target)
  if (Math.abs(targetArea - 16) > 1e-4) {
    throw new Error(`Target area must be 16, got ${targetArea}`)
  }
  const tb = boundsOfMulti(target)

  const candidateMap: Record<PieceType, Candidate[]> = {
    large_triangle: [],
    medium_triangle: [],
    small_triangle: [],
    square: [],
    parallelogram: [],
  }

  for (const type of Object.keys(candidateMap) as PieceType[]) {
    const seen = new Set<string>()
    for (const ori of ORIENTATIONS) {
      for (let x = tb.minX; x <= tb.maxX + 0.01; x += 0.5) {
        for (let y = tb.minY; y <= tb.maxY + 0.01; y += 0.5) {
          const piece: PiecePlacement = {
            id: 'L1',
            type,
            x: Math.round(x * 2) / 2,
            y: Math.round(y * 2) / 2,
            rotation: ori.rotation,
            flipped: ori.flipped,
            color: '#000',
          }
          const b = boundsOfPieces([piece])
          if (b.minX < tb.minX - 1e-6 || b.maxX > tb.maxX + 1e-6 || b.minY < tb.minY - 1e-6 || b.maxY > tb.maxY + 1e-6) {
            continue
          }
          const key = getPiecePolygon(piece)
            .map((v) => `${v.x},${v.y}`)
            .sort()
            .join(';')
          if (seen.has(key)) continue
          seen.add(key)
          const poly = pieceToPolygon(piece) as polygonClipping.Polygon
          // Must be fully inside target
          const inter = intersectMultiPolygons([poly], target)
          const inside = multiPolygonArea(inter)
          if (Math.abs(inside - PIECE_DEFS[type].area) > 1e-5) continue
          candidateMap[type].push({ piece, poly })
        }
      }
    }
  }

  // Order: fewest candidates first (large triangles usually), with big area first on ties.
  const typesOrder = (Object.keys(candidateMap) as PieceType[]).sort((a, b) => {
    const diff = candidateMap[a].length - candidateMap[b].length
    return diff !== 0 ? diff : PIECE_DEFS[b].area - PIECE_DEFS[a].area
  })
  const counts: Record<PieceType, number> = {
    large_triangle: 2,
    medium_triangle: 1,
    small_triangle: 2,
    square: 1,
    parallelogram: 1,
  }
  const slots: { type: PieceType; id: PieceId }[] = []
  const used: Record<PieceType, number> = { large_triangle: 0, medium_triangle: 0, small_triangle: 0, square: 0, parallelogram: 0 }
  for (const type of typesOrder) {
    for (let i = 0; i < counts[type]; i++) {
      const idx = used[type]++
      slots.push({ type, id: IDS[type][idx] })
    }
  }

  let nodes = 0
  let found: PiecePlacement[] | null = null
  const solutions: PiecePlacement[][] = []

  const dfs = (i: number, placed: PiecePlacement[], placedPolys: polygonClipping.Polygon[], union: MultiPolygon) => {
    if (found || nodes > maxNodes) return
    nodes++
    if (i === slots.length) {
      const area = multiPolygonArea(union)
      if (Math.abs(area - 16) < 1e-4) {
        const sol = placed.map((p) => ({ ...p }))
        solutions.push(sol)
        if (solutions.length >= maxSolutions) found = sol
      }
      return
    }
    const { type, id } = slots[i]
    const cands = candidateMap[type]
    for (const c of cands) {
      let bad = false
      for (const pp of placedPolys) {
        if (overlapArea(pp, c.poly) > 1e-6) {
          bad = true
          break
        }
      }
      if (bad) continue
      // Identical pieces: enforce geometry order to avoid permutation duplicates.
      if (i > 0 && slots[i - 1].type === type) {
        const prevKey = getPiecePolygon(placed[i - 1])
          .map((v) => `${v.x},${v.y}`)
          .sort()
          .join(';')
        const curKey = getPiecePolygon(c.piece)
          .map((v) => `${v.x},${v.y}`)
          .sort()
          .join(';')
        if (curKey <= prevKey) continue
      }
      const piece = { ...c.piece, id }
      const nextUnion = union.length ? unionMultiPolygons([union, [c.poly]]) : [c.poly]
      dfs(i + 1, [...placed, piece], [...placedPolys, c.poly], nextUnion)
      if (found) return
    }
  }

  dfs(0, [], [], [])
  if (!found) return null
  return { pieces: found, nodes }
}

export function parseTargetRects(rects: [number, number, number, number][]): MultiPolygon {
  let union: MultiPolygon = []
  for (const [x1, y1, x2, y2] of rects) {
    const poly = [
      [
        [x1, y1],
        [x2, y1],
        [x2, y2],
        [x1, y2],
        [x1, y1],
      ],
    ] as polygonClipping.Polygon
    union = union.length ? polygonClipping.union(union, poly) : [poly]
  }
  return union
}

export function parseTargetPolys(polys: number[][][]): MultiPolygon {
  let union: MultiPolygon = []
  for (const ring of polys) {
    const poly = [ring.map(([x, y]) => [x, y])] as polygonClipping.Polygon
    union = union.length ? polygonClipping.union(union, poly) : [poly]
  }
  return union
}
