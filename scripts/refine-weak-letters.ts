/**
 * refine-weak-letters.ts — 对还原度偏低的字母做细粒度缩放/偏移搜索，择优写回 extra-lattice-letters.json。
 *
 * Run: npx tsx scripts/refine-weak-letters.ts
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { gridFromCell, maskIoU, solveOne } from './optimize-letter-lattice'

const root = path.resolve('.')
const matches = JSON.parse(fs.readFileSync(path.join(root, 'scripts/extra-matches.json'), 'utf-8')) as {
  group: string; n: number; score: number; bbox: [number, number, number, number]
}[]
const letters = JSON.parse(fs.readFileSync(path.join(root, 'scripts/extra-lattice-letters.json'), 'utf-8')) as {
  group: string; n: number; poolScore: number; iou: number; pieces: unknown[]
}[]
const byN = new Map(letters.map((x) => [x.n, x]))
const WEAK = [0, 10, 14, 19, 22, 25]

const file = 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-29T01-33-36-407Z-aa45c5b5.png'
const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true })

for (const n of WEAK) {
  const m = matches.find((x) => x.group === 'letters' && x.n === n)!
  const mask = gridFromCell(data, info.channels, info.width!, m.bbox, 0)
  const dilated = gridFromCell(data, info.channels, info.width!, m.bbox, 1)
  let best = byN.get(n)!
  for (const kScale of [0.93, 0.97, 1.01, 1.05, 1.09]) {
    for (const ox of [-1.5, -0.75, 0, 0.75, 1.5]) {
      for (const oy of [-1, 0, 1]) {
        const res = solveOne(mask, dilated, kScale, ox, oy)
        if (res.iou > best.iou + 0.002) best = { ...best, iou: maskIoU(res.pieces, mask), pieces: res.pieces }
      }
    }
  }
  byN.set(n, best)
  console.log(`letters#${n}: ${letters.find((x) => x.n === n)!.iou.toFixed(3)} -> ${best.iou.toFixed(3)}`)
}
fs.writeFileSync(path.join(root, 'scripts/extra-lattice-letters.json'), JSON.stringify([...byN.values()].sort((a, b) => a.n - b.n), null, 2))
console.log('saved scripts/extra-lattice-letters.json')
