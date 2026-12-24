/**
 * check-snapping.ts — 验证吸附引擎能拼出「数字 2」这类含 45° 旋转拼块的混排图形。
 *
 * Run: npx tsx scripts/check-snapping.ts
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { LEVELS } from '../src/data/levels.generated'
import {
  fitLayout,
  getPiecePolygon,
  getTargetSilhouette,
  multiPolygonToPath,
  pointsToSvg,
  unionPieces,
  validatePiecesAgainstTarget,
} from '../src/engine/geometry'
import { snapPiecePosition } from '../src/engine/snapping'
import type { PieceId, PiecePlacement, PieceState } from '../src/engine/types'

let failures = 0
function check(name: string, cond: boolean, detail?: unknown): void {
  if (cond) {
    console.log(`  ok   ${name}`)
  } else {
    failures++
    console.error(`  FAIL ${name}`, detail ?? '')
  }
}
function near(a: number, b: number, eps = 1e-6): boolean {
  return Math.abs(a - b) <= eps
}

function makeStates(solution: PiecePlacement[]): PieceState[] {
  return solution.map((p, i) => ({ ...p, z: i }))
}

const level = LEVELS.find((l) => l.title === '数字 2')
if (!level) {
  console.error('找不到「数字 2」关卡')
  process.exit(1)
}
const solution = level.solution
const silhouette = getTargetSilhouette(solution)
const targetArea = validatePiecesAgainstTarget(solution, silhouette, { useAllPieces: true })
console.log(`level ${level.id}「${level.title}」: solution valid=${targetArea.valid}, coverage=${targetArea.coverage.toFixed(4)}`)
console.log(
  '  rotations:',
  solution.map((p) => `${p.id}:${p.rotation}${p.flipped ? 'f' : ''}`).join(' '),
)
check('参考解自身通过校验', targetArea.valid && targetArea.coverage > 0.999)

// ---------------------------------------------------------------------------
// 1. 槽位吸附：每块拼块从目标位置附近（带偏移）拖过去，应精确磁吸到参考解槽位
// ---------------------------------------------------------------------------
{
  const placed: PiecePlacement[] = []
  const offsets = [
    [0.32, -0.27],
    [-0.35, 0.3],
    [0.28, 0.33],
    [-0.3, -0.31],
    [0.36, 0.18],
    [-0.26, 0.35],
    [0.3, -0.33],
  ]
  for (let i = 0; i < solution.length; i++) {
    const target = solution[i]
    const [ox, oy] = offsets[i % offsets.length]
    const raw = { ...target, x: target.x + ox, y: target.y + oy }
    const res = snapPiecePosition({
      piece: raw,
      others: placed,
      silhouette,
      solution,
    })
    check(
      `槽位吸附 ${target.id}`,
      res.kind === 'slot' && near(res.x, target.x) && near(res.y, target.y),
      { kind: res.kind, got: [res.x, res.y], want: [target.x, target.y] },
    )
    placed.push({ ...target, x: res.x, y: res.y })
  }
  const result = validatePiecesAgainstTarget(placed, silhouette, { useAllPieces: true })
  check('槽位吸附拼完后通过校验', result.valid, result)
}

// ---------------------------------------------------------------------------
// 2. 只用「拼块间 + 剪影」吸附（不依赖参考解槽位）：仍能把每块拼块吸到精确位置
// ---------------------------------------------------------------------------
{
  const placed: PiecePlacement[] = []
  const offsets = [
    [0.26, 0.24],
    [-0.24, 0.27],
    [0.25, -0.26],
    [-0.27, -0.23],
    [0.22, -0.28],
    [-0.28, 0.22],
    [0.24, 0.26],
  ]
  for (let i = 0; i < solution.length; i++) {
    const target = solution[i]
    const [ox, oy] = offsets[i % offsets.length]
    const raw = { ...target, x: target.x + ox, y: target.y + oy }
    const res = snapPiecePosition({
      piece: raw,
      others: placed,
      silhouette,
    })
    const ok = near(res.x, target.x, 1e-3) && near(res.y, target.y, 1e-3)
    check(`几何吸附 ${target.id} → (${target.x.toFixed(3)}, ${target.y.toFixed(3)})`, ok, {
      kind: res.kind,
      got: [res.x, res.y],
      delta: [res.x - target.x, res.y - target.y],
    })
    placed.push({ ...target, x: res.x, y: res.y })
  }
  const result = validatePiecesAgainstTarget(placed, silhouette, { useAllPieces: true })
  check('几何吸附拼完后通过校验', result.valid, result)
}

// ---------------------------------------------------------------------------
// 3. 创作工坊场景：没有剪影与参考解，仅靠拼块间吸附也能搭出同一组相对几何
//    （按顶点相连的顺序摆放：Q1 → M1 → S1 → L1 → P1 → S2 → L2）
// ---------------------------------------------------------------------------
{
  const placed: PiecePlacement[] = []
  const origin = { x: 10.5, y: 5.25 }
  const shift = (p: PiecePlacement): PiecePlacement => ({
    ...p,
    x: p.x - solution[0].x + origin.x,
    y: p.y - solution[0].y + origin.y,
  })
  const byId = new Map(solution.map((p) => [p.id, p]))
  const order: PieceId[] = ['Q1', 'M1', 'S1', 'L1', 'P1', 'S2', 'L2']
  const offsets = [
    [0, 0],
    [0.24, 0.27],
    [-0.26, 0.22],
    [0.27, -0.24],
    [-0.22, -0.27],
    [0.25, 0.25],
    [-0.25, 0.26],
  ]
  for (let i = 0; i < order.length; i++) {
    const target = shift(byId.get(order[i])!)
    const [ox, oy] = offsets[i % offsets.length]
    const raw = { ...target, x: target.x + ox, y: target.y + oy }
    const res = snapPiecePosition({ piece: raw, others: placed })
    const ok = near(res.x, target.x, 1e-3) && near(res.y, target.y, 1e-3)
    check(`自由创作吸附 ${target.id}`, ok, {
      kind: res.kind,
      got: [res.x, res.y],
      delta: [res.x - target.x, res.y - target.y],
    })
    placed.push({ ...target, x: res.x, y: res.y })
  }
  const union = unionPieces(placed)
  const b = union.flatMap((poly) => poly.flatMap((ring) => ring))
  let area = 0
  for (const poly of union) {
    for (const ring of poly) {
      let s = 0
      for (let i = 0; i < ring.length; i++) {
        const [x1, y1] = ring[i]
        const [x2, y2] = ring[(i + 1) % ring.length]
        s += x1 * y2 - x2 * y1
      }
      area += Math.abs(s) / 2
    }
  }
  const bboxW = Math.max(...b.map((p) => p[0])) - Math.min(...b.map((p) => p[0]))
  const bboxH = Math.max(...b.map((p) => p[1])) - Math.min(...b.map((p) => p[1]))
  check('自由创作拼完后面积 = 16', near(area, 16, 1e-3), { area })
  check('自由创作拼完后轮廓比例正确', bboxW > 5.6 && bboxW < 5.7 && bboxH > 5.3 && bboxH < 5.5, { bboxW, bboxH })
}

// ---------------------------------------------------------------------------
// 4. 经典 0.5 网格关卡（正方形）回归：网格兜底与槽位吸附仍正常
// ---------------------------------------------------------------------------
{
  const square = LEVELS.find((l) => l.id === 'geo-01')!
  const sil = getTargetSilhouette(square.solution)
  const raw = { ...square.solution[0], x: square.solution[0].x + 0.13, y: square.solution[0].y + 0.11 }
  const res = snapPiecePosition({ piece: raw, others: [], silhouette: sil, solution: square.solution })
  check('经典关卡槽位吸附', res.kind === 'slot' && near(res.x, square.solution[0].x) && near(res.y, square.solution[0].y), res)
  // 远离槽位、也远离剪影时回落到 0.5 网格
  const far = { ...square.solution[0], x: 2.12, y: 9.12 }
  const gridRes = snapPiecePosition({ piece: far, others: [], silhouette: sil, solution: square.solution })
  check('经典关卡 0.5 网格兜底', gridRes.kind === 'grid' && near(gridRes.x, 2) && near(gridRes.y, 9), gridRes)
}

// ---------------------------------------------------------------------------
// 渲染「数字 2」的剪影与彩色拼法，供目检
// ---------------------------------------------------------------------------
{
  const cellW = 460
  const cellH = 360
  const parts: string[] = []
  const draw = (cx: number, pieces: PiecePlacement[], colored: boolean) => {
    const fitted = fitLayout(pieces, cx, 190, 260, 260)
    if (colored) {
      for (const p of fitted) {
        parts.push(
          `<polygon points="${pointsToSvg(getPiecePolygon(p))}" fill="${p.color}" stroke="#FBFAF7" stroke-width="1.6" stroke-linejoin="round"/>`,
        )
      }
    } else {
      parts.push(`<path d="${multiPolygonToPath(unionPieces(fitted))}" fill="#232733" fill-rule="evenodd"/>`)
    }
  }
  draw(120, solution, false)
  draw(350, solution, true)
  parts.push(
    `<text x="20" y="30" font-family="Microsoft YaHei, sans-serif" font-size="16" font-weight="700" fill="#20242E">${level.id} ${level.title} · 剪影 / 拼法</text>`,
  )
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cellW}" height="${cellH}" viewBox="0 0 ${cellW} ${cellH}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('\n')}</svg>`
  const outDir = path.resolve('scripts/sheets')
  fs.mkdirSync(outDir, { recursive: true })
  const outFile = path.join(outDir, 'rotated-2.png')
  await sharp(Buffer.from(svg)).png().toFile(outFile)
  console.log('wrote', outFile)
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`)
  process.exit(1)
}
console.log('\nall snapping checks passed')
