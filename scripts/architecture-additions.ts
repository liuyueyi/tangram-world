/**
 * architecture-additions.ts — 按用户提供的建筑剪影截图重新设计的七巧板建筑。
 *
 * 截图里的图形是风格化图标，面积并不恒定，无法用标准七巧板逐像素复刻；
 * 这里保留它们的建筑语义（尖顶塔、坡顶小屋、带翼屋、斜顶长屋等），
 * 用 figure-kit 的精确覆盖求解器重新拼成标准七块板，并逐张目检。
 */
import type { GenuineFigure } from './genuine-figures'
import type { LatticePoint } from './figure-kit'

const rect = (x: number, y: number, w: number, h: number): LatticePoint[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
const tri = (a: LatticePoint, b: LatticePoint, c: LatticePoint): LatticePoint[] => [a, b, c]

export const ARCHITECTURE_ADDITIONS: GenuineFigure[] = [
  {
    title: '反向斜塔',
    chapter: 'architecture',
    description: '细长塔身的顶端向左侧折出，与「斜塔」的方向相反。',
    difficulty: 4,
    shapes: [rect(0, 0, 2, 6), [[0, 0], [-2, -2], [0, -2], [2, 0]]],
  },
  {
    title: '折坡长廊',
    chapter: 'architecture',
    description: '低矮的长廊左端微微抬起，一段短坡从廊檐上探出来。',
    difficulty: 3,
    shapes: [rect(0, 0, 6, 2), [[0, 0], [-2, -2], [0, -2], [2, 0]]],
  },
  {
    title: '右坡小屋',
    chapter: 'architecture',
    description: '三角形屋顶偏在屋身右侧，和「左坡小屋」正好相反。',
    difficulty: 2,
    shapes: [rect(0, 0, 6, 2), tri([4, 0], [8, 0], [6, -2])],
  },
  {
    title: '丁字塔楼',
    chapter: 'architecture',
    description: '高高的塔身上挑出一片横向的顶檐，远远看去像一个大大的「丁」字。',
    difficulty: 3,
    shapes: [rect(0, 0, 2, 4), [[0, 0], [-2, -2], [2, -2], [4, 0]]],
  },
  {
    title: '折角塔',
    chapter: 'architecture',
    description: '塔身向上延伸后折向右边，斜斜的顶檐让整座塔像拐了一个弯。',
    difficulty: 3,
    shapes: [rect(0, 0, 2, 4), [[0, 0], [2, -2], [6, -2], [4, 0]]],
  },
  {
    title: '斜顶长屋',
    chapter: 'architecture',
    description: '宽阔的屋身上盖着一片向左倾斜的屋顶，坡面顺势滑下来。',
    difficulty: 3,
    shapes: [rect(0, 0, 4, 2), [[0, 0], [-2, -2], [2, -2], [4, 0]]],
  },
  {
    title: '右斜顶长屋',
    chapter: 'architecture',
    description: '屋顶向右上方倾斜，与「斜顶长屋」互为镜像。',
    difficulty: 3,
    shapes: [rect(0, 0, 4, 2), [[0, 0], [2, -2], [6, -2], [4, 0]]],
  },
  {
    title: '斜坡长廊',
    chapter: 'architecture',
    description: '低矮的长廊身上，一段短坡从左侧升起，像一条展开的廊檐。',
    difficulty: 3,
    shapes: [rect(0, 0, 6, 2), [[0, 0], [2, -2], [4, -2], [2, 0]]],
  },
  {
    title: '宽檐塔楼',
    chapter: 'architecture',
    description: '短塔顶上挑出一片很宽的斜屋檐，左右两端都伸出塔身之外。',
    difficulty: 3,
    shapes: [rect(0, 0, 2, 2), [[0, 0], [-2, -2], [4, -2], [6, 0]]],
  },
  {
    title: '斜塔',
    chapter: 'architecture',
    description: '细长的塔身顶端斜斜折出，像一座受风倾斜的塔。',
    difficulty: 4,
    shapes: [rect(0, 0, 2, 6), [[0, 0], [2, -2], [4, -2], [2, 0]]],
  },
]
