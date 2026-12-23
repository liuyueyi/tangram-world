/**
 * Explore valid tangram assemblies by attaching pieces edge-to-edge on the 0.5 lattice.
 * Run: npx tsx scripts/gen-layouts.ts
 * Output: scripts/layouts.json
 */
import fs from 'node:fs'
import polygonClipping from 'polygon-clipping'
import { PIECE_DEFS, STANDARD_PIECES, normalizeAngle } from '../src/engine/pieces'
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

const START: PiecePlacement[] = [
  { id: 'L1', type: 'large_triangle', x: 0, y: 0, rotation: 0, flipped: false, color: '#000' },
]

const MAX_W = 13
const MAX_H = 8.5
const MAX_RESULTS = 6000
const TIME_LIMIT_MS = 40000
const startTime = Date.now()

function edgeKey(p: Point, q: Point): string {
  const a = `${roundTo(p.x, 0.01)},${roundTo(p.y, 0.01)}`
  const b = `${roundTo(q.x, 0.01)},${roundTo(q.y, 0.01)}`
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

function placementKey(p: PiecePlacement): string {
  const verts = getPiecePolygon(p)
    .map((v) => `${roundTo(v.x, 0.01)},${roundTo(v.y, 0.01)}`)
    .sort()
    .join(';')
  return `${p.type}:${verts}`
}

function stateKey(placed: PiecePlacement[]): string {
  return placed
    .map((p) => placementKey(p))
    .sort()
    .join('||')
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

interface Candidate {
  piece: PiecePlacement
  poly: polygonClipping.Polygon
}

function candidatesFor(placed: PiecePlacement[], id: PieceId, type: PieceType): Candidate[] {
  const out = new Map<string, Candidate>()
  const existingEdges: { a: Point; b: Point; len2: number }[] = []
  for (const p of placed) {
    const verts = getPiecePolygon(p)
    for (let i = 0; i < verts.length; i++) {
      const a = verts[i]
      const b = verts[(i + 1) % verts.length]
      existingEdges.push({ a, b, len2: (a.x - b.x) ** 2 + (a.y - b.y) ** 2 })
    }
  }
  const currentUnion = unionPieces(placed)

  for (const ori of ORIENTATIONS) {
    const local = orientedLocal(type, ori.rotation, ori.flipped)
    for (let ei = 0; ei < local.length; ei++) {
      const a = local[ei]
      const b = local[(ei + 1) % local.length]
      const len2 = (a.x - b.x) ** 2 + (a.y - b.y) ** 2
      for (const edge of existingEdges) {
        // Allow the new edge to align with a same-length or longer existing edge
        // (partial edge contact, e.g. square side √2 on half a large triangle leg).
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
          if (rx < -10 || rx > 16 || ry < -10 || ry > 14) continue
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
          // Overlap with any existing piece?
          let overlap = 0
          for (const p of placed) {
            try {
              overlap += multiPolygonArea(
                polygonClipping.intersection(pieceToPolygon(p), poly) as polygonClipping.MultiPolygon,
              )
            } catch {
              overlap += 0
            }
          }
          if (overlap > 1e-6) continue
          const nextBounds = boundsOfPieces([...placed, piece])
          if (nextBounds.width > MAX_W || nextBounds.height > MAX_H) continue
          out.set(key, { piece, poly: poly as polygonClipping.Polygon })
        }
      }
    }
  }
  // touch check is implied by edge attachment
  void currentUnion
  return [...out.values()]
}

interface RawLayout {
  pieces: PiecePlacement[]
  silhouette: string
}

const results = new Map<string, PiecePlacement[]>()
const silhouetteKeys = new Set<string>()
const visited = new Set<string>()
let nodes = 0
let capped = false
let maxDepth = 0
const depthCounts: Record<number, number> = {}

function normalizePieces(pieces: PiecePlacement[]): PiecePlacement[] {
  const b = boundsOfPieces(pieces)
  const dx = roundTo(-b.minX, 0.5)
  const dy = roundTo(-b.minY, 0.5)
  return pieces.map((p) => ({ ...p, x: roundTo(p.x + dx, 0.5), y: roundTo(p.y + dy, 0.5) }))
}

/** Dihedral canonicalization of a layout for dedupe. */
function canonicalLayout(pieces: PiecePlacement[]): { key: string; pieces: PiecePlacement[] } {
  let bestKey = ''
  let bestPieces: PiecePlacement[] = pieces
  for (const mirror of [false, true]) {
    for (const rot of [0, 90, 180, 270]) {
      const rad = (rot * Math.PI) / 180
      const cos = Math.round(Math.cos(rad))
      const sin = Math.round(Math.sin(rad))
      let transformed = pieces.map((p) => {
        // Transform world vertices of the piece, then recover rotation/flip relative to local.
        // Simpler: rotate/reflect the pivot and add rot to rotation; mirroring toggles flip and negates rotation.
        let x = p.x
        let y = p.y
        if (mirror) x = -x
        const rx = x * cos - y * sin
        const ry = x * sin + y * cos
        const rotation = normalizeAngle(mirror ? -p.rotation + rot : p.rotation + rot)
        const flipped = mirror ? !p.flipped : p.flipped
        return { ...p, x: roundTo(rx, 0.5), y: roundTo(ry, 0.5), rotation, flipped }
      })
      transformed = normalizePieces(transformed)
      const key = transformed
        .map((p) => {
          const verts = getPiecePolygon(p)
            .map((v) => `${roundTo(v.x, 0.01)},${roundTo(v.y, 0.01)}`)
            .sort()
            .join(';')
          return `${p.type}:${verts}`
        })
        .sort()
        .join('||')
      if (!bestKey || key < bestKey) {
        bestKey = key
        bestPieces = transformed
      }
    }
  }
  return { key: bestKey, pieces: bestPieces }
}

function silhouetteKey(pieces: PiecePlacement[]): string {
  const union = unionPieces(pieces)
  const b = boundsOfPieces(pieces)
  const dx = roundTo(-b.minX, 0.5)
  const dy = roundTo(-b.minY, 0.5)
  const ring = union
    .flatMap((poly) => poly.map((r) => r.map(([x, y]) => `${roundTo(x + dx, 0.01)},${roundTo(y + dy, 0.01)}`).join(';')))
    .sort()
    .join('|')
  return ring
}

function dfs(placed: PiecePlacement[], remaining: { id: PieceId; type: PieceType }[]) {
  if (capped) return
  if (Date.now() - startTime > TIME_LIMIT_MS || results.size >= MAX_RESULTS) {
    capped = true
    return
  }
  nodes++
  maxDepth = Math.max(maxDepth, placed.length)
  depthCounts[placed.length] = (depthCounts[placed.length] ?? 0) + 1
  const key = stateKey(placed)
  if (visited.has(key)) return
  visited.add(key)

  if (!remaining.length) {
    const area = multiPolygonArea(unionPieces(placed))
    if (Math.abs(area - 16) > 1e-4) return
    const canon = canonicalLayout(placed)
    if (results.has(canon.key)) return
    // canonical silhouette dedupe
    const sKey = silhouetteKey(canon.pieces)
    if (silhouetteKeys.has(sKey)) return
    silhouetteKeys.add(sKey)
    results.set(canon.key, normalizePieces(canon.pieces))
    if (results.size % 100 === 0) {
      console.log(`  found ${results.size} layouts, nodes=${nodes}, visited=${visited.size}`)
    }
    return
  }

  // Try each distinct piece type as the next attachment. Full-edge matching means
  // some pieces (square, parallelogram) must be introduced before their neighbours.
  const seenTypes = new Set<PieceType>()
  const groups = [...remaining].sort((a, b) => PIECE_DEFS[b.type].area - PIECE_DEFS[a.type].area)
  for (const next of groups) {
    if (seenTypes.has(next.type)) continue
    seenTypes.add(next.type)
    const rest = remaining.filter((r) => r !== next)
    const cands = candidatesFor(placed, next.id, next.type)
    // Deterministic shuffle for variety (state-seeded).
    let seed = 2166136261
    const seedStr = key + next.type
    for (let si = 0; si < seedStr.length; si++) {
      seed ^= seedStr.charCodeAt(si)
      seed = Math.imul(seed, 16777619)
    }
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    cands.sort((c1, c2) => {
      const b1 = boundsOfPieces([...placed, c1.piece])
      const b2 = boundsOfPieces([...placed, c2.piece])
      const s1 = Math.max(b1.width, b1.height) + (b1.width + b1.height) * 0.15 + rand() * 3.2
      const s2 = Math.max(b2.width, b2.height) + (b2.width + b2.height) * 0.15 + rand() * 3.2
      return s1 - s2
    })
    for (const c of cands) {
      dfs([...placed, c.piece], rest)
      if (capped) return
    }
  }
}

// Build remaining pieces after L1
const remaining = STANDARD_PIECES.filter((p) => p.id !== 'L1')
dfs(START, remaining)

console.log('depthCounts', depthCounts, 'maxDepth', maxDepth)
console.log(`done: ${results.size} unique layouts, nodes=${nodes}, visited=${visited.size}, ms=${Date.now() - startTime}`)
const layouts = [...results.values()].map((pieces) => ({ pieces }))
fs.writeFileSync(new URL('./layouts.json', import.meta.url), JSON.stringify(layouts, null, 2))
console.log('wrote scripts/layouts.json')
