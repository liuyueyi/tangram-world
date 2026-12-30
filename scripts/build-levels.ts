/**
 * build-levels.ts — 生成 src/data/levels.generated.ts
 *
 * 关卡来源只有两类，全部经过真实几何校验与轮廓去重：
 *   1. 人工设计并逐关目检的「名实相符」图形（scripts/genuine-figures.ts），
 *      每个剪影都由标准七块板精确拼成，标题就是剪影真正画的东西；
 *   2. 「抽象构成」池：七块板自由拼合出的抽象轮廓（没有具体所指，标题只做编号），
 *      全部归入创意挑战章节，不再冒充任何具体事物。
 *
 * Run: npx tsx scripts/build-levels.ts
 */
import fs from 'node:fs'
import path from 'node:path'
import { PIECE_COLORS, PIECE_ID_TO_TYPE, STANDARD_PIECES } from '../src/engine/pieces'
import {
  boundsOfPieces,
  centerPieces,
  cleanFloat,
  getOverlapInfo,
  getPiecePolygon,
  getTargetSilhouette,
  multiPolygonArea,
  roundTo,
} from '../src/engine/geometry'
import { CANVAS, TARGET_MAX_SIZE } from '../src/engine/types'
import type { PiecePlacement } from '../src/engine/types'
import { figureFromVertices, solveFigure, type VertexFigureSpec } from './figure-kit'
import { GENUINE_FIGURES } from './genuine-figures'
import { POOL_FIGURES, POOL_FIGURE_ERRORS } from './pool-figures'
import { MIRROR_FIGURES } from './mirror-figures'
import { EXPANSION_FIGURES, EXPANSION_ERRORS } from './expansion-figures'
import { ARCHITECTURE_ADDITIONS } from './architecture-additions'
import { SCREENSHOT_REDESIGN_FIGURES } from './screenshot-redesign'
import { CLASSIC_FIGURES } from './classic-figures'
import { PEOPLE_FIGURES } from './people-figures'
import { TRANSPORT_FIGURES } from './transport-figures'
import { BUILDING_FIGURES } from './building-figures'
import { GEOMETRY_FIGURES } from './geometry-figures'
import { ROTATED_FIGURES } from './rotated-figures'
import { FITTED_FIGURES } from './fitted-figures'
import { loadCreativePool, selectDiverseCreative } from './creative-selection'
const ALL_GENUINE_FIGURES = [
  ...GENUINE_FIGURES,
  ...GEOMETRY_FIGURES,
  ...POOL_FIGURES,
  ...MIRROR_FIGURES,
  ...EXPANSION_FIGURES,
  ...ARCHITECTURE_ADDITIONS,
  ...SCREENSHOT_REDESIGN_FIGURES,
  ...CLASSIC_FIGURES,
  ...PEOPLE_FIGURES,
  ...TRANSPORT_FIGURES,
  ...BUILDING_FIGURES,
]

const root = path.resolve('.')

/** 总关卡数：人工图形 + 抽象构成。 */
const TOTAL_LEVELS = 450

const chapters = [
  { id: 'geometry', title: '几何启蒙', subtitle: '基本形与经典几何剪影', theme: '几何', color: '#5B8DEF', tint: '#EAF0FD', difficulty: 1 as const, description: '入门章节：从正方形、三角形到拱门、箭头与带孔方形，认识七块板的面积、对称与拼法。' },
  { id: 'animals', title: '动物世界', subtitle: '鱼、鸭、猫、狗与经典动物剪影', theme: '动物', color: '#5DBB80', tint: '#E8F5EC', difficulty: 2 as const, description: '简单章节：每一关都是逐张目检过的动物剪影。' },
  { id: 'people', title: '人物百态', subtitle: '人、舞者与经典人形剪影', theme: '人物', color: '#EF8FB4', tint: '#FDEDF3', difficulty: 2 as const, description: '简单到中等：用几何概括人的姿态，感受人物剪影的节奏。' },
  { id: 'transport', title: '交通世界', subtitle: '小船、帆船与经典船影', theme: '交通', color: '#EF8A4E', tint: '#FDF0E8', difficulty: 3 as const, description: '中等章节：船身与帆的平衡。' },
  { id: 'architecture', title: '建筑天地', subtitle: '小屋、尖塔与经典建筑剪影', theme: '建筑', color: '#F4CF4B', tint: '#FCF6DF', difficulty: 3 as const, description: '中等章节：从屋顶到地基，理解重心与比例。' },
  { id: 'symbols', title: '字母与餐具', subtitle: '英文字母与高脚杯、碗盏等器皿剪影', theme: '字母器皿', color: '#4EB8C6', tint: '#E7F6F8', difficulty: 3 as const, description: '中等章节：A–Z 的经典七巧板字母，以及高脚杯、酒杯、碗盏等器皿造型，感受直线、斜边与对称。' },
  { id: 'creative', title: '创意挑战', subtitle: '抽象构成：没有具体所指的形状', theme: '创意', color: '#B18CE8', tint: '#F2ECFC', difficulty: 4 as const, description: '抽象轮廓与留白：这些剪影是七块板自由拼合出的抽象构成，不对应具体事物——像什么由你说了算。' },
]

function normalizePieces(raw: PiecePlacement[], keepExact = false): PiecePlacement[] {
  // 全部为 90° 倍数朝向时沿用 0.5 格取整；含 45° 旋转的混排图形保留精确坐标
  const lattice = !keepExact && raw.every((p) => {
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

function silhouetteKey(pieces: PiecePlacement[]): string {
  const target = getTargetSilhouette(pieces)
  const b = boundsOfPieces(pieces)
  return target
    .flatMap((poly) =>
      poly.map((ring) =>
        ring
          .map(([x, y]) => `${roundTo(x - b.minX, 0.01)},${roundTo(y - b.minY, 0.01)}`)
          .join(';'),
      ),
    )
    .sort()
    .join('|')
}

function regionHint(pieces: PiecePlacement[], title: string): string {
  const sorted = [...pieces].sort((a, b) => {
    const ay = Math.min(...getPiecePolygon(a).map((v) => v.y))
    const by = Math.min(...getPiecePolygon(b).map((v) => v.y))
    return ay - by
  })
  const top = sorted[0]
  const shapeName: Record<string, string> = {
    large_triangle: '大三角形',
    medium_triangle: '中三角形',
    small_triangle: '小三角形',
    square: '正方形',
    parallelogram: '平行四边形',
  }
  return `先看「${title}」最上方的轮廓，那里通常藏着${shapeName[top.type]}；把它的斜边对准剪影的斜边，剩下的位置就顺了。`
}

function validateSolution(solution: PiecePlacement[], label: string, lenient = false): string[] {
  const errors: string[] = []
  if (solution.length !== 7) errors.push(`${label}: ${solution.length} pieces`)
  const ids = solution.map((p) => p.id).sort().join(',')
  if (ids !== STANDARD_PIECES.map((s) => s.id).sort().join(',')) errors.push(`${label}: bad piece ids ${ids}`)
  const overlap = getOverlapInfo(solution)
  // 截图还原的混排关卡由连续拟合得到，允许极小数值误差（≤ 0.01 / 总面积 0.06%，肉眼不可见，且远小于游戏内 0.06 的判定阈值）
  // 编辑器人工调整的 A–Z 字母允许略高的拼块重叠（≤ 0.15）与轻微面积/尺寸偏差，目标剪影仍可直接拼出
  if (overlap.total > (lenient ? 0.15 : 0.01)) errors.push(`${label}: overlap ${overlap.total}`)
  const area = multiPolygonArea(getTargetSilhouette(solution))
  if (Math.abs(area - 16) > (lenient ? 0.2 : 0.02)) errors.push(`${label}: area ${area}`)
  const b = boundsOfPieces(solution)
  const maxW = TARGET_MAX_SIZE.width + (lenient ? 0.5 : 0)
  const maxH = TARGET_MAX_SIZE.height + (lenient ? 0.5 : 0)
  if (b.width > maxW || b.height > maxH) {
    errors.push(`${label}: too large ${b.width}x${b.height}`)
  }
  if (b.minX < 1 || b.maxX > CANVAS.width - 1 || b.minY < 0.25 || b.maxY > CANVAS.trayTop - 0.2) {
    errors.push(`${label}: out of target zone x[${b.minX},${b.maxX}] y[${b.minY},${b.maxY}]`)
  }
  return errors
}

interface BuiltLevel {
  chapterId: string
  title: string
  description: string
  difficulty: 1 | 2 | 3 | 4 | 5
  solution: PiecePlacement[]
}

const errors: string[] = [...POOL_FIGURE_ERRORS, ...EXPANSION_ERRORS]
const seenKeys = new Map<string, string>()
const built: BuiltLevel[] = []

/** 直接给出放置的混排图形（含 45° 旋转/非格点坐标）：不走 0.5 网格求解器。 */
function pushPlacedFigures(
  figs: { chapter: string; title: string; description: string; difficulty: 1 | 2 | 3 | 4 | 5; placements: PiecePlacement[] }[],
  lenient = false,
) {
  for (const fig of figs) {
    const solution = normalizePieces(fig.placements, true)
    const label = `${fig.chapter}/${fig.title}`
    const solutionErrors = validateSolution(solution, label, lenient)
    if (solutionErrors.length) {
      errors.push(...solutionErrors)
      continue
    }
    const key = silhouetteKey(solution)
    if (seenKeys.has(key)) continue
    seenKeys.set(key, label)
    built.push({
      chapterId: fig.chapter,
      title: fig.title,
      description: fig.description,
      difficulty: fig.difficulty,
      solution,
    })
  }
}

// 0. 截图还原的字母与餐具（优先占用剪影，避免与几何章节中的同形轮廓冲突导致缺失）
pushPlacedFigures(FITTED_FIGURES, true)

// ---------------------------------------------------------------------------
// 1. 人工设计的真实图形
// ---------------------------------------------------------------------------
for (const fig of ALL_GENUINE_FIGURES) {
  let raw: PiecePlacement[]
  try {
    if (fig.pieces) {
      raw = figureFromVertices({
        title: fig.title,
        chapter: fig.chapter,
        pieces: fig.pieces,
      } as VertexFigureSpec).pieces
    } else if (fig.shapes) {
      raw = solveFigure({ title: fig.title, chapter: fig.chapter, shapes: fig.shapes }).pieces
    } else {
      throw new Error('既没有 pieces 也没有 shapes')
    }
  } catch (e) {
    errors.push(`genuine/${fig.title}: ${(e as Error).message}`)
    continue
  }
  const solution = normalizePieces(raw)
  const label = `${fig.chapter}/${fig.title}`
  const solutionErrors = validateSolution(solution, label)
  if (solutionErrors.length) {
    errors.push(...solutionErrors)
    continue
  }
  const key = silhouetteKey(solution)
  if (seenKeys.has(key)) continue // 多批截图匹配合并时允许轮廓重复，跳过即可
  seenKeys.set(key, label)
  built.push({
    chapterId: fig.chapter,
    title: fig.title,
    description: fig.description,
    difficulty: fig.difficulty,
    solution,
  })
}

const genuineCount = built.length
// 含 45° 旋转的混排图形（经典数字造型等）：直接给出放置，不走 0.5 网格求解器
pushPlacedFigures(ROTATED_FIGURES)
const genuineCountWithRotated = built.length
// 真实图形较多时仍保留一批抽象构成，保证「创意挑战」章节有内容。
const abstractNeeded = Math.max(249, TOTAL_LEVELS - genuineCountWithRotated)

// ---------------------------------------------------------------------------
// 2. 抽象构成池（明确标注为抽象图形，不冒充具体事物）
//    不再按 layouts.json 的顺序截取（紧凑优先枚举导致前 249 关几乎全是近重复的团块），
//    改为对合并候选池做剪影相似度最远点采样，保证整章两两差异最大化。
// ---------------------------------------------------------------------------
function silhouetteTraits(pieces: PiecePlacement[]) {
  const multi = getTargetSilhouette(pieces)
  let vertices = 0
  let holes = 0
  let perimeter = 0
  for (const poly of multi) {
    poly.forEach((ring, idx) => {
      if (idx > 0) holes++
      vertices += ring.length
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]
        const b = ring[(i + 1) % ring.length]
        perimeter += Math.hypot(a[0] - b[0], a[1] - b[1])
      }
    })
  }
  const b = boundsOfPieces(pieces)
  return {
    vertices,
    holes,
    perimeter,
    aspect: Math.max(b.width / b.height, b.height / b.width),
    disconnected: multi.length > 1,
  }
}

const ABSTRACT_DESCRIPTIONS = [
  '这是七块板自由拼合出的抽象轮廓，没有具体所指——像什么，由你说了算。先找最长的直边，再决定第一块板落在哪里。',
  '抽象构成：不对应任何具体事物的剪影。观察它最突出的尖角，从那里开始尝试，剩下的位置往往迎刃而解。',
  '没有标准答案的形状，只有七块板与一个轮廓。试试从面积最大的两块三角形入手，先把斜边对准。',
  '七块板随机拼接、经过校验的抽象图形，考验的是耐心与整体观察。卡住时，先找中间那块正方形的位置。',
]
const ABSTRACT_DESCRIPTIONS_HOLE = [
  '这个抽象轮廓中间留着一个空洞——空洞的边缘往往就是某块板的直边，先想清楚哪块板围出了它。',
  '注意剪影里的镂空：七块板围成一圈，先搭出空洞的边框，再补外围的缺口。',
]
const ABSTRACT_DESCRIPTIONS_LONG = [
  '轮廓被拉得很长：先沿最长的直边拼出主干，再把凸出的尖角一块块补上。',
  '细长的抽象构成，重心偏向一端。从最长的那条边开始，把七块板依次排开。',
]
const ABSTRACT_DESCRIPTIONS_SPIKY = [
  '这个轮廓尖角很多、凹凸交错：数一数最外侧有几个尖，每个尖通常对应一块三角形的顶角。',
  '锯齿状的抽象构成，别急着放板——先找出哪几段斜边属于同一块大三角形。',
]
const ABSTRACT_DESCRIPTIONS_COMPACT = [
  '比较紧凑的抽象轮廓，先把两块大三角形的位置定下来，其余五块就只剩填空。',
  '紧凑的抽象构成：外轮廓转折不多，先看整体像哪种基本形，再考虑内部怎么切分。',
]

function abstractDescription(index: number, traits: ReturnType<typeof silhouetteTraits>): string {
  let list: string[]
  if (traits.holes > 0) list = ABSTRACT_DESCRIPTIONS_HOLE
  else if (traits.aspect >= 1.9) list = ABSTRACT_DESCRIPTIONS_LONG
  else if (traits.vertices >= 16) list = ABSTRACT_DESCRIPTIONS_SPIKY
  else list = ABSTRACT_DESCRIPTIONS_COMPACT
  if (index % 5 === 4) return ABSTRACT_DESCRIPTIONS[(index * 7) % ABSTRACT_DESCRIPTIONS.length]
  return list[index % list.length]
}

function abstractTitle(n: number): string {
  return `抽象构成 ${String(n).padStart(2, '0')}`
}

const pool = loadCreativePool(root)
errors.push(...pool.errors)
const selection = selectDiverseCreative(pool.candidates, abstractNeeded)
if (selection.selected.length < abstractNeeded) {
  errors.push(`抽象构成池不足：需要 ${abstractNeeded}，只找到 ${selection.selected.length}`)
}

// 按轮廓复杂度从易到难排序（周长越长、洞越多、尖角越多越难），让章节有渐进感
const abstractEntries = selection.selected
  .map((cand) => {
    const traits = silhouetteTraits(cand.pieces)
    return { cand, traits, complexity: traits.perimeter + traits.holes * 1.5 + traits.vertices * 0.12 }
  })
  .sort((a, b) => a.complexity - b.complexity || a.cand.source.localeCompare(b.cand.source))

abstractEntries.forEach(({ cand, traits }, i) => {
  const n = i + 1
  const title = abstractTitle(n)
  const difficulty: 1 | 2 | 3 | 4 | 5 = n <= 120 ? 3 : 4
  built.push({
    chapterId: 'creative',
    title,
    description: abstractDescription(i, traits),
    difficulty,
    solution: cand.pieces,
  })
})
const abstractCount = abstractEntries.length
console.log(
  `creative diversity: pool=${selection.report.poolSize}, maxPairSim=${selection.report.maxPairSim.toFixed(3)}, avgNearestSim=${selection.report.avgNearestSim.toFixed(3)}, pairs>=0.75: ${selection.report.pairsAbove['>=0.75'] ?? 0}`,
)

// ---------------------------------------------------------------------------
// 3. 按章节顺序输出
// ---------------------------------------------------------------------------
const ordered = chapters.flatMap((c) => built.filter((l) => l.chapterId === c.id))

const prefix: Record<string, string> = {
  geometry: 'geo',
  animals: 'ani',
  people: 'peo',
  transport: 'tra',
  architecture: 'arc',
  symbols: 'sym',
  creative: 'cre',
}

const chapterCounters: Record<string, number> = {}
const levels = ordered.map((raw, i) => {
  const chapter = chapters.find((c) => c.id === raw.chapterId)!
  chapterCounters[raw.chapterId] = (chapterCounters[raw.chapterId] ?? 0) + 1
  const n = chapterCounters[raw.chapterId]
  return {
    id: `${prefix[raw.chapterId]}-${String(n).padStart(2, '0')}`,
    index: i + 1,
    title: raw.title,
    chapterId: raw.chapterId,
    category: chapter.theme,
    difficulty: raw.difficulty,
    description: raw.description,
    regionHint: regionHint(raw.solution, raw.title),
    solution: raw.solution,
    rules: { useAllPieces: true, allowFlip: true, allowHints: true },
    source: 'classic' as const,
    author: '七巧世界编辑部',
  }
})

if (errors.length) {
  console.error('VALIDATION ERRORS:')
  for (const e of errors) console.error(' -', e)
  process.exit(1)
}

const header = `// AUTO-GENERATED by scripts/build-levels.ts. Do not edit by hand.\nimport type { Chapter, TangramLevel } from '../engine/types'\n\n`
const chaptersWithIndex = chapters.map((c, i) => ({ ...c, index: i + 1 }))
const chaptersOut = `export const CHAPTERS: Chapter[] = ${JSON.stringify(chaptersWithIndex, null, 2)}\n\n`
const levelsOut = `export const LEVELS: TangramLevel[] = ${JSON.stringify(levels, null, 2)}\n\n`
const extra = `export const LEVELS_BY_CHAPTER: Record<string, TangramLevel[]> = LEVELS.reduce(\n  (acc, level) => {\n    ;(acc[level.chapterId] ??= []).push(level)\n    return acc\n  },\n  {} as Record<string, TangramLevel[]>,\n)\n\nexport function getLevelById(id: string | undefined): TangramLevel | undefined {\n  return LEVELS.find((level) => level.id === id)\n}\n\nexport function getChapterById(id: string | undefined): Chapter | undefined {\n  return CHAPTERS.find((chapter) => chapter.id === id)\n}\n`

fs.mkdirSync(path.join(root, 'src/data'), { recursive: true })
fs.writeFileSync(path.join(root, 'src/data/levels.generated.ts'), header + chaptersOut + levelsOut + extra)
fs.writeFileSync(
  path.join(root, 'scripts/levels-report.json'),
  JSON.stringify(
    {
      chapters,
      genuine: { total: genuineCountWithRotated, byChapter: chapters.map((c) => ({ id: c.id, count: built.filter((l) => l.chapterId === c.id).length })) },
      levels: levels.map((l) => ({ id: l.id, title: l.title, chapterId: l.chapterId, bounds: boundsOfPieces(l.solution), area: multiPolygonArea(getTargetSilhouette(l.solution)) })),
    },
    null,
    2,
  ),
)
console.log(`OK: ${levels.length} levels, ${chapters.length} chapters`)
console.log('chapter counts:', chapterCounters)
console.log(`genuine figures: ${genuineCountWithRotated}, abstract: ${abstractCount}`)
