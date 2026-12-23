/**
 * screenshot-redesign.ts — 以用户提供的经典七巧板剪影截图为参照，重新设计的名实相符图形。
 *
 * 说明：截图里的剪影是风格化图标（各格缩放不同、带抗锯齿），无法逐像素精确复刻为
 * 标准七块板；因此这里保留截图的主题（鱼、猫、人、舞者、帆船、小船等），
 * 用「已目检原型的精确刚性变换」+「手工设计的 45° 轮廓精确求解」两种方式产出，
 * 保证每一关都是标准七块板、面积 16、无重叠、可解，且经逐张目检名实相符。
 */
import type { GenuineFigure } from './genuine-figures'
import type { LatticePoint } from './figure-kit'
import { GENUINE_FIGURES } from './genuine-figures'

type Transform = 'flipX' | 'flipY' | 'rot180'
const rect = (x: number, y: number, w: number, h: number): LatticePoint[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
const tri = (a: LatticePoint, b: LatticePoint, c: LatticePoint): LatticePoint[] => [a, b, c]

function transformPieces(pieces: LatticePoint[][], t: Transform): LatticePoint[][] {
  return pieces.map((poly) =>
    poly.map(([x, y]): LatticePoint =>
      t === 'flipX' ? [-x, y] : t === 'flipY' ? [x, -y] : [-x, -y],
    ),
  )
}

function mirrorFrom(protoTitle: string, title: string, description: string, difficulty: 1 | 2 | 3 | 4 | 5, t: Transform): GenuineFigure {
  const proto = GENUINE_FIGURES.find((f) => f.title === protoTitle)
  if (!proto?.pieces) throw new Error(`screenshot-redesign: 找不到原型 ${protoTitle}`)
  return { title, chapter: proto.chapter, description, difficulty, pieces: transformPieces(proto.pieces, t) }
}

export const SCREENSHOT_REDESIGN_FIGURES: GenuineFigure[] = [
  // ---------------- 鱼（参照经典鱼剪影截图） ----------------
  mirrorFrom('小鱼', '向右游的鱼', '菱形的身体、尖尖的嘴朝右，尾鳍在左，背鳍与腹鳍上下分明——一条向右游的小鱼。', 2, 'flipX'),
  mirrorFrom('小鱼', '回游的鱼', '调转方向的经典鱼：尖嘴朝右、尾鳍收在左侧，换了个姿势重新游动。', 2, 'rot180'),

  // ---------------- 鸟（参照经典动物剪影截图） ----------------
  mirrorFrom('小鸟', '向左的小鸟', '身体斜斜向上，菱形的头昂在左上方，尖嘴朝左，尾羽在右侧。', 2, 'flipX'),
  mirrorFrom('小鸟', '翻飞的小鸟', '俯冲而来的一只小鸟，头与尖嘴朝下，尾羽高高翘起。', 3, 'flipY'),
  mirrorFrom('小鸟', '回望的小鸟', '回过头来张望的小鸟，与「向左的小鸟」姿态相反。', 3, 'rot180'),

  // ---------------- 人（参照经典人形剪影截图） ----------------
  mirrorFrom('人', '面向左的人', '菱形脑袋、向两侧张开的小手臂、张开的三角形下摆——面向左侧站立的人。', 2, 'flipX'),

  // ---------------- 舞者（参照经典人形剪影截图） ----------------
  mirrorFrom('舞者', '向左的舞者', '双臂高举、腰身收紧、下摆张开，正在向左起舞的舞者。', 3, 'flipX'),

  // ---------------- 猫（参照经典猫剪影截图：两只尖耳 + 坐姿） ----------------
  {
    title: '坐猫',
    chapter: 'animals',
    description: '头顶竖着两只尖尖的耳朵，端端正正坐着的猫，尾巴斜斜收在身侧。',
    difficulty: 3,
    shapes: [rect(0, 1, 4, 2), tri([0, 1], [1, 0], [2, 1]), tri([2, 1], [3, 0], [4, 1]), rect(0, 3, 2, 2), tri([2, 3], [4, 3], [2, 5])],
  },

  // ---------------- 帆船（参照经典帆船剪影截图） ----------------
  {
    title: '双帆船',
    chapter: 'transport',
    description: '梯形船身上竖着两面小三角帆，一左一右，像迎着风张开双臂。',
    difficulty: 3,
    shapes: [[[0, 6], [8, 6], [6, 8], [2, 8]], tri([4, 6], [4, 4], [2, 6]), tri([4, 6], [6, 4], [6, 6])],
  },
  {
    title: '单帆船',
    chapter: 'transport',
    description: '宽阔的梯形船身上支起一面大大的三角帆，稳稳地浮在水面。',
    difficulty: 2,
    shapes: [[[0, 6], [8, 6], [6, 8], [2, 8]], tri([2, 6], [6, 6], [4, 4])],
  },
]
