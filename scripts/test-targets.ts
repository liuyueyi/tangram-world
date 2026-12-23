import { parseTargetPolys, solveTarget } from './solve'

const targets: Record<string, number[][][]> = {
  rocket: [
    [[3, 3], [7, 3], [5, 1]],
    [[3, 3], [7, 3], [7, 5], [3, 5]],
    [[3, 5], [3, 7], [1, 5]],
    [[7, 5], [7, 7], [9, 5]],
  ],
  house: [
    [[3, 4], [7, 4], [7, 6], [3, 6]],
    [[3, 4], [7, 4], [5, 2]],
    [[6.5, 2], [7.5, 2], [7.5, 4], [6.5, 4]],
    [[7, 4], [8, 4], [8, 6], [7, 6]],
  ],
  house2: [
    [[3, 4], [7, 4], [7, 6], [3, 6]],
    [[3, 4], [7, 4], [5, 2]],
    [[6.5, 2], [7.5, 2], [7.5, 4], [6.5, 4]],
  ],
  sailboat: [
    [[2, 5], [8, 5], [7, 6], [3, 6]],
    [[3.5, 5], [7.5, 5], [3.5, 1]],
    [[4, 5], [4, 2], [7, 5]],
  ],
  arrow: [
    [[5, 1], [9, 5], [6.5, 5], [6.5, 8], [3.5, 8], [3.5, 5], [1, 5]],
  ],
  tree: [
    [[3, 5], [3, 3], [5, 1], [7, 3], [7, 5], [5, 7]],
    [[4, 7], [6, 7], [6, 9], [4, 9]],
  ],
  person: [
    [[4, 1], [5, 2], [4, 3], [3, 2]],
    [[3, 3.5], [5, 3.5], [5, 5.5], [3, 5.5]],
  ],
}

for (const [name, polys] of Object.entries(targets)) {
  const target = parseTargetPolys(polys)
  try {
    const res = solveTarget(target, { maxNodes: 200000 })
    console.log(name, res ? 'SOLVED: ' + res.pieces.map((p) => `${p.id}@${p.x},${p.y}/${p.rotation}${p.flipped ? 'F' : ''}`).join(' ') : 'no tiling', 'nodes', res?.nodes)
  } catch (e) {
    console.log(name, 'ERR', (e as Error).message)
  }
}
