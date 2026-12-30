/**
 * genuine-figures.ts — 人工设计并经逐关目检的「名实相符」关卡图形。
 *
 * 规则：
 *   1. 每个图形必须由标准七块板精确拼成（无重叠、面积 16），且剪影与标题所指一致。
 *   2. 图形来源只有两种：
 *      - pieces: 直接给出七块板各自顶点（人工摆放，适合动物/人物/器物）；
 *      - shapes: 给出剪影多边形，由 figure-kit 的精确覆盖求解器反解出七块板拼法（适合几何图形/建筑）。
 *   3. 新增图形必须先用 scripts/render-figures.ts 渲染并目检通过后再加入本文件。
 */
import type { LatticePoint } from './figure-kit'

// ---- 拼块顶点速记（世界坐标，y 向下） ----
export const LUp = (x: number, y: number): LatticePoint[] => [[x, y], [x + 4, y], [x + 2, y - 2]]
export const LDown = (x: number, y: number): LatticePoint[] => [[x, y], [x + 4, y], [x + 2, y + 2]]
export const LRight = (x: number, y: number): LatticePoint[] => [[x, y], [x, y + 4], [x + 2, y + 2]]
export const LLeft = (x: number, y: number): LatticePoint[] => [[x, y], [x, y + 4], [x - 2, y + 2]]
export const M = (x: number, y: number, sx: 1 | -1, sy: 1 | -1): LatticePoint[] => [[x, y], [x + 2 * sx, y], [x, y + 2 * sy]]
export const SUp = (x: number, y: number): LatticePoint[] => [[x, y], [x + 2, y], [x + 1, y - 1]]
export const SDown = (x: number, y: number): LatticePoint[] => [[x, y], [x + 2, y], [x + 1, y + 1]]
export const SRight = (x: number, y: number): LatticePoint[] => [[x, y], [x, y + 2], [x + 1, y + 1]]
export const SLeft = (x: number, y: number): LatticePoint[] => [[x, y], [x, y + 2], [x - 1, y + 1]]
export const Q = (cx: number, cy: number): LatticePoint[] => [[cx, cy - 1], [cx + 1, cy], [cx, cy + 1], [cx - 1, cy]]
export const PH = (x: number, y: number): LatticePoint[] => [[x, y], [x + 2, y], [x + 3, y + 1], [x + 1, y + 1]]
export const PHL = (x: number, y: number): LatticePoint[] => [[x, y], [x + 2, y], [x + 1, y + 1], [x - 1, y + 1]]
export const PV = (x: number, y: number): LatticePoint[] => [[x, y], [x + 1, y + 1], [x + 1, y + 3], [x, y + 2]]
export const PVR = (x: number, y: number): LatticePoint[] => [[x, y], [x + 1, y - 1], [x + 1, y + 1], [x, y + 2]]

const rect = (x: number, y: number, w: number, h: number): LatticePoint[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
const tri = (a: LatticePoint, b: LatticePoint, c: LatticePoint): LatticePoint[] => [a, b, c]

export interface GenuineFigure {
  title: string
  chapter: 'geometry' | 'animals' | 'people' | 'transport' | 'architecture' | 'creative' | 'symbols'
  description: string
  difficulty: 1 | 2 | 3 | 4 | 5
  /** 直接给出七块板的顶点（与 shapes 二选一） */
  pieces?: LatticePoint[][]
  /** 给出剪影（若干多边形并集），由求解器反解七块板（与 pieces 二选一） */
  shapes?: LatticePoint[][]
}

export const GENUINE_FIGURES: GenuineFigure[] = [
  // ---------------- 几何启蒙 ----------------
  {
    title: '正方形',
    chapter: 'geometry',
    description: '七巧板最经典的原形：七块板严丝合缝，拼回一个 4×4 的正方形。',
    difficulty: 1,
    shapes: [rect(0, 0, 4, 4)],
  },
  {
    title: '大三角',
    chapter: 'geometry',
    description: '底边 8、高 4 的等腰直角三角形——沿底边中点到顶点切一刀，正好把它分成两半。',
    difficulty: 2,
    shapes: [tri([0, 0], [8, 0], [4, 4])],
  },
  {
    title: '平行四边形',
    chapter: 'geometry',
    description: '上下两条边水平、左右两条边倾斜 45°，一个标准的平行四边形。',
    difficulty: 2,
    shapes: [[[0, 4], [4, 0], [8, 0], [4, 4]]],
  },
  {
    title: '六边形',
    chapter: 'geometry',
    description: '六条边两两对称的凸六边形：上下平直，左右各有一个尖角。',
    difficulty: 3,
    shapes: [[[2, 0], [4, 0], [6, 2], [4, 4], [2, 4], [0, 2]]],
  },

  // ---------------- 动物世界 ----------------
  {
    title: '小鱼',
    chapter: 'animals',
    description: '菱形的身体、尖尖的嘴、右侧分叉的尾鳍，还有上下两片小鳍——一条向左游的小鱼。',
    difficulty: 2,
    pieces: [
      LUp(0, 2),
      LDown(0, 2),
      [[4, 2], [3, 1], [5, 1], [6, 2]],
      M(4, 4, -1, -1),
      [[2, 0], [1, 1], [1, -1]],
      Q(-1, 2),
      SDown(1, 4),
    ],
  },
  {
    title: '小鸭',
    chapter: 'animals',
    description: '长长的脖子从身体右侧竖起，顶端是菱形的头和朝右上方的扁嘴，尾羽在左上方翘起。',
    difficulty: 2,
    pieces: [
      LUp(0, 5),
      LDown(2, 3),
      PV(4, 0),
      Q(5, 0),
      [[6, 0], [5, -1], [7, -1]],
      M(0, 3, 1, 1),
      SDown(1, 5),
    ],
  },
  {
    title: '小鸟',
    chapter: 'animals',
    description: '身体斜斜向上，菱形的头昂在右上方，尖嘴朝右，尾羽在左侧，脚下踩着一小块斜面。',
    difficulty: 2,
    pieces: [
      LUp(0, 4),
      LDown(2, 2),
      Q(5, 1),
      [[6, 1], [5, 2], [7, 2]],
      [[0, 4], [1, 3], [-1, 3]],
      M(2, 4, 1, 1),
      PHL(0, 4),
    ],
  },

  // ---------------- 人物百态 ----------------
  {
    title: '人',
    chapter: 'people',
    description: '菱形脑袋、向两侧张开的小手臂、三角形的上身，下摆像裙子一样张开，底部是分开的两只脚。',
    difficulty: 2,
    pieces: [
      Q(2, 1),
      LDown(0, 2),
      SLeft(0, 2),
      SRight(4, 2),
      LUp(0, 6),
      M(0, 6, 1, 1),
      PH(2, 6),
    ],
  },
  {
    title: '舞者',
    chapter: 'people',
    description: '双臂向上高举贴在头的两侧，腰身收紧、下摆张开——一个正在起舞的人。',
    difficulty: 3,
    pieces: [
      Q(2, 1),
      LDown(0, 2),
      SUp(0, 2),
      SUp(2, 2),
      LUp(0, 6),
      M(0, 6, 1, 1),
      PH(2, 6),
    ],
  },

  // ---------------- 交通世界 ----------------
  {
    title: '小船',
    chapter: 'transport',
    description: '宽宽的梯形船身，船头斜斜收起，甲板上竖着一根桅杆，挂着一面小小的三角帆。',
    difficulty: 2,
    shapes: [[[0, 5], [8, 5], [5, 8], [3, 8]], [[2, 5], [2, 3], [3, 4]]],
  },

  // ---------------- 建筑天地 ----------------
  {
    title: '坡顶小屋',
    chapter: 'architecture',
    description: '低矮的长方形屋身，右侧立着一个三角形的坡屋顶。',
    difficulty: 2,
    shapes: [rect(0, 0, 6, 2), tri([2, 0], [6, 0], [4, -2])],
  },
  {
    title: '尖塔',
    chapter: 'architecture',
    description: '细长的塔身笔直向上，顶端挑出一个尖尖的屋顶。',
    difficulty: 3,
    shapes: [rect(0, 0, 2, 6), tri([0, 0], [4, 0], [2, -2])],
  },
]
