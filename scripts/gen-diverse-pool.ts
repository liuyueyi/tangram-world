/**
 * gen-diverse-pool.ts — 随机成长一批形态更多样的抽象构成候选，补充 layouts.json。
 *
 * layouts.json 是「紧凑优先」的确定性枚举（宽 ≤13、高 ≤8.5），靠前的条目高度同质；
 * 这里用随机种子 + 随机成长顺序、覆盖细高/扁长/方正等多种外接框，产出补充候选池
 * scripts/diverse-pool.json（由 creative-selection.ts 合并进候选池并做多样性选关）。
 *
 * Run: npx tsx scripts/gen-diverse-pool.ts [seedCount] [layoutsPerSeed]
 */
import fs from 'node:fs'
import path from 'node:path'
import { STANDARD_PIECES } from '../src/engine/pieces'
import type { PieceId, PiecePlacement, PieceType } from '../src/engine/types'
import { growLayouts } from './growth'

const seedCount = Number(process.argv[2] ?? 120)
const perSeed = Number(process.argv[3] ?? 24)

function makeRng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

// 外接框都落在 TARGET_MAX_SIZE（15.5 × 10.2）之内，避免生成后才被校验丢掉
const BOUND_SETS: { maxW: number; maxH: number; weight: number }[] = [
  { maxW: 10, maxH: 10, weight: 3 },
  { maxW: 12, maxH: 8, weight: 2 },
  { maxW: 15, maxH: 6.2, weight: 1.5 },
  { maxW: 9, maxH: 10, weight: 2 },
  { maxW: 7, maxH: 10, weight: 1.5 },
  { maxW: 11, maxH: 10, weight: 2 },
]
const totalWeight = BOUND_SETS.reduce((s, b) => s + b.weight, 0)

function pickBounds(rng: () => number) {
  let r = rng() * totalWeight
  for (const b of BOUND_SETS) {
    r -= b.weight
    if (r <= 0) return b
  }
  return BOUND_SETS[0]
}

const all: PiecePlacement[][] = []
const t0 = Date.now()
let seedNo = 0
for (let attempt = 0; attempt < seedCount * 3 && seedNo < seedCount; attempt++) {
  const rng = makeRng(0x9e3779b9 ^ (seedNo * 2654435761 + attempt * 40503))
  // 随机 1 块作为起点（正方形/平行四边形/三角形均可能先出现），后续由 growLayouts 随机贴边成长
  const first = STANDARD_PIECES[Math.floor(rng() * STANDARD_PIECES.length)]
  const seed: PiecePlacement[] = [
    { id: first.id, type: first.type, x: 4, y: 4, rotation: 0, flipped: false, color: '#000' },
  ]
  const bounds = pickBounds(rng)
  const layouts = growLayouts(seed, {
    maxW: bounds.maxW,
    maxH: bounds.maxH,
    maxResults: perSeed,
    maxNodes: 5000,
    shuffle: 2.4 + rng() * 2.2,
  })
  if (!layouts.length) continue
  all.push(...layouts)
  seedNo++
  if (seedNo % 20 === 0) {
    console.log(`seeds ${seedNo}, layouts ${all.length}, ${Date.now() - t0}ms`)
  }
}

const out = path.resolve('scripts/diverse-pool.json')
fs.writeFileSync(out, JSON.stringify(all.map((pieces) => ({ pieces }))))
console.log(`wrote ${out}: ${all.length} layouts from ${seedNo} seeds, ${Date.now() - t0}ms`)
