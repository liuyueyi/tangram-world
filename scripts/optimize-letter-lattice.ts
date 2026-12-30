/**
 * optimize-letter-lattice.ts — 在 0.5 网格上优化七块板摆放，最大化与截图剪影的重合度。
 *
 * 与 solve-letter-lattice.ts 的「精确覆盖」相比，本脚本允许剪影边缘有几格偏差，
 * 在枚举出的所有合法放置中做「无重叠七块板最大覆盖」局部搜索（含多轮重启），
 * 因此每个截图都能得到合法、无重叠、面积恰为 16 的 0.5 网格解。
 *
 * Run: npx tsx scripts/optimize-letter-lattice.ts [letters|tableware|all] [--render]
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { PIECE_COLORS, PIECE_ID_TO_TYPE } from '../src/engine/pieces'
import { boundsOfPieces, centerPieces, cleanFloat, getOverlapInfo, getTargetSilhouette, roundTo } from '../src/engine/geometry'
import { CANVAS } from '../src/engine/types'
import type { PieceId, PiecePlacement, PieceType } from '../src/engine/types'
import { buildGrid, enumeratePlacements } from './figure-kit'

const root = path.resolve('.')
const G = 64
const FILES: Record<string, string> = {
  letters: 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-29T01-33-36-407Z-aa45c5b5.png',
  tableware: 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-29T01-33-36-410Z-a23ac5d2.png',
}
const matches = JSON.parse(fs.readFileSync(path.join(root, 'scripts/extra-matches.json'), 'utf-8')) as {
  group: string; n: number; score: number; bbox: [number, number, number, number]
}[]
const IDS: PieceId[] = ['L1', 'L2', 'M1', 'S1', 'S2', 'Q1', 'P1']
const TYPES: PieceType[] = ['large_triangle', 'large_triangle', 'medium_triangle', 'small_triangle', 'small_triangle', 'square', 'parallelogram']

export function gridFromCell(buf: Buffer, channels: number, w: number, bbox: [number, number, number, number], dilate: number): Uint8Array {
  const [x0, y0, x1, y1] = bbox
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1
  const scale = Math.min(G / cw, G / ch)
  const nw = Math.max(1, Math.round(cw * scale)), nh = Math.max(1, Math.round(ch * scale))
  const ox = Math.floor((G - nw) / 2), oy = Math.floor((G - nh) / 2)
  const out = new Uint8Array(G * G)
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const sx = x0 + Math.min(cw - 1, Math.floor((x / nw) * cw))
    const sy = y0 + Math.min(ch - 1, Math.floor((y / nh) * ch))
    const i = (sy * w + sx) * channels
    if (buf[i] === 203 && buf[i + 1] === 100 && buf[i + 2] === 65) out[(oy + y) * G + ox + x] = 1
  }
  if (dilate > 0) {
    const src = out.slice()
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      if (!src[y * G + x]) continue
      for (let dy = -dilate; dy <= dilate; dy++) for (let dx = -dilate; dx <= dilate; dx++) {
        if (dx * dx + dy * dy > dilate * dilate + 0.25) continue
        const nx = x + dx, ny = y + dy
        if (nx >= 0 && nx < G && ny >= 0 && ny < G) out[ny * G + nx] = 1
      }
    }
  }
  return out
}

/** 计算 64×64 掩码与七块板剪影的 IoU */
export function maskIoU(pieces: PiecePlacement[], target: Uint8Array): number {
  const polys = getTargetSilhouette(pieces).flatMap((poly) => poly)
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const poly of polys) for (const [x, y] of poly) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y) }
  const w = maxX - minX, h = maxY - minY
  const scale = Math.min(G / w, G / h)
  const nw = Math.max(1, Math.round(w * scale)), nh = Math.max(1, Math.round(h * scale))
  const ox = Math.floor((G - nw) / 2), oy = Math.floor((G - nh) / 2)
  const mask = new Uint8Array(G * G)
  for (let y = 0; y < nh; y++) {
    const py = minY + ((y + 0.5) / nh) * h
    const xs: number[] = []
    for (const poly of polys) {
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j]
        if ((yi > py) !== (yj > py)) xs.push(((xj - xi) * (py - yi)) / (yj - yi) + xi)
      }
    }
    xs.sort((a, b) => a - b)
    const gy = oy + y
    if (gy < 0 || gy >= G) continue
    for (let j = 0; j + 1 < xs.length; j += 2) {
      const a = Math.max(0, Math.ceil(((xs[j] - minX) / w) * nw + ox - 0.5))
      const b = Math.min(G - 1, Math.floor(((xs[j + 1] - minX) / w) * nw + ox - 0.5))
      for (let x = a; x <= b; x++) mask[gy * G + x] = 1
    }
  }
  let inter = 0, union = 0
  for (let i = 0; i < G * G; i++) {
    if (mask[i] && target[i]) inter++
    if (mask[i] || target[i]) union++
  }
  return inter / union
}

function makeRng(seed: number) {
  let s = seed >>> 0
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x100000000 }
}

interface OptPlacement {
  type: PieceType
  x: number
  y: number
  rotation: number
  flipped: boolean
  cells: number[]
  bits: bigint
  weight: number
}

function normalizeSolution(pieces: PiecePlacement[]): PiecePlacement[] {
  const cleaned = pieces.map((p) => ({
    ...p,
    id: p.id,
    type: PIECE_ID_TO_TYPE[p.id],
    x: roundTo(p.x, 0.5),
    y: roundTo(p.y, 0.5),
    rotation: ((p.rotation % 360) + 360) % 360,
    color: PIECE_COLORS[p.id],
    scale: undefined,
  }))
  return centerPieces(cleaned, CANVAS.targetCenterX, CANVAS.targetCenterY).map((p) => ({ ...p, x: cleanFloat(p.x), y: cleanFloat(p.y) }))
}

/** 单个截图剪影在给定缩放/偏移下的七块板最大覆盖求解 */
export function solveOne(target: Uint8Array, dilated: Uint8Array, kScale: number, ox: number, oy: number): { pieces: PiecePlacement[]; iou: number } {
  const bits = dilated.reduce((a, b) => a + b, 0)
  const k0 = Math.sqrt(bits / 16) * kScale
  // H 单位（0.5 world）下的搜索范围，四周留 1.5 world 余量
  const pad = Math.ceil(3 / k0 * 2) + 2
  const iMin = -pad, iMax = Math.ceil(2 * G / k0) + pad
  const jMin = -pad, jMax = Math.ceil(2 * G / k0) + pad
  const polysH: [number, number][][] = [[[iMin, jMin], [iMax, jMin], [iMax, jMax], [iMin, jMax]]]
  const grid = buildGrid(polysH)

  // 每个原子格的目标权重：6×6 子采样命中比例
  const SUB = 6
  const hits = new Map<number, number>()
  const totals = new Map<number, number>()
  for (let i = iMin; i <= iMax; i++) for (let j = jMin; j <= jMax; j++) {
    for (let sy = 0; sy < SUB; sy++) for (let sx = 0; sx < SUB; sx++) {
      const u = (sx + 0.5) / SUB, v = (sy + 0.5) / SUB
      const rx = u - 0.5, ry = v - 0.5
      const tri = Math.abs(rx) > Math.abs(ry) ? (rx > 0 ? 1 : 3) : (ry > 0 ? 2 : 0)
      const gkey = grid.key(i, j, tri)
      const gi = grid.index.get(gkey)
      if (gi === undefined) continue
      totals.set(gi, (totals.get(gi) ?? 0) + 1)
      const gx = Math.round(ox + k0 * (i + u) / 2)
      const gy = Math.round(oy + k0 * (j + v) / 2)
      if (gx >= 0 && gx < G && gy >= 0 && gy < G && dilated[gy * G + gx]) hits.set(gi, (hits.get(gi) ?? 0) + 1)
    }
  }
  const weights = new Float32Array(grid.count)
  for (const [gi, total] of totals) weights[gi] = (hits.get(gi) ?? 0) / total

  // 枚举每种拼块的所有合法放置
  const byType = new Map<PieceType, OptPlacement[]>()
  for (const type of ['large_triangle', 'medium_triangle', 'small_triangle', 'square', 'parallelogram'] as PieceType[]) {
    const list: OptPlacement[] = enumeratePlacements(grid, polysH, type).map((p) => {
      let mask = 0n
      let weight = 0
      for (const gi of p.mask) { mask |= 1n << BigInt(gi); weight += weights[gi] }
      return { type, x: p.x, y: p.y, rotation: p.rotation, flipped: p.flipped, cells: p.mask, bits: mask, weight }
    })
    byType.set(type, list)
  }
  const rng = makeRng(0x9e3779b9 ^ (bits * 2654435761))
  const order = [0, 1, 2, 3, 4, 5, 6]
  let globalBest: OptPlacement[] | null = null
  let globalBestScore = -1

  const localSearch = (chosen: OptPlacement[]) => {
    for (let iter = 0; iter < 15; iter++) {
      let improved = false
      for (let idx = 0; idx < 7; idx++) {
        let others = 0n
        for (let j = 0; j < 7; j++) if (j !== idx) others |= chosen[j].bits
        const list = byType.get(TYPES[idx])!
        let best = chosen[idx]
        let bestScore = best.weight
        for (const p of list) {
          if (p.bits & others) continue
          if (p.weight > bestScore + 1e-6) { bestScore = p.weight; best = p }
        }
        if (best !== chosen[idx]) { chosen[idx] = best; improved = true }
      }
      if (!improved) break
    }
  }

  for (let restart = 0; restart < 10; restart++) {
    const chosen: OptPlacement[] = new Array(7)
    let used = 0n
    // 贪心初始化：按面积从大到小选当前最高分放置
    for (const idx of order) {
      const list = byType.get(TYPES[idx])!
      let best: OptPlacement | null = null
      let bestScore = -1
      for (const p of list) {
        if (p.bits & used) continue
        const sc = p.weight + rng() * (restart === 0 ? 0 : 0.6)
        if (sc > bestScore) { bestScore = sc; best = p }
      }
      if (!best) break
      chosen[idx] = best
      used |= best.bits
    }
    if (chosen.some((p) => !p)) continue
    localSearch(chosen)
    // 迭代扰动：随机移走 2 块再重新局部搜索，跳出局部最优
    for (let shake = 0; shake < 5; shake++) {
      const score = chosen.reduce((s, p) => s + p.weight, 0)
      if (score > globalBestScore) { globalBestScore = score; globalBest = [...chosen] }
      const a = Math.floor(rng() * 7), b = (a + 1 + Math.floor(rng() * 6)) % 7
      for (const idx of [a, b]) {
        let others = 0n
        for (let j = 0; j < 7; j++) if (j !== idx && j !== a && j !== b) others |= chosen[j].bits
        const list = byType.get(TYPES[idx])!
        const options = list.filter((p) => !(p.bits & others))
        if (options.length) chosen[idx] = options[Math.floor(rng() * options.length)]
      }
      localSearch(chosen)
    }
    const finalScore = chosen.reduce((s, p) => s + p.weight, 0)
    if (finalScore > globalBestScore) { globalBestScore = finalScore; globalBest = [...chosen] }
  }

  const pieces = globalBest!.map((p, idx) => ({
    id: IDS[idx],
    type: p.type,
    x: p.x,
    y: p.y,
    rotation: p.rotation,
    flipped: p.flipped,
    color: PIECE_COLORS[IDS[idx]],
  }))
  const norm = normalizeSolution(pieces)
  return { pieces: norm, iou: maskIoU(norm, target) }
}

async function main() {
  const groups = process.argv[2] && process.argv[2] !== 'all' && !process.argv[2].startsWith('--') ? [process.argv[2]] : ['letters', 'tableware']
  const render = process.argv.includes('--render')
  const out: { group: string; n: number; poolScore: number; iou: number; pieces: PiecePlacement[] }[] = []

  for (const group of groups) {
    const { data, info } = await sharp(FILES[group]).raw().toBuffer({ resolveWithObject: true })
    const items = matches.filter((m) => m.group === group)
    for (const m of items) {
      const mask = gridFromCell(data, info.channels, info.width!, m.bbox, 0)
      const dilated = gridFromCell(data, info.channels, info.width!, m.bbox, 1)
      const t0 = Date.now()
      let best: { pieces: PiecePlacement[]; iou: number } | null = null
      for (const kScale of [0.94, 1.0, 1.06]) {
        for (const ox of [-1, 0, 1]) for (const oy of [-1, 0, 1]) {
          const res = solveOne(mask, dilated, kScale, ox, oy)
          if (!best || res.iou > best.iou) best = res
        }
      }
      const pieces = best!.pieces
      const iou = best!.iou
      const ov = getOverlapInfo(pieces).total
      out.push({ group, n: m.n, poolScore: m.score, iou, pieces })
      console.log(`${group}#${m.n}: pool=${m.score.toFixed(3)} -> lattice=${iou.toFixed(3)} overlap=${ov.toFixed(4)} (${Date.now() - t0}ms)`)
    }
  }
  const outFile = groups.length === 1 ? `scripts/extra-lattice-${groups[0]}.json` : 'scripts/extra-lattice.json'
  fs.writeFileSync(path.join(root, outFile), JSON.stringify(out, null, 2))
  console.log('saved', outFile, out.length)
  if (render) await renderSheet(out)
}

async function renderSheet(items: { group: string; n: number; poolScore: number; iou: number; pieces: PiecePlacement[] }[]) {
  const { fitLayout, multiPolygonToPath, unionPieces } = await import('../src/engine/geometry')
  const cols = 6, cellW = 210, cellH = 152
  for (const group of ['letters', 'tableware']) {
    const cur = items.filter((m) => m.group === group)
    if (!cur.length) continue
    const rows = Math.ceil(cur.length / cols)
    const parts: string[] = []
    for (let i = 0; i < cur.length; i++) {
      const m = cur[i]
      const ox = (i % cols) * cellW, oy = Math.floor(i / cols) * cellH
      const low = m.iou < 0.7
      parts.push(`<rect x="${ox + 4}" y="${oy + 4}" width="${cellW - 8}" height="${cellH - 8}" rx="10" fill="${low ? '#FFF3EE' : '#FBFAF7'}" stroke="${low ? '#F0B49E' : '#ECEAE4'}"/>`)
      parts.push(`<text x="${ox + 12}" y="${oy + 22}" font-family="Consolas, monospace" font-size="12" fill="${low ? '#C0392B' : '#20242E'}">${group}#${m.n} ${m.iou.toFixed(2)} <tspan fill="#999">(${m.poolScore.toFixed(2)})</tspan></text>`)
      const [x0, y0, x1, y1] = matches.find((x) => x.group === group && x.n === m.n)!.bbox
      const buf = await sharp(FILES[group]).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).png().toBuffer()
      parts.push(`<image x="${ox + 12}" y="${oy + 32}" width="82" height="98" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,${buf.toString('base64')}"/>`)
      const sil = fitLayout(m.pieces, ox + 158, oy + 82, 86, 86)
      parts.push(`<path d="${multiPolygonToPath(unionPieces(sil))}" fill="#20242E" fill-rule="evenodd"/>`)
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cellW}" height="${rows * cellH}" viewBox="0 0 ${cols * cellW} ${rows * cellH}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('\n')}</svg>`
    const outPath = path.join(root, `scripts/sheets/optimized-${group}.png`)
    await sharp(Buffer.from(svg)).png().toFile(outPath)
    console.log('sheet', outPath)
  }
}

if (process.argv[1]?.endsWith('optimize-letter-lattice.ts')) main()
