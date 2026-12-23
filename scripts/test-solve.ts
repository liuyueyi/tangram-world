import { solveTarget, parseTargetPolys, parseTargetRects } from './solve'
const t0 = Date.now()
const square = parseTargetPolys([[[0,0],[4,0],[4,4],[0,4]]])
const res = solveTarget(square, { maxNodes: 500000 })
console.log('square', res ? res.pieces.map(p => `${p.id}@${p.x},${p.y}/${p.rotation}${p.flipped?'F':''}`).join(' ') : 'NONE', 'nodes', res?.nodes, 'ms', Date.now()-t0)

// house target: body 4x2 + roof 4x2 + chimney 1x2 + side shed 1x2
const house = parseTargetPolys([
  [[2,4],[6,4],[6,6],[2,6]],
  [[2,4],[6,4],[4,2]],
  [[6,2],[7,2],[7,4],[6,4]],
  [[6,4],[7,4],[7,6],[6,6]],
])
const t1 = Date.now()
const r2 = solveTarget(house, { maxNodes: 500000 })
console.log('house area', 'solved?', r2 ? r2.pieces.map(p => `${p.id}@${p.x},${p.y}/${p.rotation}${p.flipped?'F':''}`).join(' ') : 'NONE', 'nodes', r2?.nodes, 'ms', Date.now()-t1)
