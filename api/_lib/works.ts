import crypto from 'node:crypto'

/**
 * 剪影广场作品校验：服务端自行解析客户端 share.ts 生成的紧凑二进制编码（v2 / v3），
 * 以 payload 为唯一事实来源（标题、作者、分类、描述、难度都从 payload 中读出），
 * 避免前端伪造展示信息。
 */

export const WORK_CATEGORIES = ['动物王国', '人物百态', '交通世界', '建筑天地', '自然万象', '创意图形'] as const

const PIECE_IDS = ['L1', 'L2', 'M1', 'S1', 'S2', 'Q1', 'P1']
const MAX_PAYLOAD_LENGTH = 1500

export interface DecodedWorkPayload {
  title: string
  author: string
  category: string
  description: string | null
  difficulty: number
}

function cleanText(value: string, maxChars: number): string {
  return Array.from(
    value
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
    .slice(0, maxChars)
    .join('')
}

/** 解析并校验紧凑作品编码；不合法时返回 null */
export function decodeWorkPayload(input: unknown): DecodedWorkPayload | null {
  if (typeof input !== 'string') return null
  const payload = input.trim()
  if (payload.length < 24 || payload.length > MAX_PAYLOAD_LENGTH || !/^[A-Za-z0-9_-]+$/.test(payload)) return null

  let bytes: Buffer
  try {
    bytes = Buffer.from(payload, 'base64url')
  } catch {
    return null
  }
  // 拒绝非规范编码，保证同一作品只有一种 payload 形式（去重哈希可靠）
  if (bytes.length < 16 || bytes.toString('base64url') !== payload) return null

  let pos = 0
  const u8 = () => {
    if (pos >= bytes.length) throw new Error('unexpected end')
    return bytes[pos++]
  }
  const u16 = () => {
    const lo = u8()
    const hi = u8()
    return lo | (hi << 8)
  }
  const readStr = (maxBytes: number) => {
    const len = u8()
    if (len > maxBytes || pos + len > bytes.length) throw new Error('bad string')
    const value = bytes.subarray(pos, pos + len).toString('utf8')
    pos += len
    return value
  }

  try {
    const version = u8()
    if (version !== 2 && version !== 3) return null
    // v2 坐标精度 0.5 格；v3 提升到 1/256 格，支持含 45° 旋转拼块的混排图形
    const positionScale = version >= 3 ? 256 : 2
    const positionOffset = version >= 3 ? 32768 : 2048
    const flags = u8()
    const categoryIndex = u8()
    const difficulty = u8()
    const rawTitle = readStr(200)
    const rawAuthor = readStr(160)
    const rawDescription = flags & 1 ? readStr(400) : ''
    const rawCategory = categoryIndex < WORK_CATEGORIES.length ? WORK_CATEGORIES[categoryIndex] : readStr(120)

    const seen = new Set<number>()
    for (let i = 0; i < 7; i++) {
      const meta = u8()
      const idIndex = meta & 0x07
      if (idIndex >= PIECE_IDS.length || seen.has(idIndex)) return null
      seen.add(idIndex)
      const colorIndex = u8()
      if (colorIndex === 255) {
        u8()
        u8()
        u8()
      }
      const x = (u16() - positionOffset) / positionScale
      const y = (u16() - positionOffset) / positionScale
      if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 512 || Math.abs(y) > 512) return null
    }
    if (pos !== bytes.length) return null

    const title = cleanText(rawTitle, 28) || '未命名作品'
    const author = cleanText(rawAuthor, 16) || '一位七巧玩家'
    const description = cleanText(rawDescription, 48)
    const category = (WORK_CATEGORIES as readonly string[]).includes(rawCategory) ? rawCategory : '创意图形'
    return {
      title,
      author,
      category,
      description: description || null,
      difficulty: difficulty >= 1 && difficulty <= 5 ? difficulty : 3,
    }
  } catch {
    return null
  }
}

export function payloadHash(payload: string): string {
  return crypto.createHash('sha256').update(payload).digest('hex')
}

export function isValidWorkId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}
