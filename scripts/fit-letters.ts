/**
 * fit-letters.ts — 直接用 45° 混排七块板拟合参考截图剪影（字母与餐具）。
 *
 * 思路：
 * 1. 从截图每个单元格提取橙色掩码（阈值按色相判定，含抗锯齿边缘），归一化到 G×G。
 * 2. 由橙色面积估算世界单位到像素的缩放 k = sqrt(area / 16)。
 * 3. 枚举 7 类拼块在 8 个 45° 倍数朝向、若干微缩放、整数平移下的候选，要求 ≥82% 落在膨胀掩码内。
 * 4. 用位运算 + 模拟退火在「恰好 2 大 / 1 中 / 2 小 / 1 方 / 1 平行」约束下最大化
 *    命中并惩罚重叠与溢出，得到无重叠的七块板拟合。
 * 5. 输出 `scripts/fitted-letters.json` / `scripts/fitted-tableware.json` 与逐格对照图。
 *
 * Run: npx tsx scripts/fit-letters.ts [letters|tableware|all] [--render]
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { PIECE_COLORS, PIECE_DEFS } from '../src/engine/pieces'
import { centerPieces, cleanFloat, getOverlapInfo, getTargetSilhouette } from '../src/engine/geometry'
import { CANVAS } from '../src/engine/types'
import type { PieceId, PiecePlacement, PieceType } from '../src/engine/types'

const root = path.resolve('.')
const G = 64
const WORDS = G * G / 32
const IDS: PieceId[] = ['L1', 'L2', 'M1', 'S1', 'S2', 'Q1', 'P1']
const SLOTS: PieceType[] = ['large_triangle', 'large_triangle', 'medium_triangle', 'small_triangle', 'small_triangle', 'square', 'parallelogram']
const TYPES: PieceType[] = ['large_triangle', 'medium_triangle', 'small_triangle', 'square', 'parallelogram']
const FILES: Record<string, string> = {
  letters: 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-29T01-33-36-407Z-aa45c5b5.png',
  tableware: 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-29T01-33-36-410Z-a23ac5d2.png',
}
const matches = JSON.parse(fs.readFileSync(path.join(root, 'scripts/extra-matches.json'), 'utf-8')) as {
  group: string; n: number; score: number; bbox: [number, number, number, number]
}[]

// 可通过环境变量加大搜索力度（针对难以拟合的单元格单独重跑）
const FIT_RESTARTS = Number(process.env.FIT_RESTARTS ?? 6)
const FIT_ITER = Number(process.env.FIT_ITER ?? 6500)
const FIT_OVW = Number(process.env.FIT_OVW ?? 4.0)
const FIT_EXCESS = Number(process.env.FIT_EXCESS ?? 1.05)

function popcount(v: number): number {
  v = v - ((v >>> 1) & 0x55555555)
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333)
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
}

function toWords(mask: Uint8Array): Uint32Array {
  const out = new Uint32Array(WORDS)
  for (let i = 0; i < mask.length; i++) if (mask[i]) out[i >>> 5] |= 1 << (i & 31)
  return out
}

function wordCount(w: Uint32Array): number {
  let n = 0
  for (let i = 0; i < w.length; i++) n += popcount(w[i])
  return n
}

/** 从单元格提取橙色掩码并归一化到 G×G（按 bbox 等比缩放、居中）。 */
export function gridFromCell(buf: Buffer, channels: number, w: number, bbox: [number, number, number, number], dilate: number, size = G): Uint8Array {
  const [x0, y0, x1, y1] = bbox
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1
  const scale = Math.min(size / cw, size / ch)
  const nw = Math.max(1, Math.round(cw * scale)), nh = Math.max(1, Math.round(ch * scale))
  const ox = Math.floor((size - nw) / 2), oy = Math.floor((size - nh) / 2)
  const out = new Uint8Array(size * size)
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const sx = x0 + Math.min(cw - 1, Math.floor((x / nw) * cw))
    const sy = y0 + Math.min(ch - 1, Math.floor((y / nh) * ch))
    const i = (sy * w + sx) * channels
    const r = buf[i], g = buf[i + 1], b = buf[i + 2]
    // 橙色主体 [203,100,65]，抗锯齿边缘更浅，用色相与饱和度判定
    if (r > 150 && r - g > 45 && g - b > 12) out[(oy + y) * size + ox + x] = 1
  }
  if (dilate > 0) {
    const src = out.slice()
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (!src[y * size + x]) continue
      for (let dy = -dilate; dy <= dilate; dy++) for (let dx = -dilate; dx <= dilate; dx++) {
        if (dx * dx + dy * dy > dilate * dilate + 0.25) continue
        const nx = x + dx, ny = y + dy
        if (nx >= 0 && nx < size && ny >= 0 && ny < size) out[ny * size + nx] = 1
      }
    }
  }
  return out
}

interface Cand {
  type: PieceType
  rotation: number
  flipped: boolean
  px: number
  py: number
  k: number
  cells: Int32Array
  words: Uint32Array
  inside: number
  outside: number
  cx: number
  cy: number
}

export function localVerts(type: PieceType, rotation: number, flipped: boolean, k: number): [number, number][] {
  const rad = (rotation * Math.PI) / 180
  const c = Math.cos(rad), s = Math.sin(rad)
  return PIECE_DEFS[type].local.map((v) => {
    const vx = (flipped ? -v.x : v.x) * k
    const vy = v.y * k
    return [vx * c - vy * s, vx * s + vy * c]
  })
}

/** 相对原点的像素偏移 [dx, dy, ...]（扫描线填充多边形，中心点 (x+0.5, y+0.5)）。 */
export function relativeCells(verts: [number, number][]): Int32Array {
  let minY = Infinity, maxY = -Infinity
  for (const [, y] of verts) { minY = Math.min(minY, y); maxY = Math.max(maxY, y) }
  const out: number[] = []
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const py = y + 0.5
    const xs: number[] = []
    for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
      const [xi, yi] = verts[i], [xj, yj] = verts[j]
      if ((yi > py) !== (yj > py)) xs.push(((xj - xi) * (py - yi)) / (yj - yi) + xi)
    }
    xs.sort((a, b) => a - b)
    for (let j = 0; j + 1 < xs.length; j += 2) {
      const a = Math.ceil(xs[j] - 0.5), b = Math.floor(xs[j + 1] - 0.5)
      for (let x = a; x <= b; x++) out.push(x, y)
    }
  }
  return Int32Array.from(out)
}

function orientations(type: PieceType): { rotation: number; flipped: boolean }[] {
  if (type === 'square') return [{ rotation: 0, flipped: false }, { rotation: 45, flipped: false }]
  if (type === 'parallelogram') {
    return [0, 45, 90, 135].flatMap((rotation) => [{ rotation, flipped: false }, { rotation, flipped: true }])
  }
  // 等腰直角三角形的镜像等价于旋转，仅需 8 个朝向
  return [0, 45, 90, 135, 180, 225, 270, 315].map((rotation) => ({ rotation, flipped: false }))
}

function enumerateCandidates(type: PieceType, target: Uint8Array, dilated: Uint8Array, k: number, step = 1, minInside = 0.80): Cand[] {
  const out: Cand[] = []
  const seen = new Set<string>()
  const minX = 0, maxX = G - 1, minY = 0, maxY = G - 1
  for (const ori of orientations(type)) {
    const rel = relativeCells(localVerts(type, ori.rotation, ori.flipped, k))
    const n = rel.length / 2
    if (!n) continue
    let rx0 = Infinity, rx1 = -Infinity, ry0 = Infinity, ry1 = -Infinity
    for (let i = 0; i < n; i++) {
      const x = rel[i * 2], y = rel[i * 2 + 1]
      rx0 = Math.min(rx0, x); rx1 = Math.max(rx1, x)
      ry0 = Math.min(ry0, y); ry1 = Math.max(ry1, y)
    }
    for (let py = minY - ry0; py <= maxY - ry1; py += step) {
      for (let px = minX - rx0; px <= maxX - rx1; px += step) {
        const cells = new Int32Array(n)
        let inside = 0, sx = 0, sy = 0, valid = true
        for (let i = 0; i < n; i++) {
          const x = px + rel[i * 2], y = py + rel[i * 2 + 1]
          if (x < 0 || x >= G || y < 0 || y >= G) { valid = false; break }
          const idx = y * G + x
          cells[i] = idx
          sx += x; sy += y
          if (dilated[idx]) inside++
        }
        if (!valid) continue
        if (inside / n < minInside) continue
        let realInside = 0
        for (let i = 0; i < cells.length; i++) if (target[cells[i]]) realInside++
        const words = new Uint32Array(WORDS)
        for (let i = 0; i < cells.length; i++) words[cells[i] >>> 5] |= 1 << (cells[i] & 31)
        const sig = `${ori.rotation}:${ori.flipped}:${px}:${py}:${k.toFixed(3)}`
        if (seen.has(sig)) continue
        seen.add(sig)
        out.push({
          type, rotation: ori.rotation, flipped: ori.flipped, px, py, k,
          cells, words, inside: realInside, outside: cells.length - realInside,
          cx: sx / cells.length, cy: sy / cells.length,
        })
      }
    }
  }
  return out
}

function makeRng(seed: number) {
  let s = seed >>> 0
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x100000000 }
}

/** 候选索引按质心距离排序，便于局部扰动。 */
function neighborsByDistance(list: Cand[], idx: number, limit: number): number[] {
  const c = list[idx]
  const arr: { j: number; d: number }[] = []
  for (let j = 0; j < list.length; j++) {
    if (j === idx) continue
    const o = list[j]
    const d = (o.cx - c.cx) ** 2 + (o.cy - c.cy) ** 2 + (o.rotation === c.rotation ? 0 : 6)
    arr.push({ j, d })
  }
  arr.sort((a, b) => a.d - b.d)
  return arr.slice(0, limit).map((x) => x.j)
}

/** MRV 回溯：按「候选最少的橙色像素」优先分支，寻找七块板零重叠高覆盖拼法。 */
function solveBeam(target: Uint8Array, dilated: Uint8Array, k: number): { pieces: PiecePlacement[]; iou: number; score: number } {
  const all: Cand[] = []
  for (const t of TYPES) {
    // 真实七巧板拼法中每块板完全落在剪影内，只需保留几乎全在掩码内的候选
    const list = enumerateCandidates(t, target, dilated, k, 1, 0.93)
    list.sort((a, b) => b.inside - a.inside)
    all.push(...list.slice(0, t === 'large_triangle' ? 500 : 1600))
  }
  if (process.env.FIT_DEBUG) console.log('  mrv cands', all.length)

  const cellCands: number[][] = Array.from({ length: G * G }, () => [])
  for (let i = 0; i < all.length; i++) for (const cell of all[i].cells) cellCands[cell].push(i)
  // 按静态候选数从少到多排列目标像素，模拟 MRV
  const orderedCells = Array.from({ length: G * G }, (_, i) => i)
    .filter((i) => target[i] && cellCands[i].length > 0)
    .sort((a, b) => cellCands[a].length - cellCands[b].length)
    .slice(0, 120)

  const remaining: Record<PieceType, number> = {
    large_triangle: 2, medium_triangle: 1, small_triangle: 2, square: 1, parallelogram: 1,
  }
  const used = new Uint8Array(G * G)
  const chosen: Cand[] = []
  const NODE_LIMIT = 12000
  let nodes = 0
  let bestGain = -1, bestChosen: Cand[] | null = null

  const gainOf = (c: Cand) => c.inside - 1.1 * c.outside
  const search = (gain: number, placed: number): void => {
    if (++nodes > NODE_LIMIT) return
    if (placed === 7) {
      if (gain > bestGain) { bestGain = gain; bestChosen = [...chosen] }
      return
    }
    // 找候选最少的未覆盖橙色像素
    let cell = -1, feasible: number[] | null = null
    for (const c of orderedCells) {
      if (used[c]) continue
      const list = cellCands[c].filter((i) => remaining[all[i].type] > 0 && !all[i].cells.some((x) => used[x]))
      if (list.length) {
        cell = c
        feasible = list
        if (list.length <= 3) break
      }
    }
    if (cell < 0 || !feasible) return
    feasible.sort((a, b) => gainOf(all[b]) - gainOf(all[a]))
    const branch = feasible.slice(0, 20)
    for (const i of branch) {
      const c = all[i]
      remaining[c.type]--
      chosen.push(c)
      for (const x of c.cells) used[x] = 1
      search(gain + gainOf(c), placed + 1)
      for (const x of c.cells) used[x] = 0
      chosen.pop()
      remaining[c.type]++
      if (nodes > NODE_LIMIT) return
    }
  }
  search(0, 0)
  const final = bestChosen as Cand[] | null
  if (!final) return { pieces: [], iou: 0, score: 0 }
  const ordered = [...final].sort((a, b) => SLOTS.indexOf(a.type) - SLOTS.indexOf(b.type))
  const pieces = ordered.map((c, idx) => ({
    id: IDS[idx], type: c.type,
    x: cleanFloat((c.px - G / 2) / c.k), y: cleanFloat((c.py - G / 2) / c.k),
    rotation: c.rotation, flipped: c.flipped, color: PIECE_COLORS[IDS[idx]],
  }))
  return { pieces: centerPieces(pieces, CANVAS.targetCenterX, CANVAS.targetCenterY), iou: 0, score: bestGain }
}

function solveOne(target: Uint8Array, dilated: Uint8Array, kBase: number, seed: number): { pieces: PiecePlacement[]; iou: number; score: number } {
  const byType = new Map<PieceType, Cand[]>()
  for (const scale of [0.94, 0.98, 1.02, 1.06]) {
    const k = kBase * scale
    for (const t of TYPES) {
      const list = enumerateCandidates(t, target, dilated, k, 1)
      if (!byType.has(t)) byType.set(t, [])
      byType.get(t)!.push(...list)
    }
  }
  if (process.env.FIT_DEBUG) console.log('  cands', [...byType].map(([t, l]) => `${t[0]}=${l.length}`).join(' '))
  for (const [t, list] of byType) {
    list.sort((a, b) => b.inside - a.inside)
    // 保留覆盖质量最好的候选，同时按位置分桶保证空间多样性
    const keep = new Map<string, Cand>()
    const cap = t === 'large_triangle' ? 1500 : 1000
    for (const c of list) {
      const key = `${Math.round(c.cx / 4)}:${Math.round(c.cy / 4)}:${c.rotation}:${c.k.toFixed(3)}`
      const prev = keep.get(key)
      if (!prev || c.inside > prev.inside) keep.set(key, c)
    }
    byType.set(t, [...keep.values()].sort((a, b) => b.inside - a.inside).slice(0, cap))
  }

  // 预计算每个候选的邻居索引
  const neighborMap = new Map<Cand, number[]>()
  for (const [t, list] of byType) {
    for (let i = 0; i < list.length; i++) neighborMap.set(list[i], neighborsByDistance(list, i, 40))
  }

  const cover = new Uint16Array(G * G)
  const evaluate = (): number => {
    let hit = 0, over = 0, excess = 0
    for (let i = 0; i < G * G; i++) {
      const c = cover[i]
      if (!c) continue
      if (target[i]) {
        hit++
        if (c > 1) over += c - 1
      } else excess++
    }
    return hit - FIT_OVW * over - FIT_EXCESS * excess
  }
  const iouOf = (): number => {
    let inter = 0, union = 0
    for (let i = 0; i < G * G; i++) {
      const c = cover[i] > 0 ? 1 : 0
      if (c && target[i]) inter++
      if (c || target[i]) union++
    }
    return union ? inter / union : 0
  }
  const add = (c: Cand, sign: number) => {
    for (let i = 0; i < c.cells.length; i++) cover[c.cells[i]] += sign
  }

  const rng = makeRng(seed)
  const RESTARTS = FIT_RESTARTS, ITER = FIT_ITER
  let bestScore = -Infinity, bestIou = 0, bestState: Cand[] | null = null

  for (let r = 0; r < RESTARTS; r++) {
    const state: Cand[] = []
    for (const t of SLOTS) {
      const list = byType.get(t)!
      let best: Cand | null = null, bestVal = -Infinity
      const pool = list.slice(0, Math.min(220, list.length))
      for (let tries = 0; tries < pool.length; tries++) {
        const c = pool[Math.floor(rng() * pool.length)]
        let val = c.inside - 4.0 * c.outside
        for (const cell of c.cells) if (cover[cell]) val -= 5.0
        if (r === 0) val += c.inside * 0.10
        if (val > bestVal) { bestVal = val; best = c }
      }
      if (!best) break
      state.push(best)
      add(best, 1)
    }
    if (state.length !== 7) {
      for (const c of state) add(c, -1)
      continue
    }
    let cur = evaluate()
    if (cur > bestScore) { bestScore = cur; bestIou = iouOf(); bestState = [...state] }

    for (let it = 0; it < ITER; it++) {
      const slot = Math.floor(rng() * 7)
      const old = state[slot]
      const list = byType.get(old.type)!
      const near = neighborMap.get(old)!
      let next: Cand
      if (rng() < 0.88 && near.length) {
        next = list[near[Math.floor(rng() * near.length)]]
      } else {
        next = list[Math.floor(rng() * Math.min(240, list.length))]
      }
      if (next === old) continue
      add(old, -1)
      add(next, 1)
      const val = evaluate()
      const temp = 6 * (1 - it / ITER) + 0.15
      if (val >= cur || rng() < Math.exp((val - cur) / temp)) {
        cur = val
        state[slot] = next
        if (cur > bestScore) { bestScore = cur; bestIou = iouOf(); bestState = [...state] }
      } else {
        add(next, -1)
        add(old, 1)
      }
    }
    for (const c of state) add(c, -1)
  }
  if (!bestState) return { pieces: [], iou: 0, score: 0 }
  const pieces = bestState.map((c, idx) => ({
    id: IDS[idx],
    type: c.type,
    x: cleanFloat((c.px - G / 2) / c.k),
    y: cleanFloat((c.py - G / 2) / c.k),
    rotation: c.rotation,
    flipped: c.flipped,
    color: PIECE_COLORS[IDS[idx]],
  }))
  return { pieces: centerPieces(pieces, CANVAS.targetCenterX, CANVAS.targetCenterY), iou: bestIou, score: bestScore }
}

/** 与 gridFromCell 相同归一化方式，把七块板轮廓栅格化到 size×size 并与 target 比较 IoU。 */
export function verifyIoU(pieces: PiecePlacement[], target: Uint8Array, size = G): number {
  const polys = getTargetSilhouette(pieces).flatMap((poly) => poly)
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const ring of polys) for (const [x, y] of ring) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y) }
  const w = maxX - minX, h = maxY - minY
  const scale = Math.min(size / w, size / h)
  const nw = Math.max(1, Math.round(w * scale)), nh = Math.max(1, Math.round(h * scale))
  const ox = Math.floor((size - nw) / 2), oy = Math.floor((size - nh) / 2)
  const mask = new Uint8Array(size * size)
  for (let y = 0; y < nh; y++) {
    const py = minY + ((y + 0.5) / nh) * h
    const xs: number[] = []
    for (const ring of polys) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j]
        if ((yi > py) !== (yj > py)) xs.push(((xj - xi) * (py - yi)) / (yj - yi) + xi)
      }
    }
    xs.sort((a, b) => a - b)
    const gy = oy + y
    if (gy < 0 || gy >= size) continue
    for (let j = 0; j + 1 < xs.length; j += 2) {
      const a = Math.max(0, Math.ceil(((xs[j] - minX) / w) * nw + ox - 0.5))
      const b = Math.min(size - 1, Math.floor(((xs[j + 1] - minX) / w) * nw + ox - 0.5))
      for (let x = a; x <= b; x++) mask[gy * size + x] = 1
    }
  }
  let inter = 0, union = 0
  for (let i = 0; i < size * size; i++) {
    if (mask[i] && target[i]) inter++
    if (mask[i] || target[i]) union++
  }
  return inter / union
}

/** 坐标下降连续精修：用精确多边形重叠约束，最大化高分辨率剪影 IoU。 */
export function polish(pieces: PiecePlacement[], target: Uint8Array, weight = 2.0): { pieces: PiecePlacement[]; iou: number; overlap: number } {
  const H = 96
  let cur = pieces.map((p) => ({ ...p }))
  const objective = (ps: PiecePlacement[]): { score: number; iou: number; overlap: number } => {
    const overlap = getOverlapInfo(ps).total
    const iou = verifyIoU(ps, target, H)
    return { score: iou - weight * overlap, iou, overlap }
  }
  let best = objective(cur)
  for (const step of [0.35, 0.18, 0.09, 0.045]) {
    for (let pass = 0; pass < 2; pass++) {
      let improved = false
      for (let slot = 0; slot < 7; slot++) {
        const base = cur[slot]
        const trials: PiecePlacement[] = []
        for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step], [step, step], [-step, -step], [step, -step], [-step, step]]) {
          trials.push({ ...base, x: cleanFloat(base.x + dx), y: cleanFloat(base.y + dy) })
        }
        for (const rotation of [0, 45, 90, 135, 180, 225, 270, 315]) {
          if (rotation !== base.rotation) trials.push({ ...base, rotation })
        }
        if (base.type === 'parallelogram') trials.push({ ...base, flipped: !base.flipped })
        for (const cand of trials) {
          const next = cur.map((p, i) => i === slot ? cand : p)
          const val = objective(next)
          if (val.score > best.score + 1e-5) {
            best = val
            cur = next
            improved = true
          }
        }
      }
      if (!improved) break
    }
  }
  return { pieces: cur, iou: best.iou, overlap: best.overlap }
}

async function main() {
  const groups = process.argv[2] && process.argv[2] !== 'all' && !process.argv[2].startsWith('--') ? [process.argv[2]] : ['letters', 'tableware']
  const render = process.argv.includes('--render')
  const onlyIdx = process.argv.find((a) => a.startsWith('--only='))?.slice(7)?.split(',').map(Number)

  for (const group of groups) {
    const { data, info } = await sharp(FILES[group]).raw().toBuffer({ resolveWithObject: true })
    const items = matches.filter((m) => m.group === group && (!onlyIdx || onlyIdx.includes(m.n)))
    const outFile = `scripts/fitted-${group}.json`
    // 只重跑部分单元格时，保留同组其他已有结果
    const prev: { group: string; n: number; iou: number; pieces: PiecePlacement[] }[] = onlyIdx && fs.existsSync(path.join(root, outFile))
      ? (JSON.parse(fs.readFileSync(path.join(root, outFile), 'utf-8')) as { group: string; n: number; iou: number; pieces: PiecePlacement[] }[])
          .filter((x) => x.group === group && !onlyIdx.includes(x.n))
      : []
    const out: { group: string; n: number; iou: number; pieces: PiecePlacement[] }[] = [...prev]
    for (const m of items) {
      const target = gridFromCell(data, info.channels, info.width!, m.bbox, 0)
      const targetHi = gridFromCell(data, info.channels, info.width!, m.bbox, 0, 96)
      const dilated = gridFromCell(data, info.channels, info.width!, m.bbox, 1)
      const orange = target.reduce((a, b) => a + b, 0)
      const kBase = Math.sqrt(orange / 16)
      const res = solveOne(target, dilated, kBase, 10007 + m.n * 97 + (group === 'letters' ? 0 : 5000))
      const pre = res.pieces.length ? verifyIoU(res.pieces, targetHi, 96) : 0
      // 多档重叠惩罚精修：只接受重叠 ≤ 0.06 的合法解，取 IoU 最高者
      let bestValid: { iou: number; pieces: PiecePlacement[] } | null = null
      const preOv = res.pieces.length ? getOverlapInfo(res.pieces).total : -1
      if (res.pieces.length && preOv <= 0.06) bestValid = { iou: pre, pieces: res.pieces }
      if (res.pieces.length) {
        for (const w of [2.0, 6.0, 12.0]) {
          const p = polish(res.pieces, targetHi, w)
          if (p.overlap <= 0.06 && (!bestValid || p.iou > bestValid.iou)) bestValid = { iou: p.iou, pieces: p.pieces }
        }
      }
      const final = bestValid ?? { iou: pre, pieces: res.pieces }
      const finalOv = bestValid ? getOverlapInfo(bestValid.pieces).total : preOv
      console.log(`${group}#${m.n}: iou=${final.iou.toFixed(3)} pre=${pre.toFixed(3)} overlap=${finalOv.toFixed(4)} ${bestValid ? '' : 'INVALID '}k=${kBase.toFixed(2)}`)
      out.push({ group, n: m.n, iou: final.iou, pieces: final.pieces })
    }
    out.sort((a, b) => a.n - b.n)
    fs.writeFileSync(path.join(root, outFile), JSON.stringify(out, null, 2))
    console.log('saved', outFile, out.length)
  }
  if (render) await renderSheet(groups.flatMap((g) => JSON.parse(fs.readFileSync(path.join(root, `scripts/fitted-${g}.json`), 'utf-8'))))
}

async function renderSheet(items: { group: string; n: number; iou: number; pieces: PiecePlacement[] }[]) {
  const { fitLayout, multiPolygonToPath, unionPieces } = await import('../src/engine/geometry')
  const cols = 7, cellW = 200, cellH = 170
  for (const group of ['letters', 'tableware']) {
    const cur = items.filter((m) => m.group === group)
    if (!cur.length) continue
    const rows = Math.ceil(cur.length / cols)
    const parts: string[] = []
    for (let i = 0; i < cur.length; i++) {
      const m = cur[i]
      const ox = (i % cols) * cellW, oy = Math.floor(i / cols) * cellH
      parts.push(`<rect x="${ox + 4}" y="${oy + 4}" width="${cellW - 8}" height="${cellH - 8}" rx="10" fill="#FBFAF7" stroke="#ECEAE4"/>`)
      parts.push(`<text x="${ox + 12}" y="${oy + 22}" font-family="Consolas, monospace" font-size="12" fill="#20242E">${group}#${m.n} ${m.iou.toFixed(2)}</text>`)
      const [x0, y0, x1, y1] = matches.find((x) => x.group === group && x.n === m.n)!.bbox
      const buf = await sharp(FILES[group]).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).png().toBuffer()
      parts.push(`<image x="${ox + 10}" y="${oy + 30}" width="86" height="110" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,${buf.toString('base64')}"/>`)
      if (m.pieces.length) {
        const sil = fitLayout(m.pieces, ox + 152, oy + 88, 84, 110)
        parts.push(`<path d="${multiPolygonToPath(unionPieces(sil))}" fill="#20242E" fill-rule="evenodd"/>`)
      }
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cellW}" height="${rows * cellH}" viewBox="0 0 ${cols * cellW} ${rows * cellH}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('\n')}</svg>`
    const out = path.join(root, `scripts/sheets/fitted-${group}.png`)
    await sharp(Buffer.from(svg)).png().toFile(out)
    console.log('sheet', out)
  }
}

if (process.argv[1]?.endsWith('fit-letters.ts')) main()
