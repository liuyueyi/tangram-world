/**
 * merge-fits.ts — 合并精确多边形求解与退火拟合结果，按参考剪影 IoU 择优输出最终关卡数据。
 *
 * 读取：exact-letters.json / exact-tableware.json（精确求解）、fitted-letters.json / fitted-tableware.json（退火拟合）
 * 输出：final-letters.json / final-tableware.json 与 scripts/sheets/final-*.png 对照图
 *
 * Run: npx tsx scripts/merge-fits.ts [--render]
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { getOverlapInfo } from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'
import { gridFromCell, polish, verifyIoU } from './fit-letters'

const root = path.resolve('.')
const FILES: Record<string, string> = {
  letters: 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-29T01-33-36-407Z-aa45c5b5.png',
  tableware: 'C:/Users/bangz/.workbuddy-ai/clipboard-images/clipboard-2026-12-29T01-33-36-410Z-a23ac5d2.png',
}
const matches = JSON.parse(fs.readFileSync(path.join(root, 'scripts/extra-matches.json'), 'utf-8')) as {
  group: string; n: number; bbox: [number, number, number, number]
}[]

interface Item { group: string; n: number; iou?: number; score?: number; pieces: PiecePlacement[] }
const read = (rel: string): Item[] => {
  const p = path.join(root, rel)
  return fs.existsSync(p) ? (JSON.parse(fs.readFileSync(p, 'utf-8')) as Item[]) : []
}

async function main() {
  const render = process.argv.includes('--render')
  for (const group of ['letters', 'tableware']) {
    const { data, info } = await sharp(FILES[group]).raw().toBuffer({ resolveWithObject: true })
    const candidates = [
      ...read(`scripts/exact-${group}.json`),
      ...read(`scripts/fitted-${group}.json`),
      ...read(`scripts/extra-lattice-${group}.json`),
      ...read(`scripts/extra-matched-pieces.json`).filter((x) => x.group === group),
    ].filter((x) => x.pieces && x.pieces.length === 7)
    const byN = new Map<number, Item[]>()
    for (const c of candidates) {
      if (!byN.has(c.n)) byN.set(c.n, [])
      byN.get(c.n)!.push(c)
    }
    const ns = [...byN.keys()].sort((a, b) => a - b)
    const out: { group: string; n: number; iou: number; pieces: PiecePlacement[] }[] = []
    for (const n of ns) {
      const m = matches.find((x) => x.group === group && x.n === n)!
      const targetHi = gridFromCell(data, info.channels, info.width!, m.bbox, 0, 96)
      let best: { iou: number; pieces: PiecePlacement[] } | null = null
      const consider = (pieces: PiecePlacement[]) => {
        if (getOverlapInfo(pieces).total > 0.06) return
        const iou = verifyIoU(pieces, targetHi, 96)
        if (!best || iou > best.iou) best = { iou, pieces }
      }
      for (const c of byN.get(n)!) {
        consider(c.pieces)
        // 有重叠的候选尝试强重叠惩罚精修，归零后仍可能优于其他解
        if (getOverlapInfo(c.pieces).total > 0.06) {
          for (const w of [8.0, 4.0]) {
            const rep = polish(c.pieces, targetHi, w)
            if (rep.overlap <= 0.06) { consider(rep.pieces); break }
          }
        }
      }
      // 对当前最优解再做一次轻度精修
      if (best) {
        const b = best as { iou: number; pieces: PiecePlacement[] }
        const p = polish(b.pieces, targetHi, 2.0)
        if (p.overlap <= 0.06 && p.iou > b.iou) best = { iou: p.iou, pieces: p.pieces }
      }
      if (!best) { console.log(`${group}#${n}: NO VALID SOLUTION`); continue }
      console.log(`${group}#${n}: iou=${best.iou.toFixed(3)}`)
      out.push({ group, n, iou: best.iou, pieces: best.pieces })
    }
    fs.writeFileSync(path.join(root, `scripts/final-${group}.json`), JSON.stringify(out, null, 2))
    console.log('saved', `scripts/final-${group}.json`, out.length, 'avg', (out.reduce((s, x) => s + x.iou, 0) / out.length).toFixed(3))
    if (render) await renderSheet(group, out)
  }
}

async function renderSheet(group: string, items: { group: string; n: number; iou: number; pieces: PiecePlacement[] }[]) {
  const { fitLayout, multiPolygonToPath, unionPieces } = await import('../src/engine/geometry')
  const cols = 7, cellW = 200, cellH = 170
  const rows = Math.ceil(items.length / cols)
  const parts: string[] = []
  for (let i = 0; i < items.length; i++) {
    const m = items[i]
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
  const out = path.join(root, `scripts/sheets/final-${group}.png`)
  await sharp(Buffer.from(svg)).png().toFile(out)
  console.log('sheet', out)
}

main()
