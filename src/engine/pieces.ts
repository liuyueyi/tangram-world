import type { PieceId, PieceType, Point } from './types'
import { pieceText } from '../i18n/content'

export const PALETTE = {
  blue: '#5B8DEF',
  green: '#5DBB80',
  orange: '#EF8A4E',
  yellow: '#F4CF4B',
  purple: '#B18CE8',
  pink: '#EF8FB4',
  sky: '#7EA9F6',
  ink: '#20242E',
  paper: '#FBFAF7',
} as const

export const PIECE_COLORS: Record<PieceId, string> = {
  L1: PALETTE.blue,
  L2: PALETTE.purple,
  M1: PALETTE.green,
  S1: PALETTE.yellow,
  S2: PALETTE.pink,
  Q1: PALETTE.orange,
  P1: PALETTE.sky,
}

export const PIECE_ORDER: PieceId[] = ['L1', 'L2', 'M1', 'S1', 'S2', 'Q1', 'P1']

export interface PieceDef {
  type: PieceType
  name: string
  shortName: string
  area: number
  /** Local vertices, pivot at origin. All coordinates are multiples of 0.5. */
  local: Point[]
  color: string
  formula: string
}

export const PIECE_DEFS: Record<PieceType, PieceDef> = {
  large_triangle: {
    type: 'large_triangle',
    get name() {
      return pieceText('large_triangle', 'name')
    },
    get shortName() {
      return pieceText('large_triangle', 'shortName')
    },
    area: 4,
    local: [
      { x: -2, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 2 },
    ],
    color: PALETTE.blue,
    get formula() {
      return pieceText('large_triangle', 'formula')
    },
  },
  medium_triangle: {
    type: 'medium_triangle',
    get name() {
      return pieceText('medium_triangle', 'name')
    },
    get shortName() {
      return pieceText('medium_triangle', 'shortName')
    },
    area: 2,
    local: [
      { x: -1, y: -1 },
      { x: 1, y: -1 },
      { x: -1, y: 1 },
    ],
    color: PALETTE.green,
    get formula() {
      return pieceText('medium_triangle', 'formula')
    },
  },
  small_triangle: {
    type: 'small_triangle',
    get name() {
      return pieceText('small_triangle', 'name')
    },
    get shortName() {
      return pieceText('small_triangle', 'shortName')
    },
    area: 1,
    local: [
      { x: -1, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ],
    color: PALETTE.yellow,
    get formula() {
      return pieceText('small_triangle', 'formula')
    },
  },
  square: {
    type: 'square',
    get name() {
      return pieceText('square', 'name')
    },
    get shortName() {
      return pieceText('square', 'shortName')
    },
    area: 2,
    local: [
      { x: 0, y: -1 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: -1, y: 0 },
    ],
    color: PALETTE.orange,
    get formula() {
      return pieceText('square', 'formula')
    },
  },
  parallelogram: {
    type: 'parallelogram',
    get name() {
      return pieceText('parallelogram', 'name')
    },
    get shortName() {
      return pieceText('parallelogram', 'shortName')
    },
    area: 2,
    local: [
      { x: -1.5, y: -0.5 },
      { x: 0.5, y: -0.5 },
      { x: 1.5, y: 0.5 },
      { x: -0.5, y: 0.5 },
    ],
    color: PALETTE.sky,
    get formula() {
      return pieceText('parallelogram', 'formula')
    },
  },
}

export const PIECE_TYPES: PieceType[] = ['large_triangle', 'medium_triangle', 'small_triangle', 'square', 'parallelogram']

export const STANDARD_PIECES: { id: PieceId; type: PieceType }[] = [
  { id: 'L1', type: 'large_triangle' },
  { id: 'L2', type: 'large_triangle' },
  { id: 'M1', type: 'medium_triangle' },
  { id: 'S1', type: 'small_triangle' },
  { id: 'S2', type: 'small_triangle' },
  { id: 'Q1', type: 'square' },
  { id: 'P1', type: 'parallelogram' },
]

export const PIECE_ID_TO_TYPE: Record<PieceId, PieceType> = STANDARD_PIECES.reduce(
  (acc, item) => {
    acc[item.id] = item.type
    return acc
  },
  {} as Record<PieceId, PieceType>,
)

/** Tray positions for the puzzle board. Kept on the 0.5 snap lattice. */
export const TRAY_POSITIONS: Record<PieceId, { x: number; y: number; rotation: number }> = {
  L1: { x: 3.5, y: 12.75, rotation: 0 },
  L2: { x: 7.75, y: 12.75, rotation: 0 },
  M1: { x: 10.75, y: 13.6, rotation: 0 },
  S1: { x: 18.25, y: 13.15, rotation: 0 },
  S2: { x: 20.5, y: 13.15, rotation: 0 },
  Q1: { x: 13.25, y: 13.6, rotation: 0 },
  P1: { x: 15.75, y: 13.6, rotation: 0 },
}

export function normalizeAngle(angle: number): number {
  return ((angle % 360) + 360) % 360
}
