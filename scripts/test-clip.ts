import pc from 'polygon-clipping'
import { PIECE_DEFS } from '../src/engine/pieces'
import { pieceToPolygon, unionPieces, multiPolygonArea, getPiecePolygon } from '../src/engine/geometry'

const a = [[[0, 0], [4, 0], [0, 4]]] as any
const b = [[[0, 0], [4, 0], [0, 4]]] as any
console.log('inter', JSON.stringify(pc.intersection(a, b)))
console.log('union', JSON.stringify(pc.union(a, b)))
const p1 = { id: 'L1' as const, type: 'large_triangle' as const, x: 0, y: 0, rotation: 0, flipped: false, color: '#000' }
console.log('poly1', JSON.stringify(pieceToPolygon(p1)))
const p2 = { ...p1, id: 'L2' as const }
try {
  console.log('inter2', JSON.stringify(pc.intersection(pieceToPolygon(p1), pieceToPolygon(p2))))
} catch (e) {
  console.log('err', e)
}
console.log('union2', JSON.stringify(unionPieces([p1, p2])))
console.log('area2', multiPolygonArea(unionPieces([p1, p2])))
console.log('defs', PIECE_DEFS.large_triangle.local, getPiecePolygon(p1))
