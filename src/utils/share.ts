import type { PieceId, PiecePlacement, WorkRecord } from '../engine/types'
import { PIECE_COLORS, PIECE_ORDER } from '../engine/pieces'
import { centerPieces, cleanFloat } from '../engine/geometry'
import { CANVAS } from '../engine/types'

/** 把分享出去的七块板居中到画布目标区中心，避免作者创作时把剪影贴边导致挑战体验不便 */
export function centerSharedPieces(pieces: PiecePlacement[]): PiecePlacement[] {
  if (!pieces.length) return pieces
  return centerPieces(pieces, CANVAS.targetCenterX, CANVAS.targetCenterY).map((p) => ({
    ...p,
    x: cleanFloat(p.x),
    y: cleanFloat(p.y),
  }))
}

export interface SharedWorkPayload {
  v: 1
  title: string
  author: string
  category: string
  description?: string
  difficulty?: number
  pieces: {
    id: PieceId
    x: number
    y: number
    rotation: number
    flipped: boolean
    color: string
  }[]
}

/** 紧凑编码用到的颜色表：与创作工坊的调色板一致，常用颜色只占 1 字节 */
const SHARED_COLORS = ['#5B8DEF', '#5DBB80', '#EF8A4E', '#F4CF4B', '#B18CE8', '#EF8FB4', '#7EA9F6', '#20242E']
/** 紧凑编码用到的分类表（与 WORK_CATEGORIES 一致） */
const SHARED_CATEGORIES = ['动物王国', '人物百态', '交通世界', '建筑天地', '自然万象', '创意图形']
const SHARED_PIECE_IDS: PieceId[] = ['L1', 'L2', 'M1', 'S1', 'S2', 'Q1', 'P1']
const TEXT_ENCODER = new TextEncoder()
const TEXT_DECODER = new TextDecoder()

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function parseHexColor(hex: string): [number, number, number] {
  const raw = String(hex || '')
    .trim()
    .replace('#', '')
  if (raw.length === 3 && /^[0-9a-f]{3}$/i.test(raw)) {
    return [parseInt(raw[0] + raw[0], 16), parseInt(raw[1] + raw[1], 16), parseInt(raw[2] + raw[2], 16)]
  }
  if (raw.length === 6 && /^[0-9a-f]{6}$/i.test(raw)) {
    return [parseInt(raw.slice(0, 2), 16), parseInt(raw.slice(2, 4), 16), parseInt(raw.slice(4, 6), 16)]
  }
  return [32, 36, 46]
}

function toHexColor(r: number, g: number, b: number): string {
  const to = (v: number) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`.toUpperCase()
}

/**
 * 紧凑二进制编码（v3）：把作品压成约 130~260 字节再 base64url。
 * 旧版 JSON 链接（v1）体积约 900+ 字符，二维码会密到难以识别；v2 让链接缩短到约 1/4，
 * 扫码直达更稳，复制出来的链接也更清爽。v1 / v2 链接仍然可以正常解码。
 *
 * v3 把坐标精度从 0.5 格提升到 1/256 格：像经典「数字 2」这类需要把拼块旋转 45° 的混排图形，
 * 拼块中心不在 0.5 格点上，v2 的 0.5 格量化会把图形拆散。
 */
const COMPACT_VERSION = 3
/** v3 坐标定点精度：1/256 世界单位 */
const POS_SCALE = 256
/** 坐标偏移：可表示 [-128, 127.99) 世界单位，覆盖整块画布 */
const POS_OFFSET = 32768

function encodeCompactWork(work: Pick<WorkRecord, 'title' | 'author' | 'category' | 'description' | 'difficulty' | 'pieces'>): string {
  const out: number[] = []
  const push = (value: number) => out.push(value & 0xff)
  const pushStr = (value: string, maxChars: number) => {
    let bytes = TEXT_ENCODER.encode(value.slice(0, maxChars))
    if (bytes.length > 255) bytes = bytes.slice(0, 255)
    push(bytes.length)
    for (const b of bytes) push(b)
  }

  const title = work.title || '未命名作品'
  const author = work.author || '一位七巧玩家'
  const description = (work.description ?? '').trim()
  const category = work.category || '创意图形'
  const categoryIndex = SHARED_CATEGORIES.indexOf(category)

  push(COMPACT_VERSION) // 版本号
  push(description ? 1 : 0) // flags：bit0 表示带描述
  push(categoryIndex >= 0 ? categoryIndex : 255)
  push(Math.max(0, Math.min(5, work.difficulty ?? 3)))
  pushStr(title, 28)
  pushStr(author, 16)
  if (description) pushStr(description, 48)
  if (categoryIndex < 0) pushStr(category, 24)

  // 编码前先把作品居中，保证挑战页 / 海报 / 二维码指向的题目都位于画布中央
  const byId = new Map(centerSharedPieces(work.pieces).map((p) => [p.id, p]))
  for (const id of SHARED_PIECE_IDS) {
    const piece = byId.get(id)
    if (!piece) throw new Error(`missing piece ${id}`)
    const rotationIndex = ((Math.round(piece.rotation / 45) % 8) + 8) % 8
    push(SHARED_PIECE_IDS.indexOf(id) | (rotationIndex << 3) | (piece.flipped ? 0x40 : 0))
    const colorIndex = SHARED_COLORS.findIndex((c) => c.toLowerCase() === String(piece.color).toLowerCase())
    if (colorIndex >= 0) {
      push(colorIndex)
    } else {
      push(255)
      const [r, g, b] = parseHexColor(piece.color)
      push(r)
      push(g)
      push(b)
    }
    const xEnc = Math.round(piece.x * POS_SCALE) + POS_OFFSET
    const yEnc = Math.round(piece.y * POS_SCALE) + POS_OFFSET
    push(xEnc & 0xff)
    push((xEnc >> 8) & 0xff)
    push(yEnc & 0xff)
    push((yEnc >> 8) & 0xff)
  }

  return bytesToBase64Url(Uint8Array.from(out))
}

function decodeCompactWork(bytes: Uint8Array): Omit<WorkRecord, 'id' | 'createdAt' | 'source' | 'likes' | 'plays'> | null {
  let pos = 0
  const u8 = () => {
    if (pos >= bytes.length) throw new Error('unexpected end of data')
    return bytes[pos++]
  }
  const u16 = () => {
    const lo = u8()
    const hi = u8()
    return lo | (hi << 8)
  }
  const readStr = () => {
    const len = u8()
    if (pos + len > bytes.length) throw new Error('unexpected end of data')
    const slice = bytes.slice(pos, pos + len)
    pos += len
    return TEXT_DECODER.decode(slice)
  }

  const version = u8()
  if (version !== 2 && version !== 3) return null
  const positionScale = version >= 3 ? POS_SCALE : 2
  const positionOffset = version >= 3 ? POS_OFFSET : 2048
  const flags = u8()
  const categoryIndex = u8()
  const difficulty = u8()
  const title = readStr()
  const author = readStr()
  const description = flags & 1 ? readStr() : ''
  const category = categoryIndex < SHARED_CATEGORIES.length ? SHARED_CATEGORIES[categoryIndex] : readStr()

  const pieces: PiecePlacement[] = []
  const seen = new Set<string>()
  for (let i = 0; i < 7; i++) {
    const meta = u8()
    const id = SHARED_PIECE_IDS[meta & 0x07]
    if (!id || seen.has(id)) return null
    seen.add(id)
    const rotation = ((meta >> 3) & 0x07) * 45
    const flipped = !!(meta & 0x40)
    const colorIndex = u8()
    let color: string
    if (colorIndex === 255) {
      const r = u8()
      const g = u8()
      const b = u8()
      color = toHexColor(r, g, b)
    } else {
      color = SHARED_COLORS[colorIndex] ?? PIECE_COLORS[id]
    }
    const x = (u16() - positionOffset) / positionScale
    const y = (u16() - positionOffset) / positionScale
    pieces.push({ id, type: pieceType(id), x, y, rotation, flipped, color })
  }

  return {
    title: String(title || '未命名作品').slice(0, 28),
    author: String(author || '一位七巧玩家').slice(0, 16),
    category,
    description: description ? String(description).slice(0, 48) : undefined,
    difficulty: (difficulty as 1 | 2 | 3 | 4 | 5) || 3,
    pieces: centerSharedPieces(pieces),
  }
}

export function encodeWork(work: Pick<WorkRecord, 'title' | 'author' | 'category' | 'description' | 'difficulty' | 'pieces'>): string {
  return encodeCompactWork(work)
}

export function decodeWork(encoded: string): WorkRecord | null {
  try {
    const bytes = base64UrlToBytes(encoded)
    if (bytes[0] === 2 || bytes[0] === 3) {
      const compact = decodeCompactWork(bytes)
      if (!compact) return null
      return {
        ...compact,
        id: `shared-${encoded.slice(0, 12)}`,
        createdAt: Date.now(),
        source: 'shared',
        likes: 0,
        plays: 0,
      }
    }
    // 兼容旧版 v1（JSON）分享链接
    const raw = JSON.parse(TEXT_DECODER.decode(bytes)) as SharedWorkPayload
    if (!raw || raw.v !== 1 || !Array.isArray(raw.pieces) || raw.pieces.length !== 7) return null
    const validIds = new Set(PIECE_ORDER)
    const seen = new Set<string>()
    const pieces: PiecePlacement[] = []
    for (const p of raw.pieces) {
      if (!p || !validIds.has(p.id) || seen.has(p.id)) return null
      seen.add(p.id)
      if (![p.x, p.y, p.rotation].every((n) => typeof n === 'number' && Number.isFinite(n))) return null
      pieces.push({
        id: p.id,
        type: PIECE_ORDER.includes(p.id) ? pieceType(p.id) : 'square',
        x: p.x,
        y: p.y,
        rotation: ((p.rotation % 360) + 360) % 360,
        flipped: !!p.flipped,
        color: typeof p.color === 'string' ? p.color : PIECE_COLORS[p.id],
      })
    }
    return {
      id: `shared-${encoded.slice(0, 12)}`,
      title: String(raw.title || '未命名作品').slice(0, 40),
      author: String(raw.author || '一位七巧玩家').slice(0, 24),
      category: String(raw.category || '创意图形'),
      description: raw.description ? String(raw.description).slice(0, 120) : undefined,
      difficulty: (raw.difficulty as 1 | 2 | 3 | 4 | 5) || 3,
      pieces: centerSharedPieces(pieces),
      createdAt: Date.now(),
      source: 'shared',
      likes: 0,
      plays: 0,
    }
  } catch {
    return null
  }
}

function pieceType(id: PieceId) {
  switch (id) {
    case 'L1':
    case 'L2':
      return 'large_triangle' as const
    case 'M1':
      return 'medium_triangle' as const
    case 'S1':
    case 'S2':
      return 'small_triangle' as const
    case 'Q1':
      return 'square' as const
    case 'P1':
      return 'parallelogram' as const
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through to legacy path
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    textarea.style.pointerEvents = 'none'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

export function buildChallengeUrl(work: Pick<WorkRecord, 'title' | 'author' | 'category' | 'description' | 'difficulty' | 'pieces'>): string {
  const encoded = encodeWork(work)
  const base = `${window.location.origin}${import.meta.env.BASE_URL || '/'}`.replace(/\/+$/, '')
  return `${base}/challenge?work=${encoded}`
}

const SHARED_CACHE_PREFIX = 'tangram-shared-work-'

export function cacheSharedWork(work: WorkRecord): void {
  try {
    sessionStorage.setItem(SHARED_CACHE_PREFIX + work.id, JSON.stringify(work))
  } catch {
    // sessionStorage may be unavailable; the gallery can still show the banner
  }
}

export function getCachedSharedWork(id: string): WorkRecord | null {
  try {
    const raw = sessionStorage.getItem(SHARED_CACHE_PREFIX + id)
    return raw ? (JSON.parse(raw) as WorkRecord) : null
  } catch {
    return null
  }
}
