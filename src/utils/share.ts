import type { PieceId, PiecePlacement, WorkRecord } from '../engine/types'
import { PIECE_COLORS, PIECE_ORDER } from '../engine/pieces'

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

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input)
  let binary = ''
  bytes.forEach((b) => {
    binary += String.fromCharCode(b)
  })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4)
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export function encodeWork(work: Pick<WorkRecord, 'title' | 'author' | 'category' | 'description' | 'difficulty' | 'pieces'>): string {
  const payload: SharedWorkPayload = {
    v: 1,
    title: work.title || '未命名作品',
    author: work.author || '一位七巧玩家',
    category: work.category || '创意图形',
    description: work.description,
    difficulty: work.difficulty,
    pieces: work.pieces.map((p) => ({
      id: p.id,
      x: Math.round(p.x * 100) / 100,
      y: Math.round(p.y * 100) / 100,
      rotation: Math.round(p.rotation),
      flipped: !!p.flipped,
      color: p.color,
    })),
  }
  return toBase64Url(JSON.stringify(payload))
}

export function decodeWork(encoded: string): WorkRecord | null {
  try {
    const raw = JSON.parse(fromBase64Url(encoded)) as SharedWorkPayload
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
      pieces,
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
