/**
 * fitted-figures.ts — 由参考截图剪影拟合还原的「字母与餐具」混排七巧板关卡。
 *
 * 数据来源：merge-fits.ts 择优输出的 final-letters.json / final-tableware.json
 * （截图剪影栅格 → 连续模拟退火 + 多边形精修，允许 45° 旋转与非格点坐标）；
 * 其中 A–Z 字母的 final-letters.json 已用关卡编辑器导出的 level-overrides.json 替换，
 * 作为默认参考解。允许字母存在少量拼块重叠（≤0.15，视觉与游戏判定阈值兼容）。
 */
import fs from 'node:fs'
import path from 'node:path'
import { getOverlapInfo, getTargetSilhouette } from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'
import type { RotatedFigure } from './rotated-figures'

const root = path.resolve('.')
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

interface FitItem {
  group: 'letters' | 'tableware'
  n: number
  iou: number
  pieces: PiecePlacement[]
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

export const FITTED_FIGURES: RotatedFigure[] = []
const read = (rel: string): FitItem[] => {
  const p = path.join(root, rel)
  return fs.existsSync(p) ? (JSON.parse(fs.readFileSync(p, 'utf-8')) as FitItem[]) : []
}
let letterCount = 0
let tablewareCount = 0
for (const item of [...read('scripts/final-letters.json'), ...read('scripts/final-tableware.json')]) {
  if (process.env.TANGRAM_SKIP_TABLEWARE === '1' && item.group === 'tableware') continue
  if (!item.pieces || item.pieces.length !== 7) continue
  const isLetter = item.group === 'letters'
  if (getOverlapInfo(item.pieces).total > (isLetter ? 0.15 : 0.06)) continue
  const index = isLetter ? letterCount++ : tablewareCount++
  const title = isLetter ? `字母 ${LETTERS[item.n] ?? '?'}` : `餐具 ${String(index + 1).padStart(2, '0')}`
  const descriptions = isLetter ? LETTER_DESCRIPTIONS : TABLEWARE_DESCRIPTIONS
  const c = complexity(item.pieces)
  const difficulty: 1 | 2 | 3 | 4 | 5 = c < 26 ? 2 : c < 32 ? 3 : 4
  FITTED_FIGURES.push({ title, chapter: 'symbols', description: descriptions[index % descriptions.length], difficulty, placements: item.pieces })
}

if (process.argv[1]?.endsWith('fitted-figures.ts')) {
  console.log('fitted letters', letterCount, 'tableware', tablewareCount, 'total', FITTED_FIGURES.length)
}
