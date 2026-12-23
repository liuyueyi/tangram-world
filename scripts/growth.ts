import polygonClipping from 'polygon-clipping'
import { PIECE_DEFS, STANDARD_PIECES } from '../src/engine/pieces'
import {
  boundsOfPieces,
  getPiecePolygon,
  multiPolygonArea,
  pieceToPolygon,
  roundTo,
  unionPieces,
} from '../src/engine/geometry'
import type { PieceId, PiecePlacement, PieceType, Point } from '../src/engine/types'

const ORIENTATIONS: { rotation: number; flipped: boolean }[] = []
for (const rotation of [0, 90, 180, 270]) {
  for (const flipped of [false, true]) ORIENTATIONS.push({ rotation, flipped })
}

function placementKey(p: PiecePlacement): string {
  const verts = getPiecePolygon(p)
    .map((v) => `${roundTo(v.x, 0.01)},${roundTo(v.y, 0.01)}`)
    .sort()
    .join(';')
  return `${p.type}:${verts}`
}

function orientedLocal(type: PieceType, rotation: number, flipped: boolean): Point[] {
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

function candidatesFor(
  placed: PiecePlacement[],
  id: PieceId,
  type: PieceType,
  bounds: { maxW: number; maxH: number },
): PiecePlacement[] {
  const out = new Map<string, PiecePlacement>()
  const existingEdges: { a: Point; b: Point; len2: number }[] = []
  for (const p of placed) {
    const verts = getPiecePolygon(p)
    for (let i = 0; i < verts.length; i++) {
      const a = verts[i]
      const b = verts[(i + 1) % verts.length]
      existingEdges.push({ a, b, len2: (a.x - b.x) ** 2 + (a.y - b.y) ** 2 })
    }
  }
  const existingPolys = placed.map(pieceToPolygon)

  for (const ori of ORIENTATIONS) {
    const local = orientedLocal(type, ori.rotation, ori.flipped)
    for (let ei = 0; ei < local.length; ei++) {
      const a = local[ei]
      const b = local[(ei + 1) % local.length]
      const len2 = (a.x - b.x) ** 2 + (a.y - b.y) ** 2
      for (const edge of existingEdges) {
        if (len2 > edge.len2 + 1e-6) continue
        const alignments: Point[] = [
          { x: edge.a.x - a.x, y: edge.a.y - a.y },
          { x: edge.a.x - b.x, y: edge.a.y - b.y },
          { x: edge.b.x - b.x, y: edge.b.y - b.y },
          { x: edge.b.x - a.x, y: edge.b.y - a.y },
        ]
        for (const t of alignments) {
          const rx = roundTo(t.x, 0.5)
          const ry = roundTo(t.y, 0.5)
          if (Math.abs(rx - t.x) > 1e-6 || Math.abs(ry - t.y) > 1e-6) continue
          if (rx < -12 || rx > 20 || ry < -12 || ry > 16) continue
          const piece: PiecePlacement = {
            id,
            type,
            x: rx,
            y: ry,
            rotation: ori.rotation,
            flipped: ori.flipped,
            color: '#000',
          }
          const key = placementKey(piece)
          if (out.has(key)) continue
          const poly = pieceToPolygon(piece)
          let overlap = 0
          for (const ep of existingPolys) {
            try {
              overlap += multiPolygonArea(
                polygonClipping.intersection(ep, poly) as polygonClipping.MultiPolygon,
              )
            } catch {
              overlap += 0
            }
          }
          if (overlap > 1e-6) continue
          const nb = boundsOfPieces([...placed, piece])
          if (nb.width > bounds.maxW || nb.height > bounds.maxH) continue
          out.set(key, piece)
        }
      }
    }
  }
  return [...out.values()]
}

export interface GrowOptions {
  maxW?: number
  maxH?: number
  maxResults?: number
  maxNodes?: number
  /** random weight; 0 = compact-first, >0 = shuffle */
  shuffle?: number
}

export function growLayouts(seed: PiecePlacement[], options: GrowOptions = {}): PiecePlacement[][] {
  const maxW = options.maxW ?? 12
  const maxH = options.maxH ?? 9.5
  const maxResults = options.maxResults ?? 200
  const maxNodes = options.maxNodes ?? 20000
  const shuffle = options.shuffle ?? 1.5
  const usedCount: Record<PieceType, number> = {
    large_triangle: 0,
    medium_triangle: 0,
    small_triangle: 0,
    square: 0,
    parallelogram: 0,
  }
  for (const p of seed) usedCount[p.type]++
  const remaining: { id: PieceId; type: PieceType }[] = []
  for (const s of STANDARD_PIECES) {
    if (usedCount[s.type] > 0) {
      usedCount[s.type]--
    } else {
      remaining.push(s)
    }
  }
  // Add back any remaining counts from seed (in case seed has fewer than standard)
  for (const s of STANDARD_PIECES) {
    if (usedCount[s.type] > 0) {
      remaining.push(s)
      usedCount[s.type]--
    }
  }

  const results: PiecePlacement[][] = []
  const seen = new Set<string>()
  let nodes = 0

  const stateKey = (placed: PiecePlacement[]) =>
    placed
      .map((p) => placementKey(p))
      .sort()
      .join('||')

  const dfs = (placed: PiecePlacement[], rem: { id: PieceId; type: PieceType }[]) => {
    if (results.length >= maxResults || nodes >= maxNodes) return
    nodes++
    if (!rem.length) {
      const key = stateKey(placed)
      if (seen.has(key)) return
      seen.add(key)
      if (Math.abs(multiPolygonArea(unionPieces(placed)) - 16) < 1e-4) {
        results.push(placed.map((p) => ({ ...p })))
      }
      return
    }
    const seenTypes = new Set<PieceType>()
    const sortedRem = [...rem].sort((a, b) => PIECE_DEFS[b.type].area - PIECE_DEFS[a.type].area)
    for (const next of sortedRem) {
      if (seenTypes.has(next.type)) continue
      seenTypes.add(next.type)
      const rest = rem.filter((r) => r !== next)
      const cands = candidatesFor(placed, next.id, next.type, { maxW, maxH })
      // deterministic shuffle
      let seedNum = 2166136261
      const seedStr = stateKey(placed) + next.type
      for (let si = 0; si < seedStr.length; si++) {
        seedNum ^= seedStr.charCodeAt(si)
        seedNum = Math.imul(seedNum, 16777619)
      }
      const rand = () => {
        seedNum = (Math.imul(seedNum, 1664525) + 1013904223) >>> 0
        return seedNum / 4294967296
      }
      cands.sort((c1, c2) => {
        const b1 = boundsOfPieces([...placed, c1])
        const b2 = boundsOfPieces([...placed, c2])
        const s1 = Math.max(b1.width, b1.height) + (b1.width + b1.height) * 0.15 + rand() * shuffle
        const s2 = Math.max(b2.width, b2.height) + (b2.width + b2.height) * 0.15 + rand() * shuffle
        return s1 - s2
      })
      for (const c of cands) {
        dfs([...placed, c], rest)
        if (results.length >= maxResults || nodes >= maxNodes) return
      }
    }
  }
  dfs(seed, remaining)
  return results
}
