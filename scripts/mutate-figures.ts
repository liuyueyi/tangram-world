/**
 * mutate-figures.ts — 在已目检图形的基础上做小幅拼块扰动，生成同主题候选变体。
 * 只保留几何合法、轮廓与原型不同且尺寸合规的结果，供人工目检是否仍像原物。
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { GENUINE_FIGURES, type GenuineFigure } from './genuine-figures'
import { POOL_FIGURES } from './pool-figures'
import { MIRROR_FIGURES } from './mirror-figures'
import { resolveFigure } from './render-figures'
import {
  boundsOfPieces,
  centerLayout,
  cleanFloat,
  getOverlapInfo,
  getPiecePolygon,
  getTargetSilhouette,
  multiPolygonArea,
  multiPolygonToPath,
  pointsToSvg,
  roundTo,
  unionPieces,
  fitLayout,
} from '../src/engine/geometry'
import { CANVAS, TARGET_MAX_SIZE } from '../src/engine/types'
import type { PiecePlacement } from '../src/engine/types'

const ALL = [...GENUINE_FIGURES, ...POOL_FIGURES, ...MIRROR_FIGURES]

function key(pieces: PiecePlacement[]): string {
  const b = boundsOfPieces(pieces)
  return getTargetSilhouette(pieces)
    .flatMap((poly) => poly.map((ring) => ring.map(([x, y]) => `${roundTo(x - b.minX, 0.05)},${roundTo(y - b.minY, 0.05)}`).join(';')))
    .sort()
    .join('|')
}

function ok(pieces: PiecePlacement[]): boolean {
  if (getOverlapInfo(pieces).total > 1e-4) return false
  if (Math.abs(multiPolygonArea(getTargetSilhouette(pieces)) - 16) > 1e-3) return false
  const b = boundsOfPieces(pieces)
  if (b.width > TARGET_MAX_SIZE.width || b.height > TARGET_MAX_SIZE.height) return false
  if (b.minX < 1 || b.maxX > CANVAS.width - 1 || b.minY < 0.25 || b.maxY > CANVAS.trayTop - 0.2) return false
  return true
}

function clone(pieces: PiecePlacement[]): PiecePlacement[] {
  return pieces.map((p) => ({ ...p }))
}

export function mutateSeed(seed: GenuineFigure, max = 20): GenuineFigure[] {
  let base: PiecePlacement[]
  try {
    base = resolveFigure(seed).pieces
  } catch {
    return []
  }
  const baseKey = key(base)
  const out: GenuineFigure[] = []
  const seen = new Set<string>([baseKey])
  const shifts = [-1, -0.5, 0, 0.5, 1]
  const collect = (next: PiecePlacement[]) => {
    if (out.length >= max) return
    const centered = centerLayout(next, CANVAS.targetCenterX, CANVAS.targetCenterY, 0.5)
    if (!ok(centered)) return
    const k = key(centered)
    if (seen.has(k)) return
    seen.add(k)
    out.push({
      title: `${seed.title}·变体${out.length + 1}`,
      chapter: seed.chapter,
      description: seed.description,
      difficulty: seed.difficulty,
      pieces: centered.map((p) => getPiecePolygon(p).map((v) => [roundTo(v.x, 0.5), roundTo(v.y, 0.5)] as [number, number])),
    })
  }

  // 单块平移/旋转
  for (let pi = 0; pi < base.length && out.length < max; pi++) {
    for (const dx of shifts) {
      for (const dy of shifts) {
        if (dx === 0 && dy === 0) continue
        for (const rotation of [0, 90, 180, 270]) {
          for (const flipped of [false, true]) {
            const next = clone(base)
            next[pi] = { ...next[pi], x: roundTo(next[pi].x + dx, 0.5), y: roundTo(next[pi].y + dy, 0.5), rotation, flipped }
            collect(next)
          }
        }
      }
    }
  }

  // 双块反向平移，便于在保持重心的同时挪动屋顶/船帆/四肢
  const pairShifts = [-1, -0.5, 0.5, 1]
  for (let i = 0; i < base.length && out.length < max; i++) {
    for (let j = i + 1; j < base.length && out.length < max; j++) {
      for (const dx of pairShifts) {
        for (const dy of pairShifts) {
          const next = clone(base)
          next[i] = { ...next[i], x: roundTo(next[i].x + dx, 0.5), y: roundTo(next[i].y + dy, 0.5) }
          next[j] = { ...next[j], x: roundTo(next[j].x - dx, 0.5), y: roundTo(next[j].y - dy, 0.5) }
          collect(next)
          next[i] = { ...next[i], rotation: 90 }
          collect(next)
          next[j] = { ...next[j], rotation: 270 }
          collect(next)
        }
      }
    }
  }
  return out
}

export async function renderVariants(variants: GenuineFigure[], outFile: string, cols = 5) {
  if (!variants.length) throw new Error('没有可用于渲染的变体')
  const cellW = 260
  const cellH = 210
  const rows = Math.ceil(variants.length / cols)
  const parts: string[] = []
  for (let i = 0; i < variants.length; i++) {
    const fig = variants[i]
    const pieces = resolveFigure(fig).pieces
    const ox = (i % cols) * cellW
    const oy = Math.floor(i / cols) * cellH
    parts.push(`<rect x="${ox + 6}" y="${oy + 6}" width="${cellW - 12}" height="${cellH - 12}" rx="14" fill="#FBFAF7" stroke="#ECEAE4"/>`)
    parts.push(`<text x="${ox + 16}" y="${oy + 28}" font-family="Microsoft YaHei, sans-serif" font-size="13" font-weight="700" fill="#20242E">${fig.title}</text>`)
    const sil = fitLayout(pieces, ox + 130, oy + 125, 150, 130)
    parts.push(`<path d="${multiPolygonToPath(unionPieces(sil))}" fill="#20242E" fill-rule="evenodd"/>`)
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cellW}" height="${rows * cellH}" viewBox="0 0 ${cols * cellW} ${rows * cellH}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('\n')}</svg>`
  await sharp(Buffer.from(svg)).png().toFile(path.resolve(outFile))
}

if (process.argv[1]?.endsWith('mutate-figures.ts')) {
  const chapter = process.argv[2] as GenuineFigure['chapter']
  const seedTitle = process.argv[3]
  const max = Number(process.argv[4] ?? 24)
  const out = process.argv[5] ?? 'scripts/sheets/variants.png'
  const seed = ALL.find((f) => f.chapter === chapter && f.title === seedTitle)
  if (!seed) throw new Error(`seed not found: ${chapter}/${seedTitle}`)
  const variants = mutateSeed(seed, max)
  await renderVariants(variants, out, 5)
  fs.writeFileSync(path.resolve(`scripts/variants-${chapter}-${seedTitle}.json`), JSON.stringify(variants, null, 2))
  console.log(`${chapter}/${seedTitle}: ${variants.length} variants -> ${out}`)
}
