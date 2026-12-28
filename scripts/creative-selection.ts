/**
 * creative-selection.ts — 创意挑战章节（抽象构成）的候选池与多样性选关。
 *
 * 背景：早期实现直接按顺序截取 scripts/layouts.json 的前 249 条，
 * 而该文件是「紧凑优先」的 DFS 枚举，靠前的条目全是几乎相同的紧凑团块
 * （249 关里有 245 关存在相似度 ≥0.85 的近重复），完成一关后其余关毫无挑战。
 *
 * 现在的做法：
 *   1. 候选池 = layouts.json + seed-out/*.json（各 seed 的成长结果），去重、校验；
 *   2. 用剪影相似度（8 朝向 × 平移对齐的最大 IoU）做最远点贪心采样（FPS），
 *      每次选出「与已选集合最不相似」的候选，保证整章两两差异最大化；
 *   3. 选完后用 32×32 栅格 + ±1 格平移复核，保证任意两关相似度不超过阈值。
 */
import fs from 'node:fs'
import path from 'node:path'
import { PIECE_COLORS, PIECE_ID_TO_TYPE, STANDARD_PIECES } from '../src/engine/pieces'
import {
  boundsOfPieces,
  centerPieces,
  cleanFloat,
  getOverlapInfo,
  getTargetSilhouette,
  multiPolygonArea,
  roundTo,
} from '../src/engine/geometry'
import { CANVAS, TARGET_MAX_SIZE } from '../src/engine/types'
import type { PiecePlacement } from '../src/engine/types'
import {
  MASK_SIZE,
  silhouetteCanonicalKey,
  silhouetteSignature,
  silhouetteSimilarity,
  type SilhouetteSignature,
} from './silhouette-similarity'

export function normalizeCreativePieces(raw: PiecePlacement[]): PiecePlacement[] {
  const lattice = raw.every((p) => {
    const rot = ((p.rotation % 360) + 360) % 360
    return Math.abs(rot / 90 - Math.round(rot / 90)) < 1e-6
  })
  const cleaned = raw.map((p) => ({
    ...p,
    id: p.id,
    type: PIECE_ID_TO_TYPE[p.id],
    x: lattice ? roundTo(p.x, 0.5) : cleanFloat(p.x),
    y: lattice ? roundTo(p.y, 0.5) : cleanFloat(p.y),
    rotation: ((p.rotation % 360) + 360) % 360,
    color: PIECE_COLORS[p.id],
    scale: undefined,
  }))
  return centerPieces(cleaned, CANVAS.targetCenterX, CANVAS.targetCenterY).map((p) => ({
    ...p,
    x: cleanFloat(p.x),
    y: cleanFloat(p.y),
  }))
}

export function validateCreativeSolution(solution: PiecePlacement[], label: string): string[] {
  const errors: string[] = []
  if (solution.length !== 7) errors.push(`${label}: ${solution.length} pieces`)
  const ids = solution.map((p) => p.id).sort().join(',')
  if (ids !== STANDARD_PIECES.map((s) => s.id).sort().join(',')) errors.push(`${label}: bad piece ids ${ids}`)
  const overlap = getOverlapInfo(solution)
  if (overlap.total > 1e-4) errors.push(`${label}: overlap ${overlap.total}`)
  const area = multiPolygonArea(getTargetSilhouette(solution))
  if (Math.abs(area - 16) > 1e-3) errors.push(`${label}: area ${area}`)
  const b = boundsOfPieces(solution)
  if (b.width > TARGET_MAX_SIZE.width || b.height > TARGET_MAX_SIZE.height) {
    errors.push(`${label}: too large ${b.width}x${b.height}`)
  }
  if (b.minX < 1 || b.maxX > CANVAS.width - 1 || b.minY < 0.25 || b.maxY > CANVAS.trayTop - 0.2) {
    errors.push(`${label}: out of target zone x[${b.minX},${b.maxX}] y[${b.minY},${b.maxY}]`)
  }
  return errors
}

export interface CreativeCandidate {
  pieces: PiecePlacement[]
  source: string
  sig: SilhouetteSignature
}

export interface CreativePoolOptions {
  /** 候选池文件（相对项目根目录）；默认 layouts.json + seed-out/*.json。 */
  files?: string[]
  /** 额外候选（例如新生成的随机成长图形）。 */
  extra?: { pieces: PiecePlacement[]; source: string }[]
}

export function loadCreativePool(root: string, options: CreativePoolOptions = {}): {
  candidates: CreativeCandidate[]
  errors: string[]
  skipped: number
} {
  const files =
    options.files ??
    [
      'scripts/layouts.json',
      ...(fs.existsSync(path.join(root, 'scripts/diverse-pool.json')) ? ['scripts/diverse-pool.json'] : []),
      ...fs
        .readdirSync(path.join(root, 'scripts/seed-out'))
        .filter((f) => f.endsWith('.json'))
        .sort()
        .map((f) => `scripts/seed-out/${f}`),
    ]
  const rawEntries: { pieces: PiecePlacement[]; source: string }[] = []
  for (const rel of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(root, rel), 'utf-8'))
    const list: PiecePlacement[][] =
      Array.isArray(raw) && raw[0] && (raw[0] as { pieces?: PiecePlacement[] }).pieces
        ? (raw as { pieces: PiecePlacement[] }[]).map((x) => x.pieces)
        : (raw as PiecePlacement[][])
    list.forEach((pieces, i) => rawEntries.push({ pieces, source: `${rel}#${i}` }))
  }
  for (const extra of options.extra ?? []) rawEntries.push(extra)

  const candidates: CreativeCandidate[] = []
  const errors: string[] = []
  const seen = new Set<string>()
  let skipped = 0
  for (const entry of rawEntries) {
    if (!Array.isArray(entry.pieces) || entry.pieces.length !== 7) {
      skipped++
      continue
    }
    const solution = normalizeCreativePieces(entry.pieces)
    const errs = validateCreativeSolution(solution, entry.source)
    if (errs.length) {
      skipped++
      continue
    }
    const sig = silhouetteSignature(solution, MASK_SIZE)
    const key = silhouetteCanonicalKey(sig)
    if (seen.has(key)) {
      skipped++
      continue
    }
    seen.add(key)
    candidates.push({ pieces: solution, source: entry.source, sig })
  }
  return { candidates, errors, skipped }
}

export interface DiversitySelection {
  selected: CreativeCandidate[]
  /** 每关与已选其他关的最大相似度（1 - 多样性距离），选完后复核。 */
  maxSimToOthers: number[]
  /** 每轮入选时的「与已选集合最大相似度」。 */
  pickedAt: number[]
  report: {
    poolSize: number
    count: number
    maxPairSim: number
    avgNearestSim: number
    pairsAbove: Record<string, number>
  }
}

/** 任意两关剪影相似度上限（32×32 栅格、±1 格平移下复核）。 */
export const MAX_PAIR_SIMILARITY = 0.78

/**
 * 最远点贪心采样：先选一个「最不典型」的起点，再每轮选与已选集合最大相似度最小的候选。
 * 相似度在 16×16 栅格上算（快），选完用 32×32 + 平移复核，
 * 对仍超过阈值的近重复对，用「粗筛最不相似的一批候选」逐个精确比对后做替换。
 */
export function selectDiverseCreative(candidates: CreativeCandidate[], count: number): DiversitySelection {
  const n = candidates.length
  if (n < count) throw new Error(`候选不足：需要 ${count}，只有 ${n}`)
  // 粗栅格签名（16×16）用于 FPS 距离；同时保留 32×32 做最终复核
  const coarse = candidates.map((c) => silhouetteSignature(c.pieces, 16))
  const COARSE = 16

  // 起点：在确定性抽样的 64 个候选里，选「平均最不相似」的那个，避免从典型团块起步
  const sampleIdx: number[] = []
  for (let k = 0; k < 64; k++) sampleIdx.push(Math.floor(((k + 0.5) / 64) * n))
  let start = 0
  let bestAvg = Infinity
  for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 256))) {
    let sum = 0
    for (const s of sampleIdx) sum += silhouetteSimilarity(coarse[i], coarse[s], COARSE)
    const avg = sum / sampleIdx.length
    if (avg < bestAvg) {
      bestAvg = avg
      start = i
    }
  }

  const selectedIdx: number[] = [start]
  const isSelected = new Uint8Array(n)
  isSelected[start] = 1
  // maxSim[i] = 候选 i 与已选集合的最大相似度
  const maxSim = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    maxSim[i] = i === start ? 1 : silhouetteSimilarity(coarse[i], coarse[start], COARSE)
  }
  const pickedAt: number[] = [1]

  for (let round = 1; round < count; round++) {
    let pick = -1
    let pickSim = Infinity
    for (let i = 0; i < n; i++) {
      if (isSelected[i]) continue
      if (maxSim[i] < pickSim) {
        pickSim = maxSim[i]
        pick = i
      }
    }
    if (pick < 0) break
    selectedIdx.push(pick)
    isSelected[pick] = 1
    pickedAt.push(pickSim)
    for (let i = 0; i < n; i++) {
      if (isSelected[i]) continue
      const sim = silhouetteSimilarity(coarse[i], coarse[pick], COARSE)
      if (sim > maxSim[i]) maxSim[i] = sim
    }
  }

  // 最终复核：32×32 栅格、±1 格平移下的两两相似度矩阵
  const fullSim = (a: number, b: number) => silhouetteSimilarity(candidates[a].sig, candidates[b].sig, MASK_SIZE, 1)
  const simMatrix: number[][] = Array.from({ length: selectedIdx.length }, () => new Array(selectedIdx.length).fill(0))
  for (let i = 0; i < selectedIdx.length; i++) {
    for (let j = i + 1; j < selectedIdx.length; j++) {
      const sim = fullSim(selectedIdx[i], selectedIdx[j])
      simMatrix[i][j] = sim
      simMatrix[j][i] = sim
    }
  }

  // 替换修正：挑出仍超阈值的近重复对，移走与别人最像的那一关，
  // 从「粗筛最不相似」的候选里精确比对后补入更不相似的一关。
  for (let iter = 0; iter < 40; iter++) {
    let worst = 0
    let wi = -1
    let wj = -1
    for (let i = 0; i < selectedIdx.length; i++) {
      for (let j = i + 1; j < selectedIdx.length; j++) {
        if (simMatrix[i][j] > worst) {
          worst = simMatrix[i][j]
          wi = i
          wj = j
        }
      }
    }
    if (worst <= MAX_PAIR_SIMILARITY) break
    const nearestOf = (i: number) => Math.max(...simMatrix[i].filter((_, j) => j !== i))
    const removeAt = nearestOf(wi) >= nearestOf(wj) ? wi : wj
    const removedIdx = selectedIdx[removeAt]
    // 候选替换：未被选中的候选里，按粗栅格 maxSim 从小到大取前 40 个
    const replacements: number[] = []
    for (let i = 0; i < n; i++) if (!isSelected[i]) replacements.push(i)
    replacements.sort((a, b) => maxSim[a] - maxSim[b])
    let bestReplacement = -1
    let bestReplacementSim = Infinity
    for (const c of replacements.slice(0, 40)) {
      let maxS = 0
      for (let j = 0; j < selectedIdx.length; j++) {
        if (j === removeAt) continue
        const sim = fullSim(c, selectedIdx[j])
        if (sim > maxS) maxS = sim
        if (maxS >= bestReplacementSim) break
      }
      if (maxS < bestReplacementSim) {
        bestReplacementSim = maxS
        bestReplacement = c
      }
    }
    if (bestReplacement < 0 || bestReplacementSim >= worst) break
    isSelected[removedIdx] = 0
    isSelected[bestReplacement] = 1
    selectedIdx[removeAt] = bestReplacement
    for (let j = 0; j < selectedIdx.length; j++) {
      if (j === removeAt) continue
      const sim = fullSim(bestReplacement, selectedIdx[j])
      simMatrix[removeAt][j] = sim
      simMatrix[j][removeAt] = sim
    }
    simMatrix[removeAt][removeAt] = 0
  }

  const selected = selectedIdx.map((i) => candidates[i])
  const maxSimToOthers = simMatrix.map((row) => Math.max(0, ...row))
  let maxPairSim = 0
  const pairsAbove: Record<string, number> = {}
  const thresholds = [0.9, 0.85, 0.8, 0.75, 0.7]
  for (const t of thresholds) pairsAbove[`>=${t}`] = 0
  for (let i = 0; i < selected.length; i++) {
    for (let j = i + 1; j < selected.length; j++) {
      const sim = simMatrix[i][j]
      if (sim > maxPairSim) maxPairSim = sim
      for (const t of thresholds) if (sim >= t) pairsAbove[`>=${t}`]++
    }
  }
  const avgNearestSim = maxSimToOthers.reduce((s, v) => s + v, 0) / selected.length
  return {
    selected,
    maxSimToOthers,
    pickedAt,
    report: { poolSize: n, count: selected.length, maxPairSim, avgNearestSim, pairsAbove },
  }
}

// ---------------------------------------------------------------------------
// CLI：独立运行查看候选池与多样性选关结果（不写关卡文件）
// Run: npx tsx scripts/creative-selection.ts [count] [--render]
// ---------------------------------------------------------------------------
if (process.argv[1]?.endsWith('creative-selection.ts')) {
  const count = Number(process.argv[2] ?? 249)
  const root = path.resolve('.')
  const t0 = Date.now()
  const pool = loadCreativePool(root)
  console.log(`候选池 ${pool.candidates.length} 条（跳过 ${pool.skipped} 条），耗时 ${Date.now() - t0}ms`)
  const t1 = Date.now()
  const result = selectDiverseCreative(pool.candidates, count)
  console.log(`选关 ${result.selected.length} 关，耗时 ${Date.now() - t1}ms`)
  console.log('报告:', result.report)
  console.log('每轮入选时的最大相似度（前 10 / 后 10）:')
  console.log(' ', result.pickedAt.slice(0, 10).map((v) => v.toFixed(3)).join(' '), '...', result.pickedAt.slice(-10).map((v) => v.toFixed(3)).join(' '))
  const sortedNearest = [...result.maxSimToOthers].sort((a, b) => b - a)
  console.log(
    '最终最近邻相似度 max / p90 / p50 / min:',
    sortedNearest[0].toFixed(3),
    sortedNearest[Math.floor(count * 0.1)].toFixed(3),
    sortedNearest[Math.floor(count * 0.5)].toFixed(3),
    sortedNearest[count - 1].toFixed(3),
  )

  if (process.argv.includes('--render')) {
    const sharp = (await import('sharp')).default
    const { fitLayout, multiPolygonToPath, unionPieces } = await import('../src/engine/geometry')
    const perSheet = 84
    const cols = 7
    const cellW = 200
    const cellH = 160
    for (let page = 0; page * perSheet < result.selected.length; page++) {
      const items = result.selected.slice(page * perSheet, (page + 1) * perSheet)
      const rows = Math.ceil(items.length / cols)
      const parts: string[] = []
      items.forEach((cand, i) => {
        const ox = (i % cols) * cellW
        const oy = Math.floor(i / cols) * cellH
        parts.push(
          `<rect x="${ox + 4}" y="${oy + 4}" width="${cellW - 8}" height="${cellH - 8}" rx="12" fill="#FBFAF7" stroke="#ECEAE4"/>`,
        )
        parts.push(
          `<text x="${ox + 12}" y="${oy + 22}" font-family="Arial" font-size="12" font-weight="700" fill="#8A8F9C">${page * perSheet + i + 1}</text>`,
        )
        const sil = fitLayout(cand.pieces, ox + cellW / 2, oy + 92, 140, 112)
        parts.push(`<path d="${multiPolygonToPath(unionPieces(sil))}" fill="#20242E" fill-rule="evenodd"/>`)
      })
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cellW}" height="${rows * cellH}" viewBox="0 0 ${cols * cellW} ${rows * cellH}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('\n')}</svg>`
      const out = path.join(root, `scripts/sheets/creative-diverse-${page + 1}.png`)
      await sharp(Buffer.from(svg)).png().toFile(out)
      console.log('wrote', out)
    }
  }
}
