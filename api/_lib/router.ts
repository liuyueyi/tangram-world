import crypto from 'node:crypto'
import { dbMode, queryRows } from './db.ts'
import {
  OAUTH_NEXT_COOKIE,
  OAUTH_STATE_COOKIE,
  clearSessionCookie,
  findOrCreateOAuthUser,
  findOrCreateUserByEmail,
  getBaseUrl,
  getSessionUser,
  hashCode,
  hashSessionToken,
  isSecureRequest,
  isValidEmail,
  issueSession,
  parseCookies,
  pickAvatarColor,
  randomToken,
  safeNextPath,
  sanitizeNickname,
  serializeCookie,
} from './auth.ts'
import { isEmailServiceConfigured, sendVerificationEmail } from './email.ts'
import { isValidLevelId, verifySubmission } from './puzzle.ts'
import { WORK_CATEGORIES, decodeWorkPayload, isValidWorkId, payloadHash } from './works.ts'
import { getPublishedOverrides, savePublishedOverrides } from './levelOverrides.ts'

export interface ApiRequest {
  method: string
  url: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

export interface ApiResponse {
  status: number
  headers?: Record<string, string | string[]>
  body?: unknown
}

function json(status: number, body: unknown, extraHeaders?: Record<string, string | string[]>): ApiResponse {
  return { status, body, headers: { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders } }
}

function redirect(location: string, cookies: string[] = []): ApiResponse {
  const headers: Record<string, string | string[]> = { Location: location }
  if (cookies.length) headers['Set-Cookie'] = cookies
  return { status: 302, headers, body: '' }
}

function getHeader(headers: Record<string, string | string[] | undefined>, name: string): string | undefined {
  const v = headers[name] ?? headers[name.toLowerCase()]
  return Array.isArray(v) ? v[0] : v
}

function getClientIp(req: ApiRequest): string {
  const xff = getHeader(req.headers, 'x-forwarded-for')
  if (xff) return xff.split(',')[0].trim()
  return getHeader(req.headers, 'x-real-ip') || 'unknown'
}

function getOAuthConfig(provider: 'google' | 'github') {
  if (provider === 'google') {
    return {
      clientId: process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
      authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      scope: 'openid email profile',
    }
  }
  return {
    clientId: process.env.GITHUB_CLIENT_ID || '',
    clientSecret: process.env.GITHUB_CLIENT_SECRET || '',
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scope: 'user:email',
  }
}

/** 允许进入关卡编辑的账号（与前端 src/data/editorAccess.ts 保持一致） */
const LEVEL_EDITOR_EMAILS = new Set(['bangzewu@126.com', 'yihuihuiyi@gmail.com'])

export function isLevelEditorUser(user: { email: string | null } | null): boolean {
  const email = user?.email?.trim().toLowerCase()
  return !!email && LEVEL_EDITOR_EMAILS.has(email)
}

/** 不受剪影广场「每日发布数量」限制的账号（邮箱，忽略大小写） */
const UNLIMITED_PUBLISH_EMAILS = new Set(['yihuihuiyi@gmail.com', 'bangzewu@126.com'])

/** 是否为不受每日发布数量限制的账号（仅登录用户按邮箱匹配，游客不适用） */
export function isUnlimitedPublishUser(user: { email: string | null } | null): boolean {
  const email = user?.email?.trim().toLowerCase()
  return !!email && UNLIMITED_PUBLISH_EMAILS.has(email)
}

export function getProviders() {
  const google = getOAuthConfig('google')
  const github = getOAuthConfig('github')
  const isDev = process.env.NODE_ENV !== 'production' || process.env.EMAIL_DEV_MODE === '1'
  return {
    google: Boolean(google.clientId && google.clientSecret),
    github: Boolean(github.clientId && github.clientSecret),
    email: isEmailServiceConfigured() || isDev,
    emailDevMode: !isEmailServiceConfigured() && isDev,
    dbMode,
  }
}

// ---------------------------------------------------------------------------
// 排行榜查询辅助
// ---------------------------------------------------------------------------

interface RawEntryRow {
  player_key: string
  user_id: string | null
  player_name: string
  avatar_color: string
  is_guest: boolean
  time_ms: number
  moves: number
  rank?: number | string
}

function formatEntry(row: RawEntryRow, meKeys: string[]) {
  return {
    rank: Number(row.rank),
    playerKey: undefined, // 不暴露内部 key
    playerName: row.player_name,
    avatarColor: row.avatar_color,
    isGuest: Boolean(row.is_guest),
    isUser: Boolean(row.user_id),
    isMe: meKeys.includes(row.player_key),
    timeMs: Number(row.time_ms),
    moves: Number(row.moves),
  }
}

async function getMyRanks(levelId: string, playerKey: string | null) {
  if (!playerKey) return null
  const rows = await queryRows<{
    best_time_ms: number
    best_moves: number
    best_moves_time_ms: number
  }>('SELECT best_time_ms, best_moves, best_moves_time_ms FROM leaderboard_entries WHERE level_id = $1 AND player_key = $2 LIMIT 1', [
    levelId,
    playerKey,
  ])
  if (!rows.length) return null
  const row = rows[0]
  const timeRows = await queryRows<{ rank: number }>(
    `SELECT (COUNT(*) + 1)::int AS rank FROM leaderboard_entries
     WHERE level_id = $1 AND (best_time_ms < $2 OR (best_time_ms = $2 AND best_time_moves < $3))`,
    [levelId, Number(row.best_time_ms), Number(row.best_moves)],
  )
  const moveRows = await queryRows<{ rank: number }>(
    `SELECT (COUNT(*) + 1)::int AS rank FROM leaderboard_entries
     WHERE level_id = $1 AND (best_moves < $2 OR (best_moves = $2 AND best_moves_time_ms < $3))`,
    [levelId, Number(row.best_moves), Number(row.best_moves_time_ms)],
  )
  return {
    timeRank: Number(timeRows[0].rank),
    movesRank: Number(moveRows[0].rank),
    bestTimeMs: Number(row.best_time_ms),
    bestMoves: Number(row.best_moves),
    bestMovesTimeMs: Number(row.best_moves_time_ms),
  }
}

async function buildLeaderboardPayload(levelId: string, limit: number, meKeys: string[], myRankKey: string | null) {
  const safeLimit = Math.min(100, Math.max(1, limit))
  const timeRows = await queryRows<RawEntryRow>(
    `SELECT player_key, user_id, player_name, avatar_color, is_guest,
            best_time_ms AS time_ms, best_time_moves AS moves,
            ROW_NUMBER() OVER (ORDER BY best_time_ms ASC, best_time_moves ASC, updated_at ASC) AS rank
     FROM leaderboard_entries WHERE level_id = $1
     ORDER BY best_time_ms ASC, best_time_moves ASC, updated_at ASC LIMIT $2`,
    [levelId, safeLimit],
  )
  const moveRows = await queryRows<RawEntryRow>(
    `SELECT player_key, user_id, player_name, avatar_color, is_guest,
            best_moves_time_ms AS time_ms, best_moves AS moves,
            ROW_NUMBER() OVER (ORDER BY best_moves ASC, best_moves_time_ms ASC, updated_at ASC) AS rank
     FROM leaderboard_entries WHERE level_id = $1
     ORDER BY best_moves ASC, best_moves_time_ms ASC, updated_at ASC LIMIT $2`,
    [levelId, safeLimit],
  )
  const totalRows = await queryRows<{ total: number }>(
    'SELECT COUNT(*)::int AS total FROM leaderboard_entries WHERE level_id = $1',
    [levelId],
  )
  return {
    levelId,
    total: Number(totalRows[0]?.total ?? 0),
    time: timeRows.map((r) => formatEntry(r, meKeys)),
    moves: moveRows.map((r) => formatEntry(r, meKeys)),
    me: myRankKey ? await getMyRanks(levelId, myRankKey) : null,
  }
}

function validGuestId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(value)
}

// ---------------------------------------------------------------------------
// 剪影广场（玩家自由分享的创作剪影）
// ---------------------------------------------------------------------------

interface SharedWorkRow {
  id: string
  title: string
  author: string
  category: string
  description: string | null
  difficulty: number
  payload: string
  plays: number
  is_guest: boolean
  avatar_color: string
  player_key: string
  created_at: string | Date
}

const SHARED_WORK_COLUMNS =
  'id, title, author, category, description, difficulty, payload, plays, is_guest, avatar_color, player_key, created_at'

function formatSharedWork(row: SharedWorkRow, playerKey: string | null) {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    category: row.category,
    description: row.description || undefined,
    difficulty: Number(row.difficulty) || 3,
    payload: row.payload,
    plays: Number(row.plays) || 0,
    isGuest: Boolean(row.is_guest),
    avatarColor: row.avatar_color || '#5B8DEF',
    isMine: Boolean(playerKey && row.player_key === playerKey),
    createdAt: new Date(row.created_at).getTime(),
  }
}

async function getSharedWorkStats() {
  const rows = await queryRows<{ total: number; today: number; plays: number }>(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE created_at >= date_trunc('day', now()))::int AS today,
            COALESCE(SUM(plays), 0)::int AS plays
     FROM shared_works`,
  )
  const row = rows[0]
  return {
    total: Number(row?.total ?? 0),
    today: Number(row?.today ?? 0),
    plays: Number(row?.plays ?? 0),
  }
}

// ---------------------------------------------------------------------------
// 主路由
// ---------------------------------------------------------------------------

export async function handleApi(req: ApiRequest): Promise<ApiResponse> {
  try {
    const url = new URL(req.url, 'http://localhost')
    let path = url.pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '')
    if (path.startsWith('api/')) path = path.slice(4)
    const method = (req.method || 'GET').toUpperCase()
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>
    const headers = req.headers || {}
    const cookies = parseCookies(getHeader(headers, 'cookie'))
    const secure = isSecureRequest(headers)
    // providers 探测不依赖会话与数据库，确保登录配置接口在会话异常时也能返回
    const isProvidersRoute = method === 'GET' && path === 'auth/providers'
    const user = isProvidersRoute ? null : await getSessionUser(cookies)

    // ---------------------- 认证相关 ----------------------
    if (method === 'GET' && path === 'auth/providers') {
      return json(200, getProviders())
    }

    if (method === 'GET' && path === 'auth/me') {
      return json(200, { user })
    }

    if (method === 'POST' && path === 'auth/email/start') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      if (!isValidEmail(email)) return json(400, { error: '请输入有效的邮箱地址', code: 'INVALID_EMAIL' })

      const recent = await queryRows<{ created_at: string }>(
        'SELECT created_at FROM verification_codes WHERE lower(email) = lower($1) ORDER BY created_at DESC LIMIT 1',
        [email],
      )
      if (recent.length) {
        const elapsedMs = Date.now() - new Date(recent[0].created_at).getTime()
        if (elapsedMs < 60_000) {
          return json(429, {
            error: '发送太频繁，请稍后再试',
            code: 'TOO_FREQUENT',
            retryAfter: Math.ceil((60_000 - elapsedMs) / 1000),
          })
        }
      }
      const hourly = await queryRows<{ count: number }>(
        "SELECT COUNT(*)::int AS count FROM verification_codes WHERE lower(email) = lower($1) AND created_at > now() - interval '1 hour'",
        [email],
      )
      if (Number(hourly[0]?.count ?? 0) >= 5) {
        return json(429, { error: '该邮箱一小时内获取验证码次数已达上限', code: 'TOO_FREQUENT' })
      }

      const code = String(crypto.randomInt(100000, 1000000))
      try {
        const sent = await sendVerificationEmail(email, code)
        await queryRows(
          `INSERT INTO verification_codes (email, code_hash, expires_at)
           VALUES ($1, $2, now() + interval '10 minutes')`,
          [email, hashCode(email, code)],
        )
        return json(200, { ok: true, retryAfter: 60, delivered: sent.delivered, devCode: sent.devCode })
      } catch (err) {
        const message = err instanceof Error ? err.message : ''
        if (message === 'EMAIL_NOT_CONFIGURED') {
          return json(503, { error: '邮件服务尚未配置，请站长配置 SMTP 邮箱或 RESEND_API_KEY', code: 'EMAIL_NOT_CONFIGURED' })
        }
        return json(502, { error: '验证码邮件发送失败，请稍后重试', code: 'EMAIL_SEND_FAILED' })
      }
    }

    if (method === 'POST' && path === 'auth/email/verify') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const code = typeof body.code === 'string' ? body.code.trim() : ''
      if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
        return json(400, { error: '请输入邮箱与 6 位数字验证码', code: 'INVALID_INPUT' })
      }
      const rows = await queryRows<{ id: number; code_hash: string; attempts: number }>(
        `SELECT id, code_hash, attempts FROM verification_codes
         WHERE lower(email) = lower($1) AND consumed_at IS NULL AND expires_at > now()
         ORDER BY created_at DESC LIMIT 1`,
        [email],
      )
      if (!rows.length) return json(400, { error: '验证码已过期或不存在，请重新获取', code: 'CODE_EXPIRED' })
      const record = rows[0]
      if (Number(record.attempts) >= 5) {
        return json(429, { error: '验证码错误次数过多，请重新获取', code: 'TOO_MANY_ATTEMPTS' })
      }
      if (record.code_hash !== hashCode(email, code)) {
        await queryRows('UPDATE verification_codes SET attempts = attempts + 1 WHERE id = $1', [record.id])
        return json(400, { error: '验证码不正确，请重新输入', code: 'WRONG_CODE' })
      }
      await queryRows('UPDATE verification_codes SET consumed_at = now() WHERE id = $1', [record.id])

      const nicknameHint = sanitizeNickname(body.nickname)
      const account = await findOrCreateUserByEmail(email, nicknameHint || undefined)
      if (nicknameHint && !nicknameHint.endsWith('玩家')) {
        // 若首次登录用户显式设置了昵称，更新昵称
        const clean = nicknameHint
        await queryRows('UPDATE users SET nickname = $1, updated_at = now() WHERE id = $2::uuid', [clean, account.id])
        account.nickname = clean
      }
      const cookie = await issueSession(account.id, secure)
      return json(200, { ok: true, user: account }, { 'Set-Cookie': cookie })
    }

    if (method === 'POST' && path === 'auth/logout') {
      const token = cookies['tw_session']
      if (token) {
        await queryRows('DELETE FROM sessions WHERE token_hash = $1', [hashSessionToken(token)])
      }
      return json(200, { ok: true }, { 'Set-Cookie': clearSessionCookie(secure) })
    }

    if (method === 'POST' && path === 'auth/profile') {
      if (!user) return json(401, { error: '请先登录', code: 'UNAUTHORIZED' })
      const nickname = sanitizeNickname(body.nickname)
      if (!nickname) return json(400, { error: '昵称不能为空', code: 'INVALID_NICKNAME' })
      await queryRows('UPDATE users SET nickname = $1, updated_at = now() WHERE id = $2::uuid', [nickname, user.id])
      await queryRows('UPDATE leaderboard_entries SET player_name = $1 WHERE user_id = $2::uuid', [nickname, user.id])
      user.nickname = nickname
      return json(200, { ok: true, user })
    }

    // ---------------------- OAuth ----------------------
    if (path.startsWith('auth/oauth/')) {
      const segments = path.split('/')
      const provider = segments[2] === 'github' ? 'github' : segments[2] === 'google' ? 'google' : null
      if (!provider) return json(404, { error: '未知的登录方式' })
      const isCallback = segments[3] === 'callback'
      const cfg = getOAuthConfig(provider)
      if (!cfg.clientId || !cfg.clientSecret) {
        return redirect(`${getBaseUrl(headers)}/profile?auth_error=provider_not_configured`)
      }
      const baseUrl = getBaseUrl(headers)
      const redirectUri = `${baseUrl}/api/auth/oauth/${provider}/callback`

      if (!isCallback) {
        const state = randomToken(24)
        const nextPath = safeNextPath(url.searchParams.get('next'), '/profile')
        const params = new URLSearchParams({
          client_id: cfg.clientId,
          redirect_uri: redirectUri,
          response_type: 'code',
          scope: cfg.scope,
          state,
        })
        if (provider === 'google') params.set('access_type', 'offline')
        const cookiesToSet = [
          serializeCookie(OAUTH_STATE_COOKIE, state, { maxAgeSeconds: 600, secure, sameSite: 'Lax' }),
          serializeCookie(OAUTH_NEXT_COOKIE, nextPath, { maxAgeSeconds: 600, secure, sameSite: 'Lax' }),
        ]
        return redirect(`${cfg.authorizeUrl}?${params.toString()}`, cookiesToSet)
      }

      const code = url.searchParams.get('code') || ''
      const state = url.searchParams.get('state') || ''
      const nextPath = safeNextPath(cookies[OAUTH_NEXT_COOKIE], '/profile')
      const clearOAuthCookies = [
        serializeCookie(OAUTH_STATE_COOKIE, '', { maxAgeSeconds: 0, secure }),
        serializeCookie(OAUTH_NEXT_COOKIE, '', { maxAgeSeconds: 0, secure }),
      ]
      if (!code || !state || state !== cookies[OAUTH_STATE_COOKIE]) {
        return redirect(`${baseUrl}${nextPath}${nextPath.includes('?') ? '&' : '?'}auth_error=invalid_state`, clearOAuthCookies)
      }

      try {
        const tokenRes = await fetch(cfg.tokenUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
          body: new URLSearchParams({
            client_id: cfg.clientId,
            client_secret: cfg.clientSecret,
            code,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
          }).toString(),
        })
        if (!tokenRes.ok) throw new Error('TOKEN_EXCHANGE_FAILED')
        const tokenJson = (await tokenRes.json()) as { access_token?: string }
        const accessToken = tokenJson.access_token
        if (!accessToken) throw new Error('TOKEN_MISSING')

        let externalId = ''
        let oauthEmail: string | null = null
        let oauthName = ''

        if (provider === 'google') {
          const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
            headers: { Authorization: `Bearer ${accessToken}` },
          })
          if (!infoRes.ok) throw new Error('USERINFO_FAILED')
          const info = (await infoRes.json()) as { sub?: string; email?: string; name?: string }
          externalId = String(info.sub || '')
          oauthEmail = info.email ? info.email.toLowerCase() : null
          oauthName = info.name || ''
        } else {
          const infoRes = await fetch('https://api.github.com/user', {
            headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json', 'User-Agent': 'tangram-world' },
          })
          if (!infoRes.ok) throw new Error('USERINFO_FAILED')
          const info = (await infoRes.json()) as { id?: number; login?: string; name?: string; email?: string | null }
          externalId = String(info.id || '')
          oauthEmail = info.email || null
          oauthName = info.name || info.login || ''
          if (!oauthEmail) {
            const emailsRes = await fetch('https://api.github.com/user/emails', {
              headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json', 'User-Agent': 'tangram-world' },
            })
            if (emailsRes.ok) {
              const emails = (await emailsRes.json()) as { email: string; primary: boolean; verified: boolean }[]
              oauthEmail = emails.find((e) => e.primary && e.verified)?.email || emails.find((e) => e.verified)?.email || null
            }
          }
        }

        if (!externalId) throw new Error('EXTERNAL_ID_MISSING')
        const account = await findOrCreateOAuthUser({ provider, externalId, email: oauthEmail, name: oauthName })
        const sessionCookie = await issueSession(account.id, secure)
        const target = `${baseUrl}${nextPath}${nextPath.includes('?') ? '&' : '?'}auth=success`
        return redirect(target, [...clearOAuthCookies, sessionCookie])
      } catch {
        return redirect(`${baseUrl}${nextPath}${nextPath.includes('?') ? '&' : '?'}auth_error=oauth_failed`, clearOAuthCookies)
      }
    }

    // ---------------------- 排行榜 ----------------------
    if (method === 'GET' && path === 'leaderboard') {
      const levelId = url.searchParams.get('levelId') || ''
      if (!isValidLevelId(levelId)) return json(400, { error: '关卡不存在', code: 'INVALID_LEVEL' })
      const limit = Number(url.searchParams.get('limit') || 50)
      const guestId = url.searchParams.get('guestId')
      const meKeys = user ? [`user:${user.id}`] : []
      if (validGuestId(guestId)) meKeys.push(`guest:${guestId}`)
      const myRankKey = user ? `user:${user.id}` : validGuestId(guestId) ? `guest:${guestId}` : null
      const payload = await buildLeaderboardPayload(levelId, limit, meKeys, myRankKey)
      return json(200, payload)
    }

    if (method === 'POST' && path === 'leaderboard/submit') {
      const levelId = typeof body.levelId === 'string' ? body.levelId : ''
      if (!isValidLevelId(levelId)) return json(400, { error: '关卡不存在', code: 'INVALID_LEVEL' })
      const timeMs = Number(body.timeMs)
      const moves = Number(body.moves)

      let playerKey: string
      let playerName: string
      let avatarColor: string
      let isGuest: boolean
      if (user) {
        playerKey = `user:${user.id}`
        playerName = user.nickname
        avatarColor = user.avatarColor
        isGuest = false
      } else {
        const guestId = body.guestId
        if (!validGuestId(guestId)) {
          return json(400, { error: '缺少游客标识，请刷新页面后重试', code: 'MISSING_GUEST_ID' })
        }
        playerKey = `guest:${guestId}`
        playerName = sanitizeNickname(body.nickname, `拼图玩家${guestId.slice(0, 4)}`)
        avatarColor = pickAvatarColor(playerKey)
        isGuest = true
      }

      // 限流：每个身份 1 分钟最多 15 次提交
      const ip = getClientIp(req)
      const recentCount = await queryRows<{ count: number }>(
        "SELECT COUNT(*)::int AS count FROM score_submissions WHERE player_key = $1 AND created_at > now() - interval '1 minute'",
        [playerKey],
      )
      if (Number(recentCount[0]?.count ?? 0) >= 15) {
        return json(429, { error: '提交太频繁，请稍后再试', code: 'RATE_LIMITED' })
      }
      await queryRows('INSERT INTO score_submissions (player_key, level_id, ip, accepted) VALUES ($1, $2, $3, false)', [
        playerKey,
        levelId,
        ip.slice(0, 64),
      ])

      const verification = verifySubmission(body.pieces, levelId, timeMs, moves)
      if (!verification.ok) {
        return json(422, { error: '成绩未通过服务端解法校验', code: verification.reason || 'INVALID_SOLUTION' })
      }
      await queryRows(
        "UPDATE score_submissions SET accepted = true WHERE id = (SELECT id FROM score_submissions WHERE player_key = $1 AND level_id = $2 AND accepted = false ORDER BY created_at DESC LIMIT 1)",
        [playerKey, levelId],
      )

      await queryRows(
        `INSERT INTO leaderboard_entries (
           level_id, player_key, user_id, player_name, avatar_color, is_guest,
           best_time_ms, best_time_moves, best_moves, best_moves_time_ms
         ) VALUES ($1, $2, $3::uuid, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (level_id, player_key) DO UPDATE SET
           player_name = EXCLUDED.player_name,
           avatar_color = EXCLUDED.avatar_color,
           is_guest = EXCLUDED.is_guest,
           user_id = EXCLUDED.user_id,
           best_time_ms = CASE WHEN (EXCLUDED.best_time_ms, EXCLUDED.best_time_moves) < (leaderboard_entries.best_time_ms, leaderboard_entries.best_time_moves)
             THEN EXCLUDED.best_time_ms ELSE leaderboard_entries.best_time_ms END,
           best_time_moves = CASE WHEN (EXCLUDED.best_time_ms, EXCLUDED.best_time_moves) < (leaderboard_entries.best_time_ms, leaderboard_entries.best_time_moves)
             THEN EXCLUDED.best_time_moves ELSE leaderboard_entries.best_time_moves END,
           best_moves = CASE WHEN (EXCLUDED.best_moves, EXCLUDED.best_moves_time_ms) < (leaderboard_entries.best_moves, leaderboard_entries.best_moves_time_ms)
             THEN EXCLUDED.best_moves ELSE leaderboard_entries.best_moves END,
           best_moves_time_ms = CASE WHEN (EXCLUDED.best_moves, EXCLUDED.best_moves_time_ms) < (leaderboard_entries.best_moves, leaderboard_entries.best_moves_time_ms)
             THEN EXCLUDED.best_moves_time_ms ELSE leaderboard_entries.best_moves_time_ms END`,
        [
          levelId,
          playerKey,
          user ? user.id : null,
          playerName,
          avatarColor,
          isGuest,
          timeMs,
          Math.round(Number(moves)),
          Math.round(Number(moves)),
          timeMs,
        ],
      )

      const payload = await buildLeaderboardPayload(levelId, 50, [playerKey], playerKey)
      return json(200, { ok: true, ...payload })
    }

    if (method === 'POST' && path === 'leaderboard/claim') {
      if (!user) return json(401, { error: '请先登录', code: 'UNAUTHORIZED' })
      const guestId = body.guestId
      if (!validGuestId(guestId)) return json(400, { error: '无效的游客标识' })
      const guestKey = `guest:${guestId}`
      const userKey = `user:${user.id}`

      // 找出该游客在所有关卡上的成绩，与账号已有成绩逐关合并（各取最优）
      const guestRows = await queryRows<{
        level_id: string
        best_time_ms: number
        best_time_moves: number
        best_moves: number
        best_moves_time_ms: number
      }>('SELECT level_id, best_time_ms, best_time_moves, best_moves, best_moves_time_ms FROM leaderboard_entries WHERE player_key = $1', [guestKey])
      let mergedCount = 0
      for (const g of guestRows) {
        await queryRows(
          `INSERT INTO leaderboard_entries (
             level_id, player_key, user_id, player_name, avatar_color, is_guest,
             best_time_ms, best_time_moves, best_moves, best_moves_time_ms
           ) VALUES ($1, $2, $3::uuid, $4, $5, false, $6, $7, $8, $9)
           ON CONFLICT (level_id, player_key) DO UPDATE SET
             user_id = EXCLUDED.user_id,
             player_name = EXCLUDED.player_name,
             avatar_color = EXCLUDED.avatar_color,
             is_guest = false,
             best_time_ms = CASE WHEN (EXCLUDED.best_time_ms, EXCLUDED.best_time_moves) < (leaderboard_entries.best_time_ms, leaderboard_entries.best_time_moves)
               THEN EXCLUDED.best_time_ms ELSE leaderboard_entries.best_time_ms END,
             best_time_moves = CASE WHEN (EXCLUDED.best_time_ms, EXCLUDED.best_time_moves) < (leaderboard_entries.best_time_ms, leaderboard_entries.best_time_moves)
               THEN EXCLUDED.best_time_moves ELSE leaderboard_entries.best_time_moves END,
             best_moves = CASE WHEN (EXCLUDED.best_moves, EXCLUDED.best_moves_time_ms) < (leaderboard_entries.best_moves, leaderboard_entries.best_moves_time_ms)
               THEN EXCLUDED.best_moves ELSE leaderboard_entries.best_moves END,
             best_moves_time_ms = CASE WHEN (EXCLUDED.best_moves, EXCLUDED.best_moves_time_ms) < (leaderboard_entries.best_moves, leaderboard_entries.best_moves_time_ms)
               THEN EXCLUDED.best_moves_time_ms ELSE leaderboard_entries.best_moves_time_ms END`,
          [g.level_id, userKey, user.id, user.nickname, user.avatarColor, Number(g.best_time_ms), Number(g.best_time_moves), Number(g.best_moves), Number(g.best_moves_time_ms)],
        )
        mergedCount++
      }
      await queryRows('DELETE FROM leaderboard_entries WHERE player_key = $1', [guestKey])
      return json(200, { ok: true, merged: mergedCount })
    }

    // ---------------------- 关卡编辑（覆盖） ----------------------
    if (method === 'GET' && path === 'levels/overrides') {
      const overrides = await getPublishedOverrides()
      return json(200, { overrides }, { 'Cache-Control': 'no-store' })
    }

    if (method === 'PUT' && path === 'levels/overrides') {
      if (!user) return json(401, { error: '请先登录后再保存关卡修改', code: 'UNAUTHORIZED' })
      if (!isLevelEditorUser(user)) return json(403, { error: '当前账号没有关卡编辑权限', code: 'FORBIDDEN' })
      const { overrides, changed } = await savePublishedOverrides(body.overrides, body.base, user.id)
      return json(200, { ok: true, overrides, changed })
    }

    // ---------------------- 剪影广场 ----------------------
    if (method === 'GET' && path === 'works') {
      const categoryParam = url.searchParams.get('category') || ''
      const category = (WORK_CATEGORIES as readonly string[]).includes(categoryParam) ? categoryParam : ''
      const sort = url.searchParams.get('sort') === 'hot' ? 'hot' : 'latest'
      const q = (url.searchParams.get('q') || '')
        .replace(/[%_\\]/g, '')
        .trim()
        .slice(0, 40)
      const mineOnly = url.searchParams.get('mine') === '1'
      const limit = Math.min(48, Math.max(1, Number(url.searchParams.get('limit') || 24) || 24))
      const offset = Math.max(0, Number(url.searchParams.get('offset') || 0) || 0)
      const guestId = url.searchParams.get('guestId')
      const playerKey = user ? `user:${user.id}` : validGuestId(guestId) ? `guest:${guestId}` : null

      const where: string[] = []
      const params: unknown[] = []
      if (category) {
        params.push(category)
        where.push(`category = $${params.length}`)
      }
      if (q) {
        params.push(`%${q}%`)
        where.push(`(title ILIKE $${params.length} OR author ILIKE $${params.length})`)
      }
      if (mineOnly) {
        if (!playerKey) return json(200, { total: 0, items: [], stats: await getSharedWorkStats() })
        params.push(playerKey)
        where.push(`player_key = $${params.length}`)
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
      const orderSql = sort === 'hot' ? 'ORDER BY plays DESC, created_at DESC' : 'ORDER BY created_at DESC'
      const listParams = [...params, limit, offset]
      const rows = await queryRows<SharedWorkRow>(
        `SELECT ${SHARED_WORK_COLUMNS} FROM shared_works ${whereSql} ${orderSql} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        listParams,
      )
      const countRows = await queryRows<{ total: number }>(`SELECT COUNT(*)::int AS total FROM shared_works ${whereSql}`, params)
      return json(200, {
        total: Number(countRows[0]?.total ?? 0),
        items: rows.map((row) => formatSharedWork(row, playerKey)),
        stats: await getSharedWorkStats(),
      })
    }

    if (method === 'POST' && path === 'works') {
      const payload = typeof body.payload === 'string' ? body.payload.trim() : ''
      const decoded = decodeWorkPayload(payload)
      if (!decoded) return json(400, { error: '作品数据无效，请重新生成后再发布', code: 'INVALID_WORK' })

      let playerKey: string
      let author: string
      let avatarColor: string
      let isGuest: boolean
      let userId: string | null
      if (user) {
        // 登录用户统一使用账号昵称，避免冒充他人
        playerKey = `user:${user.id}`
        author = user.nickname
        avatarColor = user.avatarColor
        isGuest = false
        userId = user.id
      } else {
        const guestId = body.guestId
        if (!validGuestId(guestId)) return json(400, { error: '缺少游客标识，请刷新页面后重试', code: 'MISSING_GUEST_ID' })
        playerKey = `guest:${guestId}`
        author = sanitizeNickname(body.nickname, decoded.author || '一位七巧玩家')
        avatarColor = pickAvatarColor(playerKey)
        isGuest = true
        userId = null
      }

      // 限流：同一身份 24 小时内最多发布 20 个剪影；白名单账号不做数量限制
      if (!isUnlimitedPublishUser(user)) {
        const recent = await queryRows<{ count: number }>(
          "SELECT COUNT(*)::int AS count FROM shared_works WHERE player_key = $1 AND created_at > now() - interval '24 hours'",
          [playerKey],
        )
        if (Number(recent[0]?.count ?? 0) >= 20) {
          return json(429, { error: '今天发布的作品有点多，明天再来吧', code: 'RATE_LIMITED' })
        }
      }

      const hash = payloadHash(payload)
      const inserted = await queryRows<SharedWorkRow>(
        `INSERT INTO shared_works (payload, payload_hash, title, author, category, description, difficulty, user_id, player_key, is_guest, avatar_color)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::uuid, $9, $10, $11)
         ON CONFLICT (payload_hash) DO NOTHING
         RETURNING ${SHARED_WORK_COLUMNS}`,
        [
          payload,
          hash,
          decoded.title,
          author,
          decoded.category,
          decoded.description,
          decoded.difficulty,
          userId,
          playerKey,
          isGuest,
          avatarColor,
        ],
      )
      if (inserted.length) {
        return json(201, { ok: true, duplicate: false, work: formatSharedWork(inserted[0], playerKey) })
      }
      const existing = await queryRows<SharedWorkRow>(`SELECT ${SHARED_WORK_COLUMNS} FROM shared_works WHERE payload_hash = $1 LIMIT 1`, [hash])
      return json(200, { ok: true, duplicate: true, work: formatSharedWork(existing[0], playerKey) })
    }

    const workPlayMatch = /^works\/([^/]+)\/play$/.exec(path)
    if (method === 'POST' && workPlayMatch) {
      const workId = workPlayMatch[1]
      if (!isValidWorkId(workId)) return json(404, { error: '作品不存在', code: 'WORK_NOT_FOUND' })
      const exists = await queryRows<{ id: string }>('SELECT id FROM shared_works WHERE id = $1::uuid', [workId])
      if (!exists.length) return json(404, { error: '作品不存在', code: 'WORK_NOT_FOUND' })
      const guestId = body.guestId
      const playerKey = user
        ? `user:${user.id}`
        : validGuestId(guestId)
          ? `guest:${guestId}`
          : `ip:${getClientIp(req).slice(0, 64)}`
      // 同一玩家同一天对同一作品只计一次挑战
      const insertedPlay = await queryRows<{ work_id: string }>(
        `INSERT INTO shared_work_plays (work_id, player_key) VALUES ($1::uuid, $2)
         ON CONFLICT (work_id, player_key, played_on) DO NOTHING
         RETURNING work_id`,
        [workId, playerKey],
      )
      if (insertedPlay.length) {
        await queryRows('UPDATE shared_works SET plays = plays + 1 WHERE id = $1::uuid', [workId])
      }
      const playsRows = await queryRows<{ plays: number }>('SELECT plays FROM shared_works WHERE id = $1::uuid', [workId])
      return json(200, { ok: true, plays: Number(playsRows[0]?.plays ?? 0) })
    }

    const workMatch = /^works\/([^/]+)$/.exec(path)
    if (method === 'DELETE' && workMatch) {
      const workId = workMatch[1]
      if (!isValidWorkId(workId)) return json(404, { error: '作品不存在', code: 'WORK_NOT_FOUND' })
      const guestId = url.searchParams.get('guestId') || body.guestId
      const playerKey = user ? `user:${user.id}` : validGuestId(guestId) ? `guest:${guestId}` : null
      if (!playerKey) return json(401, { error: '请先登录或刷新页面后重试', code: 'UNAUTHORIZED' })
      const deleted = await queryRows<{ id: string }>(
        'DELETE FROM shared_works WHERE id = $1::uuid AND player_key = $2 RETURNING id',
        [workId, playerKey],
      )
      if (!deleted.length) return json(404, { error: '作品不存在或无权下架', code: 'WORK_NOT_FOUND' })
      return json(200, { ok: true })
    }

    return json(404, { error: '接口不存在' })
  } catch (error) {
    console.error('[api] unhandled error:', error)
    const msg = error instanceof Error && /connection|timeout|ECONNREFUSED/i.test(error.message) ? '数据库连接失败，请稍后重试' : '服务器开小差了，请稍后重试'
    return json(500, { error: msg, code: 'INTERNAL_ERROR' })
  }
}
