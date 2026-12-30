/**
 * collect-connected-layouts.ts — 汇总仓库所有七巧板布局数据中的「严格连贯」布局。
 * 严格准则：零重叠、并集为单个连通多边形且单环（无洞）、总面积 16。
 * 按 8 种刚体对称 + 平移归一化去重。
 *
 * Run: npx tsx scripts/collect-connected-layouts.ts
 * Output: scripts/connected-layouts.json
 */
import fs from 'node:fs'
import path from 'node:path'
import { getOverlapInfo, multiPolygonArea, unionPieces } from '../src/engine/geometry'
import type { PiecePlacement } from '../src/engine/types'
import { canonicalKey } from './connected-layout-kit'

const dir = 'scripts'
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'))
const seen = new Set<string>()
const out: { key: string; pieces: PiecePlacement[] }[] = []

function isClean(pieces: PiecePlacement[]): boolean {
  if (!Array.isArray(pieces) || pieces.length !== 7) return false
  // 仅保留 0.5 格点 + 90° 朝向的合法格点布局（排除 45° 连续拟合解）
  if (!pieces.every((p) =>
    Math.abs(p.x * 2 - Math.round(p.x * 2)) < 1e-4 &&
    Math.abs(p.y * 2 - Math.round(p.y * 2)) < 1e-4 &&
    Math.abs(((p.rotation % 90) + 90) % 90) < 1e-4,
  )) return false
  if (getOverlapInfo(pieces).total > 1e-4) return false
  const union = unionPieces(pieces)
  return union.length === 1 && union[0].length === 1 && Math.abs(multiPolygonArea(union) - 16) < 1e-3
}

function collect(value: unknown, file: string) {
  if (!value || typeof value !== 'object') return
  if (Array.isArray(value)) {
    if (value.length === 7 && value.every((p) => p && typeof p === 'object' && 'id' in p && 'x' in p && 'rotation' in p)) {
      if (isClean(value as PiecePlacement[])) {
        const key = canonicalKey(value as PiecePlacement[])
        if (!seen.has(key)) { seen.add(key); out.push({ key, pieces: value as PiecePlacement[] }) }
      }
      return
    }
    for (const item of value) collect(item, file)
    return
  }
  const obj = value as Record<string, unknown>
  if (Array.isArray(obj.pieces)) collect(obj.pieces, file)
  for (const v of Object.values(obj)) if (Array.isArray(v) || (v && typeof v === 'object')) collect(v, file)
}

for (const file of files) {
  const before = out.length
  try {
    collect(JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')), file)
  } catch { continue }
  if (out.length > before) console.log(file, '+' + (out.length - before), 'total=' + out.length)
}
console.log('TOTAL strictly connected unique layouts:', out.length)
fs.writeFileSync('scripts/connected-layouts.json', JSON.stringify(out, null, 2), 'utf8')
