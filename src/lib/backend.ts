import { t } from '../i18n'

const basePrefix = (import.meta.env?.BASE_URL || '/').replace(/\/+$/, '')
export const API_BASE = `${basePrefix}/api`

export class ApiError extends Error {
  code: string
  status: number
  constructor(message: string, code = 'UNKNOWN', status = 500) {
    super(message)
    this.code = code
    this.status = status
  }
}

export async function apiRequest<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method || 'GET',
      credentials: 'include',
      headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new ApiError(t('网络连接失败，请检查网络后重试'), 'NETWORK_ERROR', 0)
  }

  const contentType = response.headers.get('content-type') || ''
  let data: Record<string, unknown> = {}
  if (contentType.includes('application/json')) {
    data = (await response.json().catch(() => ({}))) as Record<string, unknown>
  } else {
    // 非 JSON 响应：纯静态托管 404、函数启动失败返回 HTML、或被平台权限拦截
    let detail = t('接口返回非 JSON 响应（HTTP {p0}），服务端函数可能未正常启动', { p0: response.status })
    if (response.status === 404) {
      detail = t('接口 /api 返回 404，可能未部署到支持服务端函数的平台（如 GitHub Pages），或函数未构建成功')
    } else if (response.status === 401 || response.status === 403) {
      detail = t('接口访问被拦截（HTTP {p0}），请检查 Vercel Deployment Protection 权限设置或重新登录', { p0: response.status })
    }
    throw new ApiError(detail, 'BACKEND_UNAVAILABLE', response.status || 503)
  }

  if (!response.ok) {
    const rawError = typeof data.error === 'string' ? data.error : ''
    const baseMessage = rawError ? t(rawError) : t('请求失败，请稍后重试')
    throw new ApiError(`${baseMessage}（HTTP ${response.status}）`, typeof data.code === 'string' ? data.code : 'HTTP_ERROR', response.status)
  }
  return data as T
}

const GUEST_STORAGE_KEY = 'tangram-guest-id'

/** 获取或创建稳定的游客标识，用于游客成绩归属 */
export function getGuestId(): string {
  try {
    const existing = window.localStorage.getItem(GUEST_STORAGE_KEY)
    if (existing && /^[A-Za-z0-9_-]{6,64}$/.test(existing)) return existing
    const generated = (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)).replace(/-/g, '')
    window.localStorage.setItem(GUEST_STORAGE_KEY, generated)
    return generated
  } catch {
    return 'guest_fallback_' + Math.random().toString(36).slice(2, 10)
  }
}

export function oauthLoginUrl(provider: 'google' | 'github', nextPath: string): string {
  return `${API_BASE}/auth/oauth/${provider}?next=${encodeURIComponent(nextPath)}`
}
