import polygonClipping from 'polygon-clipping'
import { PIECE_DEFS, STANDARD_PIECES } from '../src/engine/pieces'
import { boundsOfPieces, multiPolygonArea, pieceToPolygon, getPiecePolygon } from '../src/engine/geometry'
import type { PieceId, PiecePlacement, PieceType } from '../src/engine/types'

const ORIENTS: { rotation: number; flipped: boolean }[] = []
for (const rotation of [0, 90, 180, 270]) for (const flipped of [false, true]) ORIENTS.push({ rotation, flipped })

function fits(p: PiecePlacement) {
  const b = boundsOfPieces([p])
  return b.minX >= -1e-6 && b.minY >= -1e-6 && b.maxX <= 4 + 1e-6 && b.maxY <= 4 + 1e-6
}
function overlap(a: PiecePlacement, b: PiecePlacement) {
  try { return multiPolygonArea(polygonClipping.intersection(pieceToPolygon(a), pieceToPolygon(b)) as any) } catch { return 0 }
}

const candidates: Record<PieceType, PiecePlacement[]> = {
  large_triangle: [], medium_triangle: [], small_triangle: [], square: [], parallelogram: [],
}
for (const type of Object.keys(candidates) as PieceType[]) {
  const seen = new Set<string>()
  for (const ori of ORIENTS) {
    for (let x = -2; x <= 6; x += 0.5) {
      for (let y = -2; y <= 6; y += 0.5) {
        const p: PiecePlacement = { id: 'L1', type, x, y, rotation: ori.rotation, flipped: ori.flipped, color: '#000' }
        if (!fits(p)) continue
        const key = getPiecePolygon(p).map(v => `${v.x},${v.y}`).sort().join(';')
        if (seen.has(key)) continue
        seen.add(key)
        candidates[type].push(p)
      }
    }
  }
  console.log(type, candidates[type].length)
}

const order: { id: PieceId; type: PieceType }[] = [
  { id: 'L1', type: 'large_triangle' },
  { id: 'L2', type: 'large_triangle' },
  { id: 'M1', type: 'medium_triangle' },
  { id: 'Q1', type: 'square' },
  { id: 'P1', type: 'parallelogram' },
  { id: 'S1', type: 'small_triangle' },
  { id: 'S2', type: 'small_triangle' },
]
let nodes = 0
const solutions: PiecePlacement[][] = []
function dfs(i: number, placed: PiecePlacement[]) {
  nodes++
  if (i === order.length) {
    const area = multiPolygonArea(polygonClipping.union(...placed.map(pieceToPolygon) as [any, ...any[]]) as any)
    if (Math.abs(area - 16) < 1e-4) {
      solutions.push(placed.map(p => ({ ...p })))
      if (solutions.length >= 5) return true
    }
    return false
  }
  const { id, type } = order[i]
  for (const c of candidates[type]) {
    if (placed.some(p => overlap(p, c) > 1e-6)) continue
    const piece = { ...c, id }
    // For duplicate large/small pieces, enforce index order to avoid permutations
    if (i === 1 && placed[0].type === type) {
      const k0 = getPiecePolygon(placed[0]).map(v => `${v.x},${v.y}`).sort().join(';')
      const k1 = getPiecePolygon(piece).map(v => `${v.x},${v.y}`).sort().join(';')
      if (k1 <= k0) continue
    }
    if (i === 6) {
      const k0 = getPiecePolygon(placed[5]).map(v => `${v.x},${v.y}`).sort().join(';')
      const k1 = getPiecePolygon(piece).map(v => `${v.x},${v.y}`).sort().join(';')
      if (k1 <= k0) continue
    }
    placed.push(piece)
    if (dfs(i + 1, placed)) return true
    placed.pop()
  }
  return false
}
dfs(0, [])
console.log('nodes', nodes, 'solutions', solutions.length)
for (const s of solutions) {
  console.log(s.map(p => `${p.id}@${p.x},${p.y}/${p.rotation}${p.flipped ? 'F' : ''}`).join(' '))
}
