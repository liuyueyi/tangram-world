/**
 * letters-tableware-figures.ts — 新章节「字母与餐具」题库（75 关）。
 *
 * 来源：用户提供的英文字母（A–Z，含小写 i）与餐具/器皿两张经典七巧板剪影截图。
 * 每个单元格先由 0.5 网格最大覆盖优化器求七块板摆放，再与合法布局池匹配结果按 IoU 择优，
 * 保证每一关都是无重叠、面积恰为 16 的合法七巧板拼法，且轮廓尽量贴近原截图。
 *
 * Run: npx tsx scripts/letters-tableware-figures.ts（由 build-levels.ts 直接 import）
 */
import fs from 'node:fs'
import path from 'node:path'
import { boundsOfPieces, getPiecePolygon, getTargetSilhouette, roundTo } from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'
import type { GenuineFigure } from './genuine-figures'

const root = path.resolve('.')
const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf-8'))

interface Scored {
  group: 'letters' | 'tableware'
  n: number
  score?: number
  iou?: number
  pieces: PiecePlacement[]
}

const lattice: Scored[] = [
  ...(readJson('scripts/extra-lattice-letters.json') as Scored[]),
  ...(readJson('scripts/extra-lattice-tableware.json') as Scored[]),
]
const pool = readJson('scripts/extra-matched-pieces.json') as Scored[]

const scoreOf = (x: Scored) => x.score ?? x.iou ?? 0

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J', 'i', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z']

const LETTER_DESCRIPTIONS = [
  '经典七巧板英文字母剪影：沿直线与 45° 斜边找到笔画的两端，先放下最大的三角形。',
  '英文字母的七巧板造型：注意字母中的直角与缺口，从最宽的横笔或竖笔开始拼。',
  '这个字母由七块板围出笔画与留白，先定好最长的一条直边，再补齐转折处。',
  '字母剪影里的斜边大多来自三角形的斜边，先把两块大三角形安顿好，其余就顺了。',
]
const TABLEWARE_DESCRIPTIONS = [
  '经典七巧板器皿剪影：杯口、杯身与底座往往沿竖直中线对称，先找那条对称轴。',
  '高脚杯与碗盏的七巧板造型：先确定杯口或碗口的水平直边，再向下拼出杯座。',
  '这件器皿由七块板拼出，注意上宽下窄的梯形与尖角，大三角形通常藏在杯身里。',
  '七巧板经典餐具剪影：观察收腰与外扩的转折，从中间最窄处向两端展开。',
]

function silhouetteKey(pieces: PiecePlacement[]): string {
  const b = boundsOfPieces(pieces)
  return getTargetSilhouette(pieces)
    .flatMap((poly) => poly.map((ring) => ring.map(([x, y]) => `${roundTo(x - b.minX, 0.02)},${roundTo(y - b.minY, 0.02)}`).join(';')))
    .sort()
    .join('|')
}

function complexity(pieces: PiecePlacement[]): number {
  let vertices = 0, holes = 0, perimeter = 0
  for (const poly of getTargetSilhouette(pieces)) {
    poly.forEach((ring, idx) => {
      if (idx > 0) holes++
      vertices += ring.length
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length]
        perimeter += Math.hypot(a[0] - b[0], a[1] - b[1])
      }
    })
  }
  return perimeter + holes * 2 + vertices * 0.15
}

export const LETTERS_TABLEWARE_FIGURES: GenuineFigure[] = []
const seen = new Set<string>()
let letterCount = 0
let tablewareCount = 0

for (const group of ['letters', 'tableware'] as const) {
  const latticeForGroup = new Map(lattice.filter((x) => x.group === group).map((x) => [x.n, x]))
  const poolForGroup = new Map(pool.filter((x) => x.group === group).map((x) => [x.n, x]))
  const ns = [...new Set([...latticeForGroup.keys(), ...poolForGroup.keys()])].sort((a, b) => a - b)
  for (const n of ns) {
    const a = latticeForGroup.get(n)
    const b = poolForGroup.get(n)
    const best = !a ? b! : !b ? a : scoreOf(a) >= scoreOf(b) ? a : b
    const key = silhouetteKey(best.pieces)
    if (seen.has(key)) continue
    seen.add(key)
    const isLetter = group === 'letters'
    const index = isLetter ? letterCount++ : tablewareCount++
    const title = isLetter ? `字母 ${LETTERS[n] ?? '?'}` : `餐具 ${String(index + 1).padStart(2, '0')}`
    const descriptions = isLetter ? LETTER_DESCRIPTIONS : TABLEWARE_DESCRIPTIONS
    const c = complexity(best.pieces)
    const difficulty: 1 | 2 | 3 | 4 | 5 = c < 26 ? 2 : c < 32 ? 3 : 4
    LETTERS_TABLEWARE_FIGURES.push({
      title,
      chapter: 'symbols',
      description: descriptions[index % descriptions.length],
      difficulty,
      pieces: best.pieces.map((p) => getPiecePolygon(p).map((v) => [roundTo(v.x, 0.5), roundTo(v.y, 0.5)] as [number, number])),
    })
  }
}

if (process.argv[1]?.endsWith('letters-tableware-figures.ts')) {
  console.log('letters', letterCount, 'tableware', tablewareCount, 'total', LETTERS_TABLEWARE_FIGURES.length)
}
