import crypto from 'node:crypto'
import { queryRows } from './db.ts'

export const SESSION_COOKIE = 'tw_session'
export const OAUTH_STATE_COOKIE = 'tw_oauth_state'
export const OAUTH_NEXT_COOKIE = 'tw_oauth_next'
export const SESSION_TTL_DAYS = 30

export const AVATAR_COLORS = ['#5B8DEF', '#5DBB80', '#EF8A4E', '#F4CF4B', '#B18CE8', '#EF8FB4'] as const

export interface SessionUser {
  id: string
  email: string | null
  nickname: string
  avatarColor: string
  createdAt: string
}

const PEPPER = process.env.AUTH_SECRET || 'tangram-world-dev-secret-change-in-prod'

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex')
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url')
}

export function hashSessionToken(token: string): string {
  return sha256(`session:${token}:${PEPPER}`)
}

export function hashCode(email: string, code: string): string {
  return sha256(`code:${email}:${code}:${PEPPER}`)
}

export function pickAvatarColor(seed: string): string {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return AVATAR_COLORS[h % AVATAR_COLORS.length]
}

export function sanitizeNickname(input: unknown, fallback = ''): string {
  if (typeof input !== 'string') return fallback
  const cleaned = input
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const chars = Array.from(cleaned)
  if (!chars.length) return fallback
  return chars.slice(0, 14).join('')
}

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!header) return out
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx < 0) continue
    const k = part.slice(0, idx).trim()
    const v = part.slice(idx + 1).trim()
    try {
      out[k] = decodeURIComponent(v)
    } catch {
      out[k] = v
    }
  }
  return out
}

export interface CookieOptions {
  maxAgeSeconds?: number
  path?: string
  httpOnly?: boolean
  secure: boolean
  sameSite?: 'Lax' | 'Strict' | 'None'
}

export function serializeCookie(name: string, value: string, opts: CookieOptions): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${opts.path ?? '/'}`]
  if (opts.maxAgeSeconds !== undefined) parts.push(`Max-Age=${Math.floor(opts.maxAgeSeconds)}`)
  if (opts.httpOnly !== false) parts.push('HttpOnly')
  if (opts.sameSite) parts.push(`SameSite=${opts.sameSite}`)
  else parts.push('SameSite=Lax')
  if (opts.secure) parts.push('Secure')
  return parts.join('; ')
}

interface UserRow {
  id: string
  email: string | null
  nickname: string
  avatar_color: string
  created_at: string | Date
}

function rowToUser(row: UserRow): SessionUser {
  return {
    id: String(row.id),
    email: row.email ?? null,
    nickname: row.nickname,
    avatarColor: row.avatar_color,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  }
}

export async function getSessionUser(cookies: Record<string, string>): Promise<SessionUser | null> {
  const token = cookies[SESSION_COOKIE]
  if (!token) return null
  const rows = await queryRows<UserRow>(
    `SELECT u.id, u.email, u.nickname, u.avatar_color, u.created_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()
     LIMIT 1`,
    [hashSessionToken(token)],
  )
  return rows.length ? rowToUser(rows[0]) : null
}

export async function issueSession(userId: string, secure: boolean): Promise<string> {
  const token = randomToken(32)
  await queryRows(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2::uuid, now() + make_interval(days => $3))`,
    [hashSessionToken(token), userId, SESSION_TTL_DAYS],
  )
  return serializeCookie(SESSION_COOKIE, token, {
    maxAgeSeconds: SESSION_TTL_DAYS * 86400,
    secure,
    sameSite: 'Lax',
  })
}

export function clearSessionCookie(secure: boolean): string {
  return serializeCookie(SESSION_COOKIE, '', { maxAgeSeconds: 0, secure })
}

export async function findOrCreateUserByEmail(email: string, nicknameHint?: string): Promise<SessionUser> {
  const existing = await queryRows<UserRow>('SELECT id, email, nickname, avatar_color, created_at FROM users WHERE lower(email) = lower($1) LIMIT 1', [email])
  if (existing.length) return rowToUser(existing[0])
  const fallbackName = nicknameHint || sanitizeNickname(email.split('@')[0], '拼图玩家') || '拼图玩家'
  const nickname = sanitizeNickname(fallbackName, '拼图玩家')
  const color = pickAvatarColor(email)
  const rows = await queryRows<UserRow>(
    `INSERT INTO users (email, nickname, avatar_color) VALUES ($1, $2, $3)
     RETURNING id, email, nickname, avatar_color, created_at`,
    [email, nickname, color],
  )
  return rowToUser(rows[0])
}

export async function findOrCreateOAuthUser(input: {
  provider: 'google' | 'github'
  externalId: string
  email: string | null
  name: string
}): Promise<SessionUser> {
  const idColumn = input.provider === 'google' ? 'google_sub' : 'github_id'
  const byProvider = await queryRows<UserRow>(
    `SELECT id, email, nickname, avatar_color, created_at FROM users WHERE ${idColumn} = $1 LIMIT 1`,
    [input.externalId],
  )
  if (byProvider.length) {
    return rowToUser(byProvider[0])
  }

  // 同邮箱已有账号（如之前用邮箱验证码注册过）→ 直接绑定到同一账号
  if (input.email) {
    const byEmail = await queryRows<UserRow>(
      `SELECT id, email, nickname, avatar_color, created_at FROM users WHERE lower(email) = lower($1) LIMIT 1`,
      [input.email],
    )
    if (byEmail.length) {
      await queryRows(`UPDATE users SET ${idColumn} = $1, updated_at = now() WHERE id = $2::uuid`, [
        input.externalId,
        byEmail[0].id,
      ])
      return rowToUser(byEmail[0])
    }
  }

  const baseName = sanitizeNickname(input.name, '') || sanitizeNickname(input.email?.split('@')[0], '') || (input.provider === 'google' ? 'Google 玩家' : 'GitHub 玩家')
  const color = pickAvatarColor(`${input.provider}:${input.externalId}`)
  const rows = await queryRows<UserRow>(
    `INSERT INTO users (email, nickname, avatar_color, ${idColumn}) VALUES ($1, $2, $3, $4)
     ON CONFLICT (${idColumn}) DO NOTHING
     RETURNING id, email, nickname, avatar_color, created_at`,
    [input.email, baseName, color, input.externalId],
  )
  if (rows.length) return rowToUser(rows[0])
  // 并发重试：重新查询
  const retry = await queryRows<UserRow>(
    `SELECT id, email, nickname, avatar_color, created_at FROM users WHERE ${idColumn} = $1 LIMIT 1`,
    [input.externalId],
  )
  return rowToUser(retry[0])
}

/** 安全回跳路径：仅允许站内以 / 开头且非 // 的路径 */
export function safeNextPath(input: unknown, fallback = '/profile'): string {
  if (typeof input !== 'string' || !input.startsWith('/') || input.startsWith('//')) return fallback
  if (input.includes('://')) return fallback
  return input.slice(0, 200)
}

export function getBaseUrl(headers: Record<string, string | string[] | undefined>): string {
  const get = (k: string) => {
    const v = headers[k] ?? headers[k.toLowerCase()]
    return Array.isArray(v) ? v[0] : v
  }
  const forwardedProto = (get('x-forwarded-proto') || '').split(',')[0].trim()
  const host = (get('x-forwarded-host') || get('host') || 'localhost:5173').split(',')[0].trim()
  const scheme = forwardedProto || (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https')
  return `${scheme}://${host}`
}

export function isSecureRequest(headers: Record<string, string | string[] | undefined>): boolean {
  return getBaseUrl(headers).startsWith('https://')
}
