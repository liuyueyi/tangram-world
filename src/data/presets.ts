import { LEVELS } from './localized'
import { localizeOfficialWork, authorLabel } from '../i18n/content'
import { PIECE_COLORS, PIECE_ID_TO_TYPE, PIECE_ORDER, TRAY_POSITIONS } from '../engine/pieces'
import { centerLayout, cleanFloat, clonePieces } from '../engine/geometry'
import type { PieceId, PiecePlacement, PieceState, TangramLevel, WorkRecord } from '../engine/types'

function withColors(raw: Omit<PiecePlacement, 'color' | 'type'>[]): PiecePlacement[] {
  return raw.map((p) => ({
    ...p,
    type: PIECE_ID_TO_TYPE[p.id as PieceId],
    color: PIECE_COLORS[p.id as PieceId],
  }))
}

/** Classic 4×4 square dissection on the 0.5 lattice. */
export const SQUARE_PLACEMENTS: PiecePlacement[] = withColors([
  { id: 'L1', x: 2, y: 4, rotation: 180, flipped: false },
  { id: 'L2', x: 4, y: 2, rotation: 90, flipped: false },
  { id: 'M1', x: 1, y: 1, rotation: 0, flipped: false },
  { id: 'Q1', x: 1, y: 2, rotation: 0, flipped: false },
  { id: 'P1', x: 2.5, y: 0.5, rotation: 0, flipped: true },
  { id: 'S1', x: 0, y: 3, rotation: 270, flipped: false },
  { id: 'S2', x: 2, y: 1, rotation: 0, flipped: false },
])

export function makeInitialPieces(): PieceState[] {
  return PIECE_ORDER.map((id, index) => {
    const pos = TRAY_POSITIONS[id]
    return {
      id,
      type: PIECE_ID_TO_TYPE[id],
      x: pos.x,
      y: pos.y,
      rotation: pos.rotation,
      flipped: false,
      color: PIECE_COLORS[id],
      z: index,
    }
  })
}

export function makeWorkshopInitialPieces(): PieceState[] {
  const centered = centerLayout(SQUARE_PLACEMENTS, 12, 8, 0.5)
  return centered.map((p, index) => ({
    ...p,
    x: cleanFloat(p.x),
    y: cleanFloat(p.y),
    z: index,
  }))
}

export function makeWorkshopPiecesFromLayout(pieces: PiecePlacement[]): PieceState[] {
  const centered = centerLayout(
    pieces.map((p) => ({ ...p, color: PIECE_COLORS[p.id] })),
    12,
    8,
    0.5,
  )
  return centered.map((p, index) => ({
    ...p,
    x: cleanFloat(p.x),
    y: cleanFloat(p.y),
    z: index,
  }))
}

export const OFFICIAL_WORK_SPECS: {
  levelId: string
  title: string
  category: string
  description: string
  author: string
  likes: number
  plays: number
  featured?: boolean
}[] = [
  {
    levelId: 'geo-01',
    title: '最初的方形',
    category: '创意图形',
    description: '七块板严丝合缝拼回一个正方形——七巧板最初的模样。',
    author: '七巧世界',
    likes: 286,
    plays: 1240,
    featured: true,
  },
  {
    levelId: 'ani-01',
    title: '向左游的小鱼',
    category: '动物王国',
    description: '菱形的身体、尖尖的嘴和分叉的尾巴，一条向左游的小鱼。',
    author: '七巧世界',
    likes: 241,
    plays: 986,
    featured: true,
  },
  {
    levelId: 'ani-02',
    title: '水面上的小鸭',
    category: '动物王国',
    description: '长长的脖子、菱形的头和翘起的尾羽，像一只在水面游动的小鸭。',
    author: '七巧世界',
    likes: 198,
    plays: 872,
    featured: true,
  },
  {
    levelId: 'tra-01',
    title: '一条小船',
    category: '交通世界',
    description: '宽宽的梯形船身，甲板上竖着桅杆，挂着一面小小的三角帆。',
    author: '七巧世界',
    likes: 176,
    plays: 743,
    featured: true,
  },
  {
    levelId: 'arc-01',
    title: '坡顶小屋',
    category: '建筑天地',
    description: '低矮的屋身，右侧立着一个三角形的坡屋顶。',
    author: '七巧世界',
    likes: 164,
    plays: 690,
  },
  {
    levelId: 'peo-01',
    title: '张开手臂的小人',
    category: '人物百态',
    description: '菱形脑袋、向两侧张开的小手臂，下摆像裙子一样张开。',
    author: '七巧世界',
    likes: 152,
    plays: 631,
  },
  {
    levelId: 'arc-02',
    title: '尖塔',
    category: '建筑天地',
    description: '细长的塔身笔直向上，顶端挑出一个尖尖的屋顶。',
    author: '七巧世界',
    likes: 149,
    plays: 602,
  },
  {
    levelId: 'ani-03',
    title: '枝头的小鸟',
    category: '动物王国',
    description: '身体斜斜向上，菱形的头昂在右上方，尖嘴朝右。',
    author: '七巧世界',
    likes: 143,
    plays: 588,
  },
  {
    levelId: 'peo-02',
    title: '起舞的人',
    category: '人物百态',
    description: '双臂高举贴在头的两侧，腰身收紧、下摆张开。',
    author: '七巧世界',
    likes: 138,
    plays: 540,
  },
  {
    levelId: 'geo-02',
    title: '一半的正方形',
    category: '创意图形',
    description: '底边 8、高 4 的等腰直角三角形，正好是正方形的一半。',
    author: '七巧世界',
    likes: 132,
    plays: 512,
  },
  {
    levelId: 'geo-03',
    title: '倾斜的平行四边形',
    category: '创意图形',
    description: '上下两条边水平、左右两条边倾斜 45°。',
    author: '七巧世界',
    likes: 121,
    plays: 486,
  },
  {
    levelId: 'geo-04',
    title: '对称六边形',
    category: '创意图形',
    description: '上下平直、左右各有一个尖角的凸六边形。',
    author: '七巧世界',
    likes: 118,
    plays: 452,
  },
  {
    levelId: 'ani-04',
    title: '游鱼',
    category: '动物王国',
    description: '菱形鱼身、右侧分叉尾鳍，一条向右游的小鱼。',
    author: '七巧世界',
    likes: 115,
    plays: 441,
  },
  {
    levelId: 'arc-03',
    title: '左坡小屋',
    category: '建筑天地',
    description: '三角屋顶偏在左边的小屋，和坡顶小屋正好相反。',
    author: '七巧世界',
    likes: 104,
    plays: 397,
  },
  {
    levelId: 'geo-05',
    title: '经典几何',
    category: '创意图形',
    description: '只在水平、垂直与 45° 斜线上展开的七巧板经典几何剪影。',
    author: '七巧世界',
    likes: 94,
    plays: 361,
  },
  {
    levelId: 'arc-10',
    title: '右斜顶长屋',
    category: '建筑天地',
    description: '屋顶向右上方倾斜的长屋，与斜顶长屋互为镜像。',
    author: '七巧世界',
    likes: 87,
    plays: 334,
  },
  {
    levelId: 'ani-48',
    title: '经典猫形',
    category: '动物王国',
    description: '参考经典七巧板猫形剪影匹配出的猫咪姿态，尖耳朵与尾巴清楚可辨。',
    author: '七巧世界',
    likes: 96,
    plays: 388,
  },
  {
    levelId: 'ani-73',
    title: '经典狗形',
    category: '动物王国',
    description: '参考经典七巧板狗形剪影匹配出的狗狗姿态，头、身体、腿与尾巴都能找到。',
    author: '七巧世界',
    likes: 92,
    plays: 366,
  },
  {
    levelId: 'ani-102',
    title: '经典鱼形',
    category: '动物王国',
    description: '参考经典七巧板鱼形剪影匹配出的游鱼，鱼身、鱼鳍与尾鳍都由七块板拼出。',
    author: '七巧世界',
    likes: 90,
    plays: 352,
  },
  {
    levelId: 'peo-05',
    title: '经典人形',
    category: '人物百态',
    description: '参考经典七巧板人形剪影匹配出的姿态，头、躯干与四肢都由七块板拼出。',
    author: '七巧世界',
    likes: 88,
    plays: 341,
  },
  {
    levelId: 'tra-04',
    title: '经典小船',
    category: '交通世界',
    description: '参考经典七巧板小船剪影匹配出的船影，船身、船帆与船舱都由七块板拼出。',
    author: '七巧世界',
    likes: 86,
    plays: 329,
  },
  {
    levelId: 'arc-14',
    title: '经典建筑',
    category: '建筑天地',
    description: '参考经典七巧板建筑剪影匹配出的建筑，屋顶、塔尖与屋身都由七块板拼出。',
    author: '七巧世界',
    likes: 84,
    plays: 318,
  },
  {
    levelId: 'cre-01',
    title: '抽象构成 01',
    category: '创意图形',
    description: '七块板自由拼合出的抽象轮廓，没有具体所指——像什么，由你说了算。',
    author: '七巧世界',
    likes: 112,
    plays: 431,
  },
  {
    levelId: 'cre-02',
    title: '抽象构成 02',
    category: '创意图形',
    description: '没有标准答案的形状，只有七块板与一个轮廓。',
    author: '七巧世界',
    likes: 108,
    plays: 410,
  },
  {
    levelId: 'cre-03',
    title: '抽象构成 03',
    category: '创意图形',
    description: '七块板随机拼接、经过校验的抽象图形，考验耐心与整体观察。',
    author: '七巧世界',
    likes: 97,
    plays: 372,
  },
  {
    levelId: 'cre-04',
    title: '抽象构成 04',
    category: '创意图形',
    description: '先找最长的直边，再决定第一块板落在哪里。',
    author: '七巧世界',
    likes: 92,
    plays: 348,
  },
]

export const OFFICIAL_WORKS: WorkRecord[] = OFFICIAL_WORK_SPECS.map((spec, i) => {
  const level = LEVELS.find((l) => l.id === spec.levelId)
  if (!level) throw new Error(`Missing level for official work: ${spec.levelId}`)
  const id = `official-${spec.levelId}`
  return {
    id,
    get title() {
      return localizeOfficialWork(id, 'title', spec.title)
    },
    get description() {
      return localizeOfficialWork(id, 'description', spec.description)
    },
    pieces: clonePieces(level.solution),
    category: spec.category,
    get author() {
      return authorLabel(spec.author)
    },
    createdAt: 1764547200000 + i * 86400000,
    source: 'official' as const,
    likes: spec.likes,
    plays: spec.plays,
    difficulty: level.difficulty,
    featured: spec.featured,
  }
})

export const WORK_CATEGORIES = ['动物王国', '人物百态', '交通世界', '建筑天地', '自然万象', '创意图形'] as const

export const DAILY_POOL_IDS = [
  'geo-01',
  'geo-02',
  'geo-03',
  'geo-04',
  'ani-01',
  'ani-02',
  'ani-03',
  'ani-04',
  'ani-05',
  'ani-21',
  'peo-01',
  'peo-02',
  'tra-01',
  'arc-01',
  'arc-02',
  'arc-03',
  'arc-10',
  'ani-48',
  'ani-73',
  'ani-102',
  'peo-05',
  'tra-04',
  'arc-14',
  'cre-01',
  'cre-02',
]

export function hashString(value: string): number {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function getDailyLevel(dateKey: string): TangramLevel {
  const idx = hashString(`tangram-daily-${dateKey}`) % DAILY_POOL_IDS.length
  const level = LEVELS.find((l) => l.id === DAILY_POOL_IDS[idx]) ?? LEVELS[0]
  return level
}
