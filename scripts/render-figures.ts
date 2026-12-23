import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { figureFromVertices, solveFigure, type VertexFigureSpec } from './figure-kit'
import { GENUINE_FIGURES, type GenuineFigure } from './genuine-figures'
import { POOL_FIGURES } from './pool-figures'
import { MIRROR_FIGURES } from './mirror-figures'
import { EXPANSION_FIGURES } from './expansion-figures'
import { ARCHITECTURE_ADDITIONS } from './architecture-additions'
import { SCREENSHOT_REDESIGN_FIGURES } from './screenshot-redesign'
import { CLASSIC_FIGURES } from './classic-figures'
import { PEOPLE_FIGURES } from './people-figures'
import { TRANSPORT_FIGURES } from './transport-figures'
import { BUILDING_FIGURES } from './building-figures'
import { GEOMETRY_FIGURES } from './geometry-figures'
const ALL_GENUINE_FIGURES = [
  ...GENUINE_FIGURES,
  ...POOL_FIGURES,
  ...MIRROR_FIGURES,
  ...EXPANSION_FIGURES,
  ...ARCHITECTURE_ADDITIONS,
  ...SCREENSHOT_REDESIGN_FIGURES,
  ...CLASSIC_FIGURES,
  ...PEOPLE_FIGURES,
  ...TRANSPORT_FIGURES,
  ...BUILDING_FIGURES,
  ...GEOMETRY_FIGURES,
]
import { fitLayout, getPiecePolygon, multiPolygonToPath, pointsToSvg, unionPieces } from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'

export interface RenderedFigure {
  spec: { title: string; chapter: string }
  pieces: PiecePlacement[]
}

export function renderSheet(figures: RenderedFigure[], outFile: string, cols = 4) {
  const rows = Math.ceil(figures.length / cols)
  const cellW = 330
  const cellH = 250
  const parts: string[] = []
  figures.forEach((fig, i) => {
    const ox = (i % cols) * cellW
    const oy = Math.floor(i / cols) * cellH
    const level = fig.pieces
    parts.push(`<rect x="${ox + 6}" y="${oy + 6}" width="${cellW - 12}" height="${cellH - 12}" rx="16" fill="#FBFAF7" stroke="#ECEAE4"/>`)
    parts.push(`<text x="${ox + 18}" y="${oy + 30}" font-family="Microsoft YaHei, sans-serif" font-size="16" font-weight="700" fill="#20242E">${fig.spec.title}</text>`)
    const sil = fitLayout(level, ox + 78, oy + 138, 120, 120)
    parts.push(`<path d="${multiPolygonToPath(unionPieces(sil))}" fill="#20242E" fill-rule="evenodd"/>`)
    const col = fitLayout(level, ox + 232, oy + 138, 132, 132)
    for (const p of col) {
      parts.push(`<polygon points="${pointsToSvg(getPiecePolygon(p))}" fill="${p.color}" stroke="#FBFAF7" stroke-width="1.3" stroke-linejoin="round"/>`)
    }
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cellW}" height="${rows * cellH}" viewBox="0 0 ${cols * cellW} ${rows * cellH}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('\n')}</svg>`
  return sharp(Buffer.from(svg)).png().toFile(outFile)
}

export function resolveFigure(fig: GenuineFigure): RenderedFigure {
  if (fig.pieces) {
    return {
      spec: { title: fig.title, chapter: fig.chapter },
      pieces: figureFromVertices({ title: fig.title, chapter: fig.chapter, pieces: fig.pieces } as VertexFigureSpec).pieces,
    }
  }
  if (fig.shapes) {
    return { spec: { title: fig.title, chapter: fig.chapter }, pieces: solveFigure({ title: fig.title, chapter: fig.chapter, shapes: fig.shapes }).pieces }
  }
  throw new Error(`${fig.title}: 既没有 pieces 也没有 shapes`)
}

export async function renderGenuineByChapter() {
  const outDir = path.resolve('scripts/sheets')
  fs.mkdirSync(outDir, { recursive: true })
  const chapters = [...new Set(ALL_GENUINE_FIGURES.map((s) => s.chapter))]
  for (const ch of chapters) {
    const figs: RenderedFigure[] = []
    for (const f of ALL_GENUINE_FIGURES.filter((s) => s.chapter === ch)) {
      try {
        figs.push(resolveFigure(f))
      } catch (e) {
        console.log('  ERR', (e as Error).message)
      }
    }
    console.log(`[${ch}] ok ${figs.length}`)
    if (figs.length) await renderSheet(figs, path.join(outDir, `genuine-${ch}.png`), 4)
  }
}

if (process.argv[1]?.endsWith('render-figures.ts')) {
  await renderGenuineByChapter()
}
