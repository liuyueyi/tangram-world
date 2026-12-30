/**
 * figure-kit.ts — 从「剪影多边形」反解七巧板拼法的工具。
 *
 * 设计流程（保证剪影与名称相符）：
 *   1. 先在 0.5 网格上画出目标剪影轮廓（顶点坐标为 0.5 的倍数，边为水平/垂直/45° 斜线，面积恰为 16）。
 *   2. 用精确覆盖（exact cover）求解器把剪影拆成标准七块板：2 大三角 + 1 中三角 + 1 正方形 + 1 平行四边形 + 2 小三角。
 *   3. 解的每一块都落在 0.5 网格上，旋转为 90° 的倍数，翻转状态明确，可被 src/engine 直接校验。
 */
import { PIECE_DEFS, PIECE_COLORS, PIECE_ID_TO_TYPE, STANDARD_PIECES } from '../src/engine/pieces'
import { getOverlapInfo, multiPolygonArea, getTargetSilhouette, boundsOfPieces } from '../src/engine/geometry'
import type { PieceId, PiecePlacement, PieceType, Point } from '../src/engine/types'

export type LatticePoint = [number, number]

export interface FigureSpec {
  title: string
  chapter: 'geometry' | 'animals' | 'people' | 'transport' | 'architecture' | 'creative' | 'symbols'
  description?: string
  /**
   * 剪影 = 若干简单多边形的并集（世界坐标，顶点为 0.5 的倍数，边为水平/垂直/45° 斜线）。
   * 例如「头 + 身体 + 尾巴 + 耳朵」分别写成矩形/三角形，重叠部分自动合并。
   */
  shapes: LatticePoint[][]
  /** 可选的难度；缺省由章节决定。 */
  difficulty?: 1 | 2 | 3 | 4 | 5
}

// ---------------------------------------------------------------------------
// 原子三角形格：把 0.5×0.5 的格子用两条对角线切成 4 个原子三角形
// ---------------------------------------------------------------------------
const H = 2 // world -> half-unit (0.5) lattice multiplier

function toH(p: LatticePoint): [number, number] {
  return [Math.round(p[0] * H), Math.round(p[1] * H)]
}

function pointInPolygon(x: number, y: number, poly: [number, number][]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0]
    const yi = poly[i][1]
    const xj = poly[j][0]
    const yj = poly[j][1]
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

interface AtomicGrid {
  key: (i: number, j: number, k: number) => number
  cells: Set<number>
  index: Map<number, number>
  count: number
}

function insideAny(x: number, y: number, polys: [number, number][][]): boolean {
  for (const poly of polys) if (pointInPolygon(x, y, poly)) return true
  return false
}

export function buildGrid(polysH: [number, number][][]): AtomicGrid {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const polyH of polysH) {
    for (const [x, y] of polyH) {
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
  }
  const stride = (maxY - minY + 2) * 4
  const base = (minX - 1) * stride + (minY - 1) * 4
  const key = (i: number, j: number, k: number) => base + i * stride + j * 4 + k
  const cells = new Set<number>()
  for (let i = minX - 1; i <= maxX; i++) {
    for (let j = minY - 1; j <= maxY; j++) {
      const cx = i + 0.5
      const cy = j + 0.5
      // 4 atomic triangles of cell (i,j): corners c0=(i,j) c1=(i+1,j) c2=(i+1,j+1) c3=(i,j+1)
      const tris: [number, number][][] = [
        [
          [i, j],
          [i + 1, j],
          [cx, cy],
        ],
        [
          [i + 1, j],
          [i + 1, j + 1],
          [cx, cy],
        ],
        [
          [i + 1, j + 1],
          [i, j + 1],
          [cx, cy],
        ],
        [
          [i, j + 1],
          [i, j],
          [cx, cy],
        ],
      ]
      for (let k = 0; k < 4; k++) {
        const t = tris[k]
        const gx = (t[0][0] + t[1][0] + t[2][0]) / 3
        const gy = (t[0][1] + t[1][1] + t[2][1]) / 3
        if (insideAny(gx, gy, polysH)) cells.add(key(i, j, k))
      }
    }
  }
  const index = new Map<number, number>()
  let idx = 0
  for (const c of cells) index.set(c, idx++)
  return { key, cells, index, count: cells.size }
}

// ---------------------------------------------------------------------------
// 拼块放置枚举
// ---------------------------------------------------------------------------
interface Placement {
  type: PieceType
  x: number // world
  y: number // world
  rotation: number
  flipped: boolean
  mask: number[] // sorted global cell indices
  maskBits: bigint
}

function orientedVertices(type: PieceType, rotation: number, flipped: boolean): [number, number][] {
  const local = PIECE_DEFS[type].local.map((p) => {
    const lx = (flipped ? -p.x : p.x) * H
    const ly = p.y * H
    const rad = (rotation * Math.PI) / 180
    const c = Math.round(Math.cos(rad))
    const s = Math.round(Math.sin(rad))
    return [Math.round(lx * c - ly * s), Math.round(lx * s + ly * c)] as [number, number]
  })
  return local
}

const PIECE_TYPES: PieceType[] = ['large_triangle', 'medium_triangle', 'small_triangle', 'square', 'parallelogram']

export function enumeratePlacements(grid: AtomicGrid, polysH: [number, number][][], type: PieceType): Placement[] {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const polyH of polysH) {
    for (const [x, y] of polyH) {
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
  }
  const out: Placement[] = []
  const seen = new Set<string>()
  for (const rotation of [0, 90, 180, 270]) {
    for (const flipped of [false, true]) {
      const verts = orientedVertices(type, rotation, flipped)
      let pMinX = Infinity
      let pMinY = Infinity
      let pMaxX = -Infinity
      let pMaxY = -Infinity
      for (const [x, y] of verts) {
        pMinX = Math.min(pMinX, x)
        pMinY = Math.min(pMinY, y)
        pMaxX = Math.max(pMaxX, x)
        pMaxY = Math.max(pMaxY, y)
      }
      // 平移量 tx,ty 为整数（h 单位）
      for (let tx = minX - pMinX; tx <= maxX - pMaxX; tx++) {
        for (let ty = minY - pMinY; ty <= maxY - pMaxY; ty++) {
          const worldVerts: [number, number][] = verts.map(([x, y]) => [x + tx, y + ty])
          // 顶点都必须在剪影包围盒内
          // 计算覆盖的原子三角形
          let gMinX = Infinity
          let gMinY = Infinity
          let gMaxX = -Infinity
          let gMaxY = -Infinity
          for (const [x, y] of worldVerts) {
            gMinX = Math.min(gMinX, x)
            gMinY = Math.min(gMinY, y)
            gMaxX = Math.max(gMaxX, x)
            gMaxY = Math.max(gMaxY, y)
          }
          const mask: number[] = []
          let ok = true
          for (let i = gMinX - 1; i <= gMaxX && ok; i++) {
            for (let j = gMinY - 1; j <= gMaxY && ok; j++) {
              const cx = i + 0.5
              const cy = j + 0.5
              const tris: [number, number][][] = [
                [
                  [i, j],
                  [i + 1, j],
                  [cx, cy],
                ],
                [
                  [i + 1, j],
                  [i + 1, j + 1],
                  [cx, cy],
                ],
                [
                  [i + 1, j + 1],
                  [i, j + 1],
                  [cx, cy],
                ],
                [
                  [i, j + 1],
                  [i, j],
                  [cx, cy],
                ],
              ]
              for (let k = 0; k < 4; k++) {
                const t = tris[k]
                const gx = (t[0][0] + t[1][0] + t[2][0]) / 3
                const gy = (t[0][1] + t[1][1] + t[2][1]) / 3
                if (pointInPolygon(gx, gy, worldVerts)) {
                  const key = grid.key(i, j, k)
                  const gi = grid.index.get(key)
                  if (gi === undefined) {
                    ok = false
                    break
                  }
                  mask.push(gi)
                }
              }
              if (!ok) break
            }
          }
          if (!ok || mask.length === 0) continue
          mask.sort((a, b) => a - b)
          const sig = `${type}:${mask.join(',')}`
          if (seen.has(sig)) continue
          seen.add(sig)
          let bits = 0n
          for (const m of mask) bits |= 1n << BigInt(m)
          out.push({
            type,
            x: tx / H,
            y: ty / H,
            rotation,
            flipped,
            mask,
            maskBits: bits,
          })
        }
      }
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// 精确覆盖求解
// ---------------------------------------------------------------------------
interface PieceCount {
  type: PieceType
  count: number
}

const STANDARD_COUNTS: PieceCount[] = [
  { type: 'large_triangle', count: 2 },
  { type: 'medium_triangle', count: 1 },
  { type: 'square', count: 1 },
  { type: 'parallelogram', count: 1 },
  { type: 'small_triangle', count: 2 },
]

function solveCover(grid: AtomicGrid, polysH: [number, number][][]): Placement[] | null {
  const placementsByType = new Map<PieceType, Placement[]>()
  for (const t of PIECE_TYPES) placementsByType.set(t, enumeratePlacements(grid, polysH, t))

  const full = (1n << BigInt(grid.count)) - 1n
  const cellPlacements: Map<PieceType, Placement[]>[] = []
  for (let c = 0; c < grid.count; c++) {
    const map = new Map<PieceType, Placement[]>()
    for (const t of PIECE_TYPES) {
      const list = placementsByType.get(t)!.filter((p) => p.mask.includes(c))
      if (list.length) map.set(t, list)
    }
    cellPlacements.push(map)
  }

  const remaining: Record<PieceType, number> = {
    large_triangle: 2,
    medium_triangle: 1,
    square: 1,
    parallelogram: 1,
    small_triangle: 2,
  }
  const chosen: Placement[] = []
  let nodes = 0
  const NODE_LIMIT = 2000000

  function search(covered: bigint): Placement[] | null {
    if (covered === full) {
      return remaining.large_triangle === 0 &&
        remaining.medium_triangle === 0 &&
        remaining.square === 0 &&
        remaining.parallelogram === 0 &&
        remaining.small_triangle === 0
        ? [...chosen]
        : null
    }
    if (++nodes > NODE_LIMIT) return null
    // MRV: 选可用放置最少的未覆盖原子格
    let bestCell = -1
    let bestOptions: { type: PieceType; list: Placement[] }[] | null = null
    let bestCount = Infinity
    for (let c = 0; c < grid.count; c++) {
      if ((covered >> BigInt(c)) & 1n) continue
      const options: { type: PieceType; list: Placement[] }[] = []
      let total = 0
      const map = cellPlacements[c]
      for (const t of PIECE_TYPES) {
        if (remaining[t] <= 0) continue
        const list = map.get(t)
        if (!list) continue
        const feasible = list.filter((p) => (p.maskBits & covered) === 0n)
        if (feasible.length) {
          options.push({ type: t, list: feasible })
          total += feasible.length
        }
      }
      if (total === 0) return null
      if (total < bestCount) {
        bestCount = total
        bestCell = c
        bestOptions = options
        if (total === 1) break
      }
    }
    if (!bestOptions) return null
    // 先尝试面积大的拼块（更快收敛）
    const order: PieceType[] = ['large_triangle', 'medium_triangle', 'square', 'parallelogram', 'small_triangle']
    for (const type of order) {
      const opt = bestOptions.find((o) => o.type === type)
      if (!opt) continue
      remaining[type]--
      for (const p of opt.list) {
        chosen.push(p)
        const res = search(covered | p.maskBits)
        if (res) return res
        chosen.pop()
      }
      remaining[type]++
    }
    return null
  }

  return search(0n)
}

// ---------------------------------------------------------------------------
// 对外接口
// ---------------------------------------------------------------------------
export interface SolvedFigure {
  spec: FigureSpec
  pieces: PiecePlacement[]
}

export function outlineArea(outline: LatticePoint[]): number {
  let sum = 0
  for (let i = 0; i < outline.length; i++) {
    const [x1, y1] = outline[i]
    const [x2, y2] = outline[(i + 1) % outline.length]
    sum += x1 * y2 - x2 * y1
  }
  return Math.abs(sum) / 2
}

export function solveFigure(spec: FigureSpec): SolvedFigure {
  const polysH = spec.shapes.map((poly) => poly.map(toH))
  const grid = buildGrid(polysH)
  const area = grid.count / 16
  if (grid.count !== 256) throw new Error(`${spec.title}: 剪影面积 ${area} != 16（原子格 ${grid.count}/256）`)
  const solution = solveCover(grid, polysH)
  if (!solution) throw new Error(`${spec.title}: 无法用七块板拼出该剪影（或搜索超限）`)

  // 分配 PieceId：L1,L2; M1; S1,S2; Q1; P1
  const ids: Record<PieceType, PieceId[]> = {
    large_triangle: ['L1', 'L2'],
    medium_triangle: ['M1'],
    small_triangle: ['S1', 'S2'],
    square: ['Q1'],
    parallelogram: ['P1'],
  }
  const cursor: Record<PieceType, number> = {
    large_triangle: 0,
    medium_triangle: 0,
    small_triangle: 0,
    square: 0,
    parallelogram: 0,
  }
  const pieces: PiecePlacement[] = solution.map((p) => {
    const id = ids[p.type][cursor[p.type]++]
    return {
      id,
      type: p.type,
      x: p.x,
      y: p.y,
      rotation: p.rotation,
      flipped: p.flipped,
      color: PIECE_COLORS[id],
    }
  })
  // 基本校验
  const overlap = getOverlapInfo(pieces)
  if (overlap.total > 1e-6) throw new Error(`${spec.title}: overlap ${overlap.total}`)
  const silArea = multiPolygonArea(getTargetSilhouette(pieces))
  if (Math.abs(silArea - 16) > 1e-4) throw new Error(`${spec.title}: silhouette area ${silArea}`)
  const b = boundsOfPieces(pieces)
  if (b.width > 15.5 || b.height > 10.2) throw new Error(`${spec.title}: too large ${b.width}x${b.height}`)
  return { spec, pieces }
}

export { PIECE_ID_TO_TYPE, STANDARD_PIECES }
export type { PiecePlacement, Point }

// ---------------------------------------------------------------------------
// 顶点式作者接口：直接给出七块板各自的顶点坐标，自动识别拼块类型与朝向
// ---------------------------------------------------------------------------
export interface VertexFigureSpec {
  title: string
  chapter: 'geometry' | 'animals' | 'people' | 'transport' | 'architecture' | 'creative' | 'symbols'
  description?: string
  difficulty?: 1 | 2 | 3 | 4 | 5
  /** 七块板各自的顶点（世界坐标，顶点为 0.5 的倍数），顺序不限。 */
  pieces: LatticePoint[][]
}

function keyOf(x: number, y: number): string {
  return `${Math.round(x * 1000)},${Math.round(y * 1000)}`
}

function orientedLocalWorld(type: PieceType, rotation: number, flipped: boolean): Point[] {
  const rad = (rotation * Math.PI) / 180
  const c = Math.round(Math.cos(rad))
  const s = Math.round(Math.sin(rad))
  return PIECE_DEFS[type].local.map((p) => {
    const lx = flipped ? -p.x : p.x
    const ly = p.y
    return { x: lx * c - ly * s, y: lx * s + ly * c }
  })
}

export function pieceFromVertices(verts: LatticePoint[], hint?: PieceType): PiecePlacement | null {
  const types: PieceType[] = hint ? [hint] : PIECE_TYPES
  const target = new Set(verts.map(([x, y]) => keyOf(x, y)))
  if (target.size !== verts.length) return null
  for (const type of types) {
    if (PIECE_DEFS[type].local.length !== verts.length) continue
    for (const rotation of [0, 90, 180, 270]) {
      for (const flipped of [false, true]) {
        const local = orientedLocalWorld(type, rotation, flipped)
        for (const l0 of local) {
          for (const [vx, vy] of verts) {
            const tx = vx - l0.x
            const ty = vy - l0.y
            const moved = new Set(local.map((p) => keyOf(p.x + tx, p.y + ty)))
            if (moved.size !== target.size) continue
            let ok = true
            for (const k of moved) if (!target.has(k)) { ok = false; break }
            if (ok) {
              return {
                id: 'L1',
                type,
                x: tx,
                y: ty,
                rotation,
                flipped,
                color: '#000',
              }
            }
          }
        }
      }
    }
  }
  return null
}

export function figureFromVertices(spec: VertexFigureSpec): SolvedFigure {
  if (spec.pieces.length !== 7) throw new Error(`${spec.title}: 需要 7 块板，实际 ${spec.pieces.length}`)
  const parsed: PiecePlacement[] = []
  for (const verts of spec.pieces) {
    const p = pieceFromVertices(verts)
    if (!p) throw new Error(`${spec.title}: 有一块不是标准七巧板形状：${JSON.stringify(verts)}`)
    parsed.push(p)
  }
  const counts: Record<string, number> = {}
  for (const p of parsed) counts[p.type] = (counts[p.type] ?? 0) + 1
  const expected: Record<string, number> = {
    large_triangle: 2,
    medium_triangle: 1,
    small_triangle: 2,
    square: 1,
    parallelogram: 1,
  }
  for (const k of Object.keys(expected)) {
    if ((counts[k] ?? 0) !== expected[k]) throw new Error(`${spec.title}: ${k} 数量 ${counts[k] ?? 0}，应为 ${expected[k]}`)
  }
  const ids: Record<PieceType, PieceId[]> = {
    large_triangle: ['L1', 'L2'],
    medium_triangle: ['M1'],
    small_triangle: ['S1', 'S2'],
    square: ['Q1'],
    parallelogram: ['P1'],
  }
  const cursor: Record<PieceType, number> = {
    large_triangle: 0,
    medium_triangle: 0,
    small_triangle: 0,
    square: 0,
    parallelogram: 0,
  }
  const pieces = parsed.map((p) => {
    const id = ids[p.type][cursor[p.type]++]
    return { ...p, id, color: PIECE_COLORS[id] }
  })
  const overlap = getOverlapInfo(pieces)
  if (overlap.total > 1e-6) throw new Error(`${spec.title}: 拼块重叠 ${overlap.total.toFixed(3)}`)
  const silArea = multiPolygonArea(getTargetSilhouette(pieces))
  if (Math.abs(silArea - 16) > 1e-4) throw new Error(`${spec.title}: 剪影面积 ${silArea}`)
  const b = boundsOfPieces(pieces)
  if (b.width > 15.5 || b.height > 10.2) throw new Error(`${spec.title}: 尺寸过大 ${b.width}x${b.height}`)
  return { spec: spec as unknown as FigureSpec, pieces }
}

export function shapesArea(shapes: LatticePoint[][]): number {
  return buildGrid(shapes.map((poly) => poly.map(toH))).count / 16
}
