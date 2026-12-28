/**
 * export-android-levels.ts — 把网页版关卡数据导出成 Android 端资源
 *
 * 输出：android/app/src/main/assets/levels.json
 *   - chapters: 章节元信息（标题/颜色/难度）
 *   - levels:   每关的参考解槽位 + 预计算好的剪影轮廓（MultiPolygon，环用扁平坐标数组）
 *
 * 同时用与 Kotlin 端 MatchEngine 完全一致的 64×64 栅格算法校验每关参考解，
 * 确保导出的剪影、槽位与判定阈值自洽。
 *
 * Run: npx tsx scripts/export-android-levels.ts
 */
import fs from 'node:fs'
import path from 'node:path'
import { CHAPTERS, LEVELS } from '../src/data/levels.generated'
import { getPiecePolygon, getTargetSilhouette } from '../src/engine/geometry'
import { localizeChapter, localizeLevelTitle } from '../src/i18n/content'
import type { PiecePlacement, PieceType, Point } from '../src/engine/types'

const GRID = 64
const MIN_COVERAGE = 0.97
const MAX_OVERLAP = 0.08
const MAX_EXCESS = 0.16
const MIN_PIECE_INSIDE = 0.6

/** 英文关卡标题（复用网页版 i18n 映射，个别未覆盖的手工补充） */
const EXTRA_TITLE_EN: Record<string, string> = {
  '数字 2': 'Number 2',
}
function levelTitleEn(title: string): string {
  return EXTRA_TITLE_EN[title] ?? localizeLevelTitle(title, 'en')
}

type Ring = number[] // [x0,y0,x1,y1,...]

function round3(n: number): number {
  const r = Math.round(n * 1000) / 1000
  return Object.is(r, -0) ? 0 : r
}

function flattenRing(ring: [number, number][]): Ring {
  // 去掉首尾重复点
  const pts = ring.slice()
  if (pts.length > 1) {
    const a = pts[0]
    const b = pts[pts.length - 1]
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9) pts.pop()
  }
  const out: Ring = []
  for (const [x, y] of pts) {
    out.push(round3(x), round3(y))
  }
  return out
}

function pointInRingEvenOdd(px: number, py: number, ring: Ring): boolean {
  let inside = false
  const n = ring.length / 2
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[i * 2]
    const yi = ring[i * 2 + 1]
    const xj = ring[j * 2]
    const yj = ring[j * 2 + 1]
    if (yi > py !== yj > py) {
      const x = ((xj - xi) * (py - yi)) / (yj - yi) + xi
      if (px < x) inside = !inside
    }
  }
  return inside
}

function pointInSilhouette(px: number, py: number, polys: Ring[][]): boolean {
  let inside = false
  for (const poly of polys) {
    for (const ring of poly) {
      if (pointInRingEvenOdd(px, py, ring)) inside = !inside
    }
  }
  return inside
}

function pointInConvex(px: number, py: number, poly: Point[]): boolean {
  let sign = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const cross = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x)
    if (Math.abs(cross) < 1e-9) continue
    const s = cross > 0 ? 1 : -1
    if (sign === 0) sign = s
    else if (sign !== s) return false
  }
  return true
}

interface RasterBox {
  minX: number
  minY: number
  cell: number
}

function rasterBox(polys: Ring[][]): RasterBox {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const poly of polys) {
    for (const ring of poly) {
      for (let i = 0; i < ring.length; i += 2) {
        minX = Math.min(minX, ring[i])
        maxX = Math.max(maxX, ring[i])
        minY = Math.min(minY, ring[i + 1])
        maxY = Math.max(maxY, ring[i + 1])
      }
    }
  }
  const side = Math.max(maxX - minX, maxY - minY) + 1
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  return { minX: cx - side / 2, minY: cy - side / 2, cell: side / GRID }
}

function rasterSilhouette(polys: Ring[][], box: RasterBox): { mask: Uint8Array; count: number } {
  const mask = new Uint8Array(GRID * GRID)
  let count = 0
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const px = box.minX + (gx + 0.5) * box.cell
      const py = box.minY + (gy + 0.5) * box.cell
      if (pointInSilhouette(px, py, polys)) {
        mask[gy * GRID + gx] = 1
        count++
      }
    }
  }
  return { mask, count }
}

interface ValidateResult {
  coverage: number
  overlap: number
  excess: number
  worstPieceInside: number
  ok: boolean
}

function validateSolution(solution: PiecePlacement[], polys: Ring[][], box: RasterBox, targetMask: Uint8Array, targetCount: number): ValidateResult {
  const cover = new Uint8Array(GRID * GRID)
  let worstPieceInside = 1
  for (const piece of solution) {
    const poly = getPiecePolygon(piece)
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const p of poly) {
      minX = Math.min(minX, p.x)
      minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x)
      maxY = Math.max(maxY, p.y)
    }
    const gx0 = Math.max(0, Math.floor((minX - box.minX) / box.cell) - 1)
    const gx1 = Math.min(GRID - 1, Math.ceil((maxX - box.minX) / box.cell) + 1)
    const gy0 = Math.max(0, Math.floor((minY - box.minY) / box.cell) - 1)
    const gy1 = Math.min(GRID - 1, Math.ceil((maxY - box.minY) / box.cell) + 1)
    let pieceCells = 0
    let pieceInside = 0
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        const px = box.minX + (gx + 0.5) * box.cell
        const py = box.minY + (gy + 0.5) * box.cell
        if (pointInConvex(px, py, poly)) {
          const idx = gy * GRID + gx
          if (cover[idx] < 2) cover[idx]++
          pieceCells++
          if (targetMask[idx]) pieceInside++
        }
      }
    }
    const insideRatio = pieceCells > 0 ? pieceInside / pieceCells : 0
    if (insideRatio < worstPieceInside) worstPieceInside = insideRatio
  }
  let coveredTarget = 0
  let overlapCells = 0
  let excessCells = 0
  for (let i = 0; i < GRID * GRID; i++) {
    const c = cover[i]
    if (c >= 2) overlapCells++
    if (c >= 1 && !targetMask[i]) excessCells++
    if (c >= 1 && targetMask[i]) coveredTarget++
  }
  const coverage = targetCount ? coveredTarget / targetCount : 0
  const overlap = targetCount ? overlapCells / targetCount : 0
  const excess = targetCount ? excessCells / targetCount : 0
  const ok = coverage >= MIN_COVERAGE && overlap <= MAX_OVERLAP && excess <= MAX_EXCESS && worstPieceInside >= MIN_PIECE_INSIDE
  void polys
  return { coverage, overlap, excess, worstPieceInside, ok }
}

function main(): void {
  const root = path.resolve(process.cwd())
  const outPath = path.join(root, 'android', 'app', 'src', 'main', 'assets', 'levels.json')
  fs.mkdirSync(path.dirname(outPath), { recursive: true })

  const chapterCounts = new Map<string, number>()
  const chapters = CHAPTERS.map((c) => ({
    id: c.id,
    title: c.title,
    titleEn: localizeChapter(c, 'title', 'en'),
    color: c.color,
    tint: c.tint,
    difficulty: c.difficulty,
  }))

  interface ExportedLevel {
    id: string
    i: number
    /** 章节内序号（1 起） */
    n: number
    c: string
    t: string
    /** 英文标题 */
    te: string
    d: number
    s: [string, PieceType, number, number, number, number][]
    g: Ring[][]
  }

  const levels: ExportedLevel[] = []
  let failures = 0
  let minCoverage = 1
  let maxOverlap = 0
  let maxExcess = 0
  let minPieceInside = 1
  let worst: string[] = []

  for (const level of LEVELS) {
    const silhouette = getTargetSilhouette(level.solution)
    const polys: Ring[][] = silhouette
      .map((poly) => poly.map((ring) => flattenRing(ring as [number, number][])).filter((r) => r.length >= 6))
      .filter((poly) => poly.length > 0)

    const box = rasterBox(polys)
    const { mask, count } = rasterSilhouette(polys, box)
    const result = validateSolution(level.solution, polys, box, mask, count)
    if (!result.ok) {
      failures++
      worst.push(`${level.id}(${level.title}) cov=${result.coverage.toFixed(3)} ovl=${result.overlap.toFixed(3)} exc=${result.excess.toFixed(3)}`)
    }
    minCoverage = Math.min(minCoverage, result.coverage)
    maxOverlap = Math.max(maxOverlap, result.overlap)
    maxExcess = Math.max(maxExcess, result.excess)
    minPieceInside = Math.min(minPieceInside, result.worstPieceInside)

    const chapterOrder = (chapterCounts.get(level.chapterId) ?? 0) + 1
    chapterCounts.set(level.chapterId, chapterOrder)

    levels.push({
      id: level.id,
      i: level.index,
      n: chapterOrder,
      c: level.chapterId,
      t: level.title,
      te: levelTitleEn(level.title),
      d: level.difficulty,
      s: level.solution.map((p) => [
        p.id,
        p.type,
        round3(p.x),
        round3(p.y),
        Math.round(p.rotation * 10) / 10,
        p.flipped ? 1 : 0,
      ]),
      g: polys,
    })
  }

  const payload = {
    version: 2,
    grid: GRID,
    thresholds: { minCoverage: MIN_COVERAGE, maxOverlap: MAX_OVERLAP, maxExcess: MAX_EXCESS, minPieceInside: MIN_PIECE_INSIDE },
    chapters: chapters.map((c) => ({ ...c, count: chapterCounts.get(c.id) ?? 0 })),
    levels,
  }

  fs.writeFileSync(outPath, JSON.stringify(payload), 'utf8')
  const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1)
  console.log(`导出完成: ${outPath} (${sizeKb} KB)`)
  console.log(`章节 ${chapters.length}，关卡 ${levels.length}`)
  console.log(`栅格校验: 失败 ${failures} 关 | coverage 最低 ${minCoverage.toFixed(3)} | overlap 最高 ${maxOverlap.toFixed(3)} | excess 最高 ${maxExcess.toFixed(3)} | 单块最低内占比 ${minPieceInside.toFixed(3)}`)
  if (worst.length) {
    console.log('未通过示例:', worst.slice(0, 10).join(', '))
  }
}

main()
