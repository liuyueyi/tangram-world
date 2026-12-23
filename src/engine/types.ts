export type PieceType =
  | 'large_triangle'
  | 'medium_triangle'
  | 'small_triangle'
  | 'square'
  | 'parallelogram'

export type PieceId = 'L1' | 'L2' | 'M1' | 'S1' | 'S2' | 'Q1' | 'P1'

export interface Point {
  x: number
  y: number
}

export interface PiecePlacement {
  id: PieceId
  type: PieceType
  x: number
  y: number
  rotation: number
  flipped: boolean
  color: string
  /** Optional uniform scale, used for thumbnails and exports. Defaults to 1. */
  scale?: number
}

export interface PieceState extends PiecePlacement {
  z: number
}

export type Ring = [number, number][]
export type Polygon = Ring[]
export type MultiPolygon = Polygon[]

export interface CanvasConfig {
  width: number
  height: number
  targetCenterX: number
  targetCenterY: number
  trayTop: number
}

export const CANVAS: CanvasConfig = {
  width: 24,
  height: 16,
  targetCenterX: 12,
  targetCenterY: 5.75,
  trayTop: 11.5,
}

export const TARGET_MAX_SIZE = { width: 15.5, height: 10.2 }

export interface Chapter {
  id: string
  index: number
  title: string
  subtitle: string
  theme: string
  color: string
  tint: string
  difficulty: 1 | 2 | 3 | 4 | 5
  description: string
}

export interface TangramLevel {
  id: string
  index: number
  title: string
  chapterId: string
  category: string
  difficulty: 1 | 2 | 3 | 4 | 5
  description: string
  /** Hint level 1: a sentence pointing at a key region of the silhouette. */
  regionHint: string
  solution: PiecePlacement[]
  rules: {
    useAllPieces: boolean
    allowFlip: boolean
    allowHints: boolean
  }
  source?: 'classic' | 'studio' | 'community'
  author?: string
}

export interface WorkRecord {
  id: string
  title: string
  description?: string
  pieces: PiecePlacement[]
  category: string
  author: string
  createdAt: number
  updatedAt?: number
  source: 'user' | 'official' | 'shared'
  likes: number
  plays: number
  difficulty?: 1 | 2 | 3 | 4 | 5
  colors?: string[]
  featured?: boolean
}

export interface LevelProgress {
  completed: boolean
  stars: 0 | 1 | 2 | 3
  bestTime: number
  bestMoves: number
  hintsUsed: number
  completedAt: number
}

export interface DailyRecord {
  date: string
  levelId: string
  completed: boolean
  time: number
  stars: 0 | 1 | 2 | 3
  completedAt: number
}
