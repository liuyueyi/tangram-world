/**
 * analyze-creative-diversity.ts — 检查「创意挑战」章节剪影相似度分布。
 *
 * 输出：
 *   - 两两相似度（8 朝向最大 IoU）的分位数、高相似对数量；
 *   - 相似度最高的若干对（> 阈值）；
 *   - 每个关卡与「最近邻」的相似度，按最近邻相似度排序看哪些关卡是凑数的重复品。
 *
 * Run: npx tsx scripts/analyze-creative-diversity.ts
 */
import fs from 'node:fs'
import path from 'node:path'
import { LEVELS } from '../src/data/levels.generated'
import {
  silhouetteSignature,
  silhouetteSimilarity,
  type SilhouetteSignature,
} from './silhouette-similarity'

const levels = LEVELS.filter((l) => l.chapterId === 'creative')
console.log(`创意挑战章节共 ${levels.length} 关`)

const t0 = Date.now()
const sigs: SilhouetteSignature[] = levels.map((l) => silhouetteSignature(l.solution))
console.log(`签名计算 ${Date.now() - t0}ms`)

const t1 = Date.now()
const nearest: { i: number; sim: number; j: number }[] = levels.map((_, i) => ({ i, sim: 0, j: -1 }))
const pairs: { i: number; j: number; sim: number }[] = []
for (let i = 0; i < levels.length; i++) {
  for (let j = i + 1; j < levels.length; j++) {
    const sim = silhouetteSimilarity(sigs[i], sigs[j])
    pairs.push({ i, j, sim })
    if (sim > nearest[i].sim) nearest[i] = { i, sim, j }
    if (sim > nearest[j].sim) nearest[j] = { i: j, sim, j: i }
  }
}
console.log(`两两比较 ${Date.now() - t1}ms`)

pairs.sort((a, b) => b.sim - a.sim)
const sims = pairs.map((p) => p.sim).sort((a, b) => a - b)
const q = (p: number) => sims[Math.min(sims.length - 1, Math.floor(p * sims.length))]
console.log(
  `相似度分位: p50=${q(0.5).toFixed(3)} p75=${q(0.75).toFixed(3)} p90=${q(0.9).toFixed(3)} p95=${q(0.95).toFixed(3)} p99=${q(0.99).toFixed(3)} max=${sims[sims.length - 1].toFixed(3)}`,
)
for (const th of [0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6]) {
  const count = pairs.filter((p) => p.sim >= th).length
  const involved = new Set<number>()
  for (const p of pairs) if (p.sim >= th) involved.add(p.i), involved.add(p.j)
  console.log(`相似度 ≥ ${th}: ${count} 对，涉及 ${involved.size} 关`)
}
console.log('\n最相似的 25 对:')
for (const p of pairs.slice(0, 25)) {
  console.log(`  ${p.sim.toFixed(3)}  ${levels[p.i].id}(${levels[p.i].title}) ↔ ${levels[p.j].id}(${levels[p.j].title})`)
}

const byNearest = [...nearest].sort((a, b) => b.sim - a.sim)
console.log('\n最近邻相似度最高的 25 关（重复风险最高）:')
for (const n of byNearest.slice(0, 25)) {
  console.log(
    `  ${n.sim.toFixed(3)}  ${levels[n.i].id}(${levels[n.i].title}) ~ ${levels[n.j].id}(${levels[n.j].title})`,
  )
}
const avgNearest = nearest.reduce((s, n) => s + n.sim, 0) / nearest.length
console.log(`\n平均最近邻相似度: ${avgNearest.toFixed(3)}`)
console.log(`最近邻相似度 ≥0.85 的关卡数: ${nearest.filter((n) => n.sim >= 0.85).length}`)
console.log(`最近邻相似度 ≥0.8 的关卡数: ${nearest.filter((n) => n.sim >= 0.8).length}`)

// 可选：渲染相似度最高的若干对为对照图，便于目检
if (process.argv.includes('--render')) {
  const sharp = (await import('sharp')).default
  const { getPiecePolygon, multiPolygonToPath, pointsToSvg, unionPieces } = await import('../src/engine/geometry')
  const { fitLayout } = await import('../src/engine/geometry')
  const topN = 24
  const cellW = 240
  const cellH = 170
  const cols = 4
  const rows = Math.ceil(topN / cols)
  const parts: string[] = []
  for (let k = 0; k < topN; k++) {
    const p = pairs[k]
    const ox = (k % cols) * cellW
    const oy = Math.floor(k / cols) * cellH
    parts.push(
      `<rect x="${ox + 4}" y="${oy + 4}" width="${cellW - 8}" height="${cellH - 8}" rx="12" fill="#FBFAF7" stroke="#ECEAE4"/>`,
    )
    parts.push(
      `<text x="${ox + 12}" y="${oy + 22}" font-family="Arial" font-size="12" font-weight="700" fill="#20242E">${p.sim.toFixed(3)}  ${levels[p.i].id} ↔ ${levels[p.j].id}</text>`,
    )
    for (const [idx, lvl] of [levels[p.i], levels[p.j]].entries()) {
      const sil = fitLayout(lvl.solution, ox + 64 + idx * 112, oy + 100, 96, 110)
      parts.push(`<path d="${multiPolygonToPath(unionPieces(sil))}" fill="#20242E" fill-rule="evenodd"/>`)
    }
    // 拼块着色示意（可选）
    void getPiecePolygon
    void pointsToSvg
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cellW}" height="${rows * cellH}" viewBox="0 0 ${cols * cellW} ${rows * cellH}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('\n')}</svg>`
  const out = path.resolve('scripts/sheets/creative-similarity-top.png')
  await sharp(Buffer.from(svg)).png().toFile(out)
  console.log('wrote', out)
  fs.writeFileSync(path.resolve('scripts/creative-similarity-report.json'), JSON.stringify({ nearest, pairs: pairs.slice(0, 200) }, null, 2))
}
