/**
 * silhouette-similarity.ts — 剪影相似度度量（供创意挑战章节选关与回归检查使用）。
 *
 * 把每个剪影按外接矩形等比归一化到 G×G 栅格（保持长宽比，不拉伸），
 * 生成 8 种朝向（旋转 0/90/180/270 × 是否镜像）的位掩码；
 * 两个剪影的相似度 = 8 种朝向下、允许 ±1 格平移的最大 IoU。
 * 七巧板允许旋转与翻转，所以镜像/旋转后的同一形状也应当被视为「相似」。
 */
import { getTargetSilhouette, roundTo } from '../src/engine/geometry'
import type { MultiPolygon, PiecePlacement } from '../src/engine/types'

export const MASK_SIZE = 32

export interface Mask {
  /** G 行位掩码，每行低 G 位有效（G ≤ 32）。 */
  rows: Uint32Array
  bits: number
  /** 外接矩形长宽比（宽 / 高），用于剪影签名去重。 */
  aspect: number
}

export interface SilhouetteSignature {
  masks: Mask[]
  aspect: number
  width: number
  height: number
}

function popcount(v: number): number {
  v = v - ((v >>> 1) & 0x55555555)
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333)
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
}

function shiftBits(row: number, dx: number, size: number): number {
  if (dx === 0) return row
  if (dx > 0) {
    if (dx >= size) return 0
    const mask = size >= 32 ? -1 : (1 << (size - dx)) - 1
    return (row >>> dx) & mask
  }
  const s = -dx
  if (s >= size) return 0
  return (row << s) & (size >= 32 ? -1 : (1 << size) - 1)
}

function rasterize(multi: MultiPolygon, size: number): Mask {
  const rings = multi.flatMap((poly) => poly)
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const ring of rings) {
    for (const [x, y] of ring) {
      if (x < x0) x0 = x
      if (y < y0) y0 = y
      if (x > x1) x1 = x
      if (y > y1) y1 = y
    }
  }
  const rows = new Uint32Array(size)
  if (!rings.length || !(x1 > x0) || !(y1 > y0)) {
    return { rows, bits: 0, aspect: 1 }
  }
  const w = x1 - x0
  const h = y1 - y0
  const scale = Math.min(size / w, size / h)
  const nw = Math.max(1, Math.round(w * scale))
  const nh = Math.max(1, Math.round(h * scale))
  const ox = Math.floor((size - nw) / 2)
  const oy = Math.floor((size - nh) / 2)
  for (let y = 0; y < nh; y++) {
    const py = y0 + ((y + 0.5) / nh) * h
    const xs: number[] = []
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i]
        const [xj, yj] = ring[j]
        if (yi > py !== yj > py) xs.push(((xj - xi) * (py - yi)) / (yj - yi) + xi)
      }
    }
    xs.sort((a, b) => a - b)
    let row = 0
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const a = Math.max(0, Math.ceil(((xs[k] - x0) / w) * nw + ox - 0.5))
      const b = Math.min(size - 1, Math.floor(((xs[k + 1] - x0) / w) * nw + ox - 0.5))
      for (let gx = a; gx <= b; gx++) row |= 1 << gx
    }
    rows[oy + y] = row >>> 0
  }
  let bits = 0
  for (let y = 0; y < size; y++) bits += popcount(rows[y])
  return { rows, bits, aspect: roundTo(w / h, 0.001) }
}

function transformMulti(multi: MultiPolygon, turns: number, flip: boolean): MultiPolygon {
  return multi.map((poly) =>
    poly.map((ring) =>
      ring.map(([x, y]) => {
        let px = flip ? -x : x
        let py = y
        for (let t = 0; t < turns; t++) {
          const nx = -py
          const ny = px
          px = nx
          py = ny
        }
        return [roundTo(px, 0.0001), roundTo(py, 0.0001)] as [number, number]
      }),
    ),
  )
}

export function silhouetteSignature(pieces: PiecePlacement[], size = MASK_SIZE): SilhouetteSignature {
  const base = getTargetSilhouette(pieces)
  const masks: Mask[] = []
  for (let turns = 0; turns < 4; turns++) {
    for (const flip of [false, true]) {
      masks.push(rasterize(transformMulti(base, turns, flip), size))
    }
  }
  // 把「规范朝向」（栅格串最小）放到第一位：比较两个剪影时只需
  // 规范朝向 A × 8 个朝向 B，即可覆盖全部 8 种相对旋转/镜像（二面体群）。
  const keyOf = (m: Mask) => Array.from(m.rows).map((r) => r.toString(16).padStart(8, '0')).join('')
  masks.sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0))
  const first = masks[0]
  // 朝向 0 时外接矩形宽高（用于展示/筛选）
  const rings = base.flatMap((poly) => poly)
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const ring of rings) {
    for (const [x, y] of ring) {
      if (x < x0) x0 = x
      if (y < y0) y0 = y
      if (x > x1) x1 = x
      if (y > y1) y1 = y
    }
  }
  return {
    masks,
    aspect: first.aspect,
    width: roundTo(x1 - x0, 0.001),
    height: roundTo(y1 - y0, 0.001),
  }
}

/** 两个位掩码在允许 ±maxShift 格平移下的最大 IoU。 */
export function maskIoU(a: Mask, b: Mask, size = MASK_SIZE, maxShift = 1): number {
  if (!a.bits || !b.bits) return 0
  let best = 0
  for (let dy = -maxShift; dy <= maxShift; dy++) {
    for (let dx = -maxShift; dx <= maxShift; dx++) {
      let inter = 0
      for (let y = 0; y < size; y++) {
        const ay = a.rows[y]
        if (!ay) continue
        const byIndex = y + dy
        if (byIndex < 0 || byIndex >= size) continue
        const by = b.rows[byIndex]
        if (!by) continue
        inter += popcount(ay & shiftBits(by, -dx, size))
      }
      if (!inter) continue
      const iou = inter / (a.bits + b.bits - inter)
      if (iou > best) best = iou
    }
  }
  return best
}

/** 两个剪影的相似度（0~1）：相对旋转/镜像 8 种朝向 × 平移对齐后的最大 IoU。 */
export function silhouetteSimilarity(a: SilhouetteSignature, b: SilhouetteSignature, size = MASK_SIZE, maxShift = 1): number {
  const ma = a.masks[0]
  let best = 0
  for (const mb of b.masks) {
    const iou = maskIoU(ma, mb, size, maxShift)
    if (iou > best) best = iou
    if (best >= 0.999) break
  }
  return best
}

/** 剪影的规范化签名（8 种朝向中最小的栅格串），用于精确去重。 */
export function silhouetteCanonicalKey(sig: SilhouetteSignature): string {
  let best = ''
  for (const mask of sig.masks) {
    const key = Array.from(mask.rows)
      .map((r) => r.toString(16).padStart(8, '0'))
      .join('')
    if (!best || key < best) best = key
  }
  return best
}
