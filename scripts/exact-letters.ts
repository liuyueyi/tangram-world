/**
 * exact-letters.ts — 把参考截图剪影轮廓转成精确多边形，用经典七巧板递归差集求解器还原七块板。
 *
 * 流程：
 * 1. 提取每格橙色掩码的边界环，RDP 简化为 45°/90° 多边形，按面积缩放到世界坐标（总面积 16）。
 * 2. 枚举每类拼块在 8 个 45° 朝向、顶点对齐轮廓顶点的所有「几乎完全在剪影内」的放置。
 * 3. MRV 递归：选候选最少的拼块，放置后用 polygon-clipping 做差集，直到 7 块板铺满剪影。
 * 4. 输出 `scripts/exact-letters.json` / `scripts/exact-tableware.json` 与逐格对照图。
 *
 * Run: npx tsx scripts/exact-letters.ts [letters|tableware|all] [--render]
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import polygonClipping from 'polygon-clipping'
import { PIECE_COLORS, PIECE_DEFS } from '../src/engine/pieces'
import { centerPieces, cleanFloat, getOverlapInfo, multiPolygonArea } from '../src/engine/geometry'
import { CANVAS } from '../src/engine/types'
import type { MultiPolygon, PieceId, PiecePlacement, PieceType, Polygon, Ring } from '../src/engine/types'
import { polish, relativeCells, verifyIoU } from './fit-letters'

const root = path.resolve('.')
const G = 64
const IDS: PieceId[] = ['L1', 'L2', 'M1', 'S1', 'S2', 'Q1', 'P1']
const TYPES: PieceType[] = ['large_triangle', 'large_triangle', 'medium_triangle', 'small_triangle', 'small_triangle', 'square', 'parallelogram']
const FILES: Record<string, string> = {
  letters: 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-29T01-33-36-407Z-aa45c5b5.png',
  tableware: 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-29T01-33-36-410Z-a23ac5d2.png',
}
const matches = JSON.parse(fs.readFileSync(path.join(root, 'scripts/extra-matches.json'), 'utf-8')) as {
  group: string; n: number; score: number; bbox: [number, number, number, number]
}[]

const PAD = 2
const areaOf = (mp: MultiPolygon): number => multiPolygonArea(mp)

function rdp(arr: [number, number][], eps: number): [number, number][] {
  if (arr.length <= 2) return arr
  let maxD = 0, idx = 0
  const [ax, ay] = arr[0], [bx, by] = arr[arr.length - 1]
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1
  for (let i = 1; i < arr.length - 1; i++) {
    const d = Math.abs((arr[i][0] - ax) * dy - (arr[i][1] - ay) * dx) / len
    if (d > maxD) { maxD = d; idx = i }
  }
  if (maxD <= eps) return [arr[0], arr[arr.length - 1]]
  return [...rdp(arr.slice(0, idx + 1), eps).slice(0, -1), ...rdp(arr.slice(idx), eps)]
}

function signedArea(ring: [number, number][]): number {
  let s = 0
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % ring.length]
    s += x0 * y1 - x1 * y0
  }
  return s / 2
}

/** 将环的每条边吸附到最近的 45° 方向，再以相邻直线交点重建顶点，得到精确 45° 多边形。 */
function snapRing45(ring: [number, number][]): [number, number][] {
  // 去掉过短边与重复点
  const pts: [number, number][] = []
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length]
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.8) pts.push(p)
  }
  if (pts.length < 3) return ring
  const lines = pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length]
    const ang = Math.atan2(q[1] - p[1], q[0] - p[0])
    const snapped = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4)
    return { mx: (p[0] + q[0]) / 2, my: (p[1] + q[1]) / 2, dx: Math.cos(snapped), dy: Math.sin(snapped) }
  })
  const out: [number, number][] = []
  for (let i = 0; i < lines.length; i++) {
    const P = lines[(i - 1 + lines.length) % lines.length]
    const L = lines[i]
    const det = P.dx * L.dy - P.dy * L.dx
    if (Math.abs(det) < 1e-6) { out.push([L.mx, L.my]); continue }
    const t = ((L.mx - P.mx) * L.dy - (L.my - P.my) * L.dx) / det
    out.push([P.mx + P.dx * t, P.my + P.dy * t])
  }
  return out
}

/** 从橙色掩码提取边界环并 RDP 简化，返回像素坐标的环列表。 */
function extractLoops(data: Buffer, channels: number, w: number, bbox: [number, number, number, number]): { loops: [number, number][][]; area: number; k: number } {
  const [x0, y0, x1, y1] = bbox
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1
  const W = cw + 2 * PAD, H = ch + 2 * PAD
  const mask = new Uint8Array(W * H)
  let area = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = x0 - PAD + x, sy = y0 - PAD + y
    const i = (sy * w + sx) * channels
    const r = data[i], g = data[i + 1], b = data[i + 2]
    // 严格橙色阈值（主体 [203,100,65]），避免抗锯齿浅边把细缝/镂空粘住
    if (r > 170 && r - g > 85 && g - b > 25) { mask[y * W + x] = 1; area++ }
  }
  const at = (x: number, y: number) => x >= 0 && x < W && y >= 0 && y < H && mask[y * W + x] === 1
  const key = (x: number, y: number) => `${x},${y}`
  const edges = new Map<string, [number, number][]>()
  const addEdge = (ax: number, ay: number, bx: number, by: number) => {
    const k = key(ax, ay)
    if (!edges.has(k)) edges.set(k, [])
    edges.get(k)!.push([bx, by])
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!at(x, y)) continue
    if (!at(x, y - 1)) addEdge(x, y, x + 1, y)
    if (!at(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1)
    if (!at(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1)
    if (!at(x - 1, y)) addEdge(x, y + 1, x, y)
  }
  const loops: [number, number][][] = []
  for (const [start, targets] of edges) {
    while (targets.length) {
      const [sx, sy] = start.split(',').map(Number)
      const loop: [number, number][] = [[sx, sy]]
      let [cx, cy] = targets.pop()!
      loop.push([cx, cy])
      while (key(cx, cy) !== key(sx, sy)) {
        const nxt = edges.get(key(cx, cy))
        if (!nxt || !nxt.length) break
        const [nx, ny] = nxt.pop()!
        loop.push([nx, ny])
        cx = nx; cy = ny
      }
      if (loop.length > 8) loops.push(loop)
    }
  }
  // 简化每个闭合环
  const simp = loops.map((loop) => {
    const open = loop.slice(0, -1)
    let far = 0, farD = 0
    for (let i = 1; i < open.length; i++) {
      const d = Math.hypot(open[i][0] - open[0][0], open[i][1] - open[0][1])
      if (d > farD) { farD = d; far = i }
    }
    const eps = 1.1
    const ring = [...rdp(open.slice(0, far + 1), eps).slice(0, -1), ...rdp(open.slice(far), eps).slice(0, -1)]
    const shifted = ring.map(([x, y]) => [x - PAD, y - PAD] as [number, number])
    return process.env.NO_SNAP ? shifted : snapRing45(shifted)
  })
  return { loops: simp, area, k: Math.sqrt(area / 16) }
}

function pointInRing(pt: [number, number], ring: [number, number][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** 一维格点拟合：x = off + u * (a + b/√2)，b ∈ [-4,4]，返回最优偏移与 RMS 误差。 */
function fitOffset1D(vals: number[], u: number): { off: number; err: number } {
  const S2 = Math.SQRT2
  const evalOff = (off: number): number => {
    let s = 0
    for (const v of vals) {
      let e = Infinity
      for (let b = -4; b <= 4; b++) {
        const t = (v - u * b / S2 - off) / u
        const cand = off + u * (Math.round(t) + b / S2)
        const d = Math.abs(cand - v)
        if (d < e) e = d
      }
      s += e * e
    }
    return Math.sqrt(s / vals.length)
  }
  let bestOff = 0, bestErr = Infinity
  const step = u / 120
  for (let off = 0; off < u; off += step) {
    const err = evalOff(off)
    if (err < bestErr) { bestErr = err; bestOff = off }
  }
  for (let off = bestOff - step; off <= bestOff + step; off += step / 20) {
    const err = evalOff(off)
    if (err < bestErr) { bestErr = err; bestOff = off }
  }
  return { off: bestOff, err: bestErr }
}

function snap1D(v: number, u: number, off: number): number {
  const S2 = Math.SQRT2
  let best = v, bestD = Infinity
  for (let b = -4; b <= 4; b++) {
    const t = (v - u * b / S2 - off) / u
    const cand = off + u * (Math.round(t) + b / S2)
    const d = Math.abs(cand - v)
    if (d < bestD) { bestD = d; best = cand }
  }
  return best
}

/** 将 45° 轮廓顶点吸附到七巧板 45° 格点（单位由多边形面积确定）。 */
function snapLoopsToLattice(loops: [number, number][][]): [number, number][][] {
  // 计算净面积（外环减孔洞）以确定格点单位
  const rings = loops.map((r) => ({ r, area: Math.abs(signedArea(r)) }))
  let net = 0
  for (let i = 0; i < rings.length; i++) {
    const isHole = rings.some((o, j) => j !== i && o.area > rings[i].area && pointInRing(rings[i].r[0], o.r))
    net += isHole ? -rings[i].area : rings[i].area
  }
  const u0 = Math.sqrt(Math.max(net, 1) / 16)
  const xs: number[] = [], ys: number[] = []
  for (const loop of loops) for (const [x, y] of loop) { xs.push(x); ys.push(y) }
  // 单位 u 由总面积严格确定（七块板总面积 16），只拟合偏移，避免尺度漂移
  const u = u0
  const fx = fitOffset1D(xs, u), fy = fitOffset1D(ys, u)
  const best = { u, ox: fx.off, oy: fy.off, err: fx.err * fx.err + fy.err * fy.err }
  if (process.env.EXACT_DEBUG) console.log(`  lattice u=${best.u.toFixed(3)} (u0=${u0.toFixed(3)}) rms=${Math.sqrt(best.err / 2).toFixed(3)}px`)
  // 直接输出世界坐标：顶点严格落在 a + b/√2 格点上，后续不再二次缩放
  return loops.map((ring) =>
    ring.map(([x, y]) => [
      (snap1D(x, best.u, best.ox) - best.ox) / best.u,
      (snap1D(y, best.u, best.oy) - best.oy) / best.u,
    ] as [number, number]),
  )
}

/** 将像素环（或已吸附格点的世界坐标环）转成世界坐标 MultiPolygon，正确嵌套孔洞。 */
function loopsToTarget(loops: [number, number][][], k: number, alreadyWorld = false): MultiPolygon {
  const all = loops.flat()
  const minX = Math.min(...all.map((p) => p[0])), maxX = Math.max(...all.map((p) => p[0]))
  const minY = Math.min(...all.map((p) => p[1])), maxY = Math.max(...all.map((p) => p[1]))
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2
  const rings = loops.map((ring) => ring.map(([x, y]) => [x - cx, y - cy] as [number, number]))
  const areas = rings.map((ring) => Math.abs(signedArea(ring)))
  // 每个环归属到包含它的最小面积外环（无则自身为外环）
  const parent = rings.map((ring, i) => {
    let best = -1, bestArea = Infinity
    for (let j = 0; j < rings.length; j++) {
      if (i === j || areas[j] <= areas[i]) continue
      if (pointInRing(ring[0], rings[j]) && areas[j] < bestArea) { best = j; bestArea = areas[j] }
    }
    return best
  })
  const outerIdx = rings.map((_, i) => i).filter((i) => parent[i] < 0 && areas[i] > 0.5)
  const polys: Polygon[] = outerIdx.map((oi) => {
    const outer = areas[oi]
    const a = signedArea(rings[oi])
    const outerRing = a > 0 ? rings[oi] : [...rings[oi]].reverse()
    const holes: Ring[] = []
    for (let i = 0; i < rings.length; i++) {
      if (parent[i] !== oi) continue
      const h = rings[i]
      const ha = signedArea(h)
      holes.push(ha < 0 ? h : [...h].reverse())
    }
    void outer
    return [outerRing as Ring, ...holes]
  })
  const netArea = polys.reduce((s, poly) => {
    const outer = Math.abs(signedArea(poly[0] as unknown as [number, number][]))
    const holes = poly.slice(1).reduce((hs, ring) => hs + Math.abs(signedArea(ring as unknown as [number, number][])), 0)
    return s + outer - holes
  }, 0)
  const scale = alreadyWorld ? 1 : Math.sqrt(16 / netArea)
  void k
  return polys.map((poly) => poly.map((ring) => ring.map(([x, y]) => [x * scale, y * scale] as [number, number])) as Polygon)
}

function piecePoly(type: PieceType, rotation: number, flipped: boolean, x: number, y: number): Polygon {
  const rad = (rotation * Math.PI) / 180
  const c = Math.cos(rad), s = Math.sin(rad)
  const ring: Ring = PIECE_DEFS[type].local.map((v) => {
    const lx = flipped ? -v.x : v.x, ly = v.y
    return [x + lx * c - ly * s, y + lx * s + ly * c] as [number, number]
  })
  return [ring]
}

function orientations(type: PieceType): { rotation: number; flipped: boolean }[] {
  if (type === 'square') return [{ rotation: 0, flipped: false }, { rotation: 45, flipped: false }]
  if (type === 'parallelogram') return [0, 45, 90, 135].flatMap((rotation) => [{ rotation, flipped: false }, { rotation, flipped: true }])
  return [0, 45, 90, 135, 180, 225, 270, 315].map((rotation) => ({ rotation, flipped: false }))
}

interface Cand {
  type: PieceType
  rotation: number
  flipped: boolean
  x: number
  y: number
  poly: Polygon
  outside: number
}

/** 枚举顶点对齐轮廓顶点、且几乎完全落在剪影内的放置。 */
interface RasterCtx {
  mask: Uint8Array
  dil: Uint8Array
  minX: number
  minY: number
  k: number // 世界单位 → 栅格像素
  ox: number
  oy: number
}

/** 将目标 MultiPolygon 栅格化到 G×G 并膨胀 1px，用于候选放置的快速预筛。 */
function makeRasterCtx(target: MultiPolygon): RasterCtx {
  const all = target.flatMap((poly) => poly).flat()
  const minX = Math.min(...all.map((p) => p[0])), maxX = Math.max(...all.map((p) => p[0]))
  const minY = Math.min(...all.map((p) => p[1])), maxY = Math.max(...all.map((p) => p[1]))
  const k = Math.min(G / (maxX - minX), G / (maxY - minY))
  const ox = Math.floor((G - (maxX - minX) * k) / 2), oy = Math.floor((G - (maxY - minY) * k) / 2)
  const mask = new Uint8Array(G * G)
  const polys = target.flatMap((poly) => poly)
  for (let y = 0; y < G; y++) {
    const wy = minY + (y + 0.5 - oy) / k
    const xs: number[] = []
    for (const ring of polys) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j]
        if ((yi > wy) !== (yj > wy)) xs.push(((xj - xi) * (wy - yi)) / (yj - yi) + xi)
      }
    }
    xs.sort((a, b) => a - b)
    for (let j = 0; j + 1 < xs.length; j += 2) {
      const a = Math.max(0, Math.ceil((xs[j] - minX) * k + ox - 0.5))
      const b = Math.min(G - 1, Math.floor((xs[j + 1] - minX) * k + ox - 0.5))
      for (let x = a; x <= b; x++) mask[y * G + x] = 1
    }
  }
  const dil = mask.slice()
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    if (!mask[y * G + x]) continue
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy
      if (nx >= 0 && nx < G && ny >= 0 && ny < G) dil[ny * G + nx] = 1
    }
  }
  return { mask, dil, minX, minY, k, ox, oy }
}

function candidates(type: PieceType, target: MultiPolygon, epsOut: number, anchorStep = 0.7, ctx?: RasterCtx): Cand[] {
  // 拼块顶点既可能对齐轮廓顶点，也可能落在轮廓边中段（T 形接点），故沿边按步长采样
  const verts: [number, number][] = []
  for (const poly of target) for (const ring of poly) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const steps = Math.max(1, Math.ceil(len / anchorStep))
      for (let s = 0; s < steps; s++) {
        const t = s / steps
        verts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      }
    }
  }
  const out: Cand[] = []
  const seen = new Set<string>()
  const local = PIECE_DEFS[type].local
  for (const { rotation, flipped } of orientations(type)) {
    const rad = (rotation * Math.PI) / 180
    const c = Math.cos(rad), s = Math.sin(rad)
    const rlocal = local.map((v) => {
      const lx = flipped ? -v.x : v.x, ly = v.y
      return [lx * c - ly * s, lx * s + ly * c] as [number, number]
    })
    // 预计算该朝向在栅格空间的相对偏移，避免每个平移位置重复栅格化
    const relGrid = ctx ? relativeCells(rlocal.map(([vx, vy]) => [vx * ctx.k, vy * ctx.k])) : null
    for (const [vx, vy] of rlocal) {
      for (const [tx, ty] of verts) {
        const x = tx - vx, y = ty - vy
        const sig = `${x.toFixed(2)},${y.toFixed(2)},${rotation},${flipped}`
        if (seen.has(sig)) continue
        seen.add(sig)
        if (ctx && relGrid) {
          // 快速栅格预筛：拼块栅格化后至少 88% 落在膨胀目标掩码内才进入精确几何校验
          const n = relGrid.length / 2
          if (!n) continue
          const baseX = Math.round((x - ctx.minX) * ctx.k + ctx.ox)
          const baseY = Math.round((y - ctx.minY) * ctx.k + ctx.oy)
          let inside = 0
          for (let i = 0; i < n; i++) {
            const px = baseX + relGrid[i * 2], py = baseY + relGrid[i * 2 + 1]
            if (px >= 0 && px < G && py >= 0 && py < G && ctx.dil[py * G + px]) inside++
          }
          if (inside / n < 0.88) continue
        }
        const poly = piecePoly(type, rotation, flipped, x, y)
        let outside = 0
        try { outside = areaOf(polygonClipping.difference(poly, target)) } catch { continue }
        if (outside > epsOut) continue
        out.push({ type, rotation, flipped, x, y, poly, outside })
      }
    }
  }
  return out
}

function solveTarget(target: MultiPolygon, epsOut: number, nodeLimit = 12000, timeLimitMs = 6000, overlapTol = 0.08, anchorStep = 0.7): Cand[] | null {
  const byType = new Map<PieceType, Cand[]>()
  const ctx = makeRasterCtx(target)
  for (const t of ['large_triangle', 'medium_triangle', 'small_triangle', 'square', 'parallelogram'] as PieceType[]) {
    byType.set(t, candidates(t, target, epsOut, anchorStep, ctx))
  }
  if (process.env.EXACT_DEBUG) console.log('  cands', [...byType].map(([t, l]) => `${t[0]}=${l.length}`).join(' '))

  let nodes = 0
  let best: Cand[] | null = null
  let bestArea = Infinity
  const totalArea = areaOf(target)
  const deadline = Date.now() + timeLimitMs

  // 角点 MRV：以轮廓顶点与边中点作为关键点，优先分支覆盖候选最少的关键点
  const keyPoints: [number, number][] = []
  for (const poly of target) for (const ring of poly) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length]
      keyPoints.push([a[0], a[1]])
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1.0) keyPoints.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])
    }
  }
  // 去重
  const uniqKey: [number, number][] = []
  for (const p of keyPoints) {
    if (!uniqKey.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.15)) uniqKey.push(p)
  }
  const allCands: Cand[] = [...byType.values()].flat()
  const pointCands: number[][] = uniqKey.map(() => [])
  allCands.forEach((c, ci) => {
    uniqKey.forEach((p, pi) => {
      if (coversPoint(p, c.poly, 0.14)) pointCands[pi].push(ci)
    })
  })
  const coveredBy: number[][] = allCands.map((c) => {
    const out: number[] = []
    uniqKey.forEach((p, pi) => { if (coversPoint(p, c.poly, 0.14)) out.push(pi) })
    return out
  })
  const covered = new Uint8Array(uniqKey.length)
  const leftCounts: Record<PieceType, number> = {
    large_triangle: 2, medium_triangle: 1, small_triangle: 2, square: 1, parallelogram: 1,
  }
  const activePoints = uniqKey.map((_, pi) => pointCands[pi].length > 0)
  const chosen: Cand[] = []
  let maxPlaced = 0

  const search = (remaining: MultiPolygon, placed: number): void => {
    if (++nodes > nodeLimit || Date.now() > deadline) return
    if (placed > maxPlaced) maxPlaced = placed
    if (placed === 7) {
      const rem = Math.abs(areaOf(remaining))
      if (rem < bestArea) { bestArea = rem; best = [...chosen] }
      return
    }
    const need = Object.entries(leftCounts).reduce((s, [t, n]) => s + PIECE_DEFS[t as PieceType].area * n, 0)
    const remArea = Math.abs(areaOf(remaining))
    if (remArea > need + 3.2 || remArea < need - 2.8) return

    // MRV：挑候选最少的关键点
    let pickPoint = -1
    let pickList: number[] = []
    let minCount = Infinity
    for (let pi = 0; pi < uniqKey.length; pi++) {
      if (!activePoints[pi] || covered[pi]) continue
      const feasible: number[] = []
      for (const ci of pointCands[pi]) {
        const c = allCands[ci]
        if (leftCounts[c.type] <= 0) continue
        try {
          if (areaOf(polygonClipping.difference(c.poly, remaining)) <= epsOut + overlapTol) feasible.push(ci)
        } catch { /* ignore */ }
      }
      if (feasible.length === 0) return
      if (feasible.length < minCount) {
        minCount = feasible.length
        pickPoint = pi
        pickList = feasible
        if (minCount === 1) break
      }
    }
    if (pickPoint < 0) {
      // 所有关键点已覆盖但还没放满：从剩余类型任选候选
      return
    }
    pickList.sort((a, b) => allCands[a].outside - allCands[b].outside)
    for (const ci of pickList.slice(0, 20)) {
      const c = allCands[ci]
      let next: MultiPolygon
      try { next = polygonClipping.difference(remaining, c.poly) as MultiPolygon } catch { continue }
      const remNext = Math.abs(areaOf(next))
      if (totalArea - remNext <= 0.05) continue
      const touched = coveredBy[ci]
      const saved = touched.map((pi) => covered[pi])
      for (const pi of touched) covered[pi] = 1
      leftCounts[c.type]--
      chosen.push(c)
      search(next, placed + 1)
      chosen.pop()
      leftCounts[c.type]++
      touched.forEach((pi, idx) => { covered[pi] = saved[idx] })
      if (best && bestArea < 0.15) return
      if (nodes > nodeLimit) return
    }
  }
  search(target, 0)
  if (process.env.EXACT_DEBUG) console.log('  nodes', nodes, 'bestArea', bestArea.toFixed(3), 'maxPlaced', maxPlaced, 'keyPts', uniqKey.length)
  return best && bestArea < 2.6 ? best : null
}

function coversPoint(pt: [number, number], poly: Polygon, tol: number): boolean {
  let inside = false
  for (const ring of poly) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j]
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside
    }
  }
  if (inside) return true
  for (const ring of poly) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length]
      const dx = b[0] - a[0], dy = b[1] - a[1]
      const len2 = dx * dx + dy * dy || 1
      let t = ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / len2
      t = Math.max(0, Math.min(1, t))
      if (Math.hypot(pt[0] - (a[0] + dx * t), pt[1] - (a[1] + dy * t)) <= tol) return true
    }
  }
  return false
}

function toPlacements(cands: Cand[]): PiecePlacement[] {
  const ordered = [...cands].sort((a, b) => TYPES.indexOf(a.type) - TYPES.indexOf(b.type))
  const ps: PiecePlacement[] = ordered.map((c, idx) => ({
    id: IDS[idx], type: c.type, x: cleanFloat(c.x), y: cleanFloat(c.y),
    rotation: c.rotation, flipped: c.flipped, color: PIECE_COLORS[IDS[idx]],
  }))
  return centerPieces(ps, CANVAS.targetCenterX, CANVAS.targetCenterY)
}

async function main() {
  const groups = process.argv[2] && process.argv[2] !== 'all' && !process.argv[2].startsWith('--') ? [process.argv[2]] : ['letters', 'tableware']
  const render = process.argv.includes('--render')
  const onlyIdx = process.argv.find((a) => a.startsWith('--only='))?.slice(7)?.split(',').map(Number)
  const out: { group: string; n: number; iou: number; pieces: PiecePlacement[] }[] = []
  for (const group of groups) {
    const { data, info } = await sharp(FILES[group]).raw().toBuffer({ resolveWithObject: true })
    const items = matches.filter((m) => m.group === group && (!onlyIdx || onlyIdx.includes(m.n)))
    for (const m of items) {
      const { loops, k } = extractLoops(data, info.channels, info.width!, m.bbox)
      const useLattice = !process.env.NO_SNAP
      const latticeLoops = useLattice ? snapLoopsToLattice(loops) : loops
      const target = loopsToTarget(latticeLoops, k, useLattice)
      if (process.env.EXACT_DEBUG && process.env.EXACT_POLY) for (const poly of target) for (const ring of poly) console.log('   poly', ring.map(([x, y]) => `(${x.toFixed(2)},${y.toFixed(2)})`).join(' '))
      const targetHi = (await import('./fit-letters')).gridFromCell(data, info.channels, info.width!, m.bbox, 0, 96)
      const configs = [
        { epsOut: 0.25, overlapTol: 0.08, anchorStep: 0.25, ms: 3000 },
        { epsOut: 0.40, overlapTol: 0.20, anchorStep: 0.25, ms: 3000 },
        { epsOut: 0.55, overlapTol: 0.32, anchorStep: 0.2, ms: 3000 },
        { epsOut: 0.85, overlapTol: 0.65, anchorStep: 0.25, ms: 3000 },
      ]
      let pieces: PiecePlacement[] = []
      let iou = 0
      for (const cfg of configs) {
        const found = solveTarget(target, cfg.epsOut, 6000, cfg.ms, cfg.overlapTol, cfg.anchorStep)
        if (!found) continue
        let cand = toPlacements(found)
        const pol = polish(cand, targetHi)
        const rawIou = verifyIoU(cand, targetHi, 96)
        if (pol.overlap <= 0.06 && pol.iou >= rawIou - 0.12) cand = pol.pieces
        const ci = verifyIoU(cand, targetHi, 96)
        if (process.env.EXACT_DEBUG) console.log(`    cfg${cfg.epsOut} raw=${rawIou.toFixed(3)} pol=${pol.iou.toFixed(3)} polOv=${pol.overlap.toFixed(3)} finalOv=${getOverlapInfo(cand).total.toFixed(3)} ci=${ci.toFixed(3)}`)
        if (getOverlapInfo(cand).total <= 0.06 && ci > iou) { iou = ci; pieces = cand }
        if (iou > 0.93) break
      }
      const ov = pieces.length ? getOverlapInfo(pieces).total : -1
      console.log(`${group}#${m.n}: iou=${iou.toFixed(3)} overlap=${ov.toFixed(4)} loops=${loops.length} area=${areaOf(target).toFixed(2)}`)
      out.push({ group, n: m.n, iou, pieces })
    }
    fs.writeFileSync(path.join(root, `scripts/exact-${group}.json`), JSON.stringify(out, null, 2))
    console.log('saved', `scripts/exact-${group}.json`, out.length)
  }
  if (render) await renderSheet(out)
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
    const out = path.join(root, `scripts/sheets/exact-${group}.png`)
    await sharp(Buffer.from(svg)).png().toFile(out)
    console.log('sheet', out)
  }
}

export { extractLoops as extractLoopsExport, loopsToTarget as loopsToTargetExport, candidates as candidatesExport }

if (process.argv[1]?.endsWith('exact-letters.ts')) main()
