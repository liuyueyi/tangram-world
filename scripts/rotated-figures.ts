/**
 * rotated-figures.ts — 含 45° 旋转拼块的「混排」图形（经典七巧板数字造型等）。
 *
 * 这些图形里若干块板旋转了 45°（例如正方形平放、大三角形直角边水平/竖直），拼块中心不再
 * 落在 0.5 格点上，无法用 figure-kit 的 0.5 网格精确覆盖求解器反解，因此直接给出每块板的放置。
 * 画板吸附引擎（src/engine/snapping.ts）通过几何相对吸附与参考解槽位磁吸支持这类图形。
 */
import { PIECE_COLORS, PIECE_ID_TO_TYPE } from '../src/engine/pieces'
import type { PieceId, PiecePlacement } from '../src/engine/types'

export interface RotatedFigure {
  title: string
  chapter: 'geometry' | 'animals' | 'people' | 'transport' | 'architecture' | 'creative' | 'symbols'
  description: string
  difficulty: 1 | 2 | 3 | 4 | 5
  /** 直接给出七块板的放置（世界坐标，允许 45° 旋转与任意实数坐标） */
  placements: PiecePlacement[]
}

const S = Math.SQRT2

function place(id: PieceId, x: number, y: number, rotation: number, flipped = false): PiecePlacement {
  return {
    id,
    type: PIECE_ID_TO_TYPE[id],
    x,
    y,
    rotation,
    flipped,
    color: PIECE_COLORS[id],
  }
}

export const ROTATED_FIGURES: RotatedFigure[] = [
  {
    title: '数字 2',
    chapter: 'geometry',
    description:
      '经典七巧板数字造型：几块板旋转了 45°，斜边与直边交错，拼块中心也不在格点上——把拼块拖到相邻拼块或剪影边缘附近，会自动吸附对齐。',
    difficulty: 3,
    // 以下坐标以「黄色正方形左上角为原点」推导，构建时会整体居中到目标区
    placements: [
      place('L1', 2 * S, 2 - S, 270), // 红色大三角：斜边竖直，尖角朝右
      place('L2', S, 4 - S, 315), // 橙色大三角：两条直角边水平 / 竖直
      place('M1', S, 0, 45), // 绿色中三角：斜边水平
      place('S1', (3 * S) / 2, -S / 2, 225), // 蓝色小三角
      place('S2', (5 * S) / 2, 4 - S / 2, 45), // 米色小三角
      place('Q1', S / 2, S / 2, 45), // 黄色正方形：平放
      place('P1', 3 * S, 4 - S / 2, 45, true), // 青色平行四边形（需要翻转）
    ],
  },
]
