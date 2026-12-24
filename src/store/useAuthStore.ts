import { create } from 'zustand'
import { ApiError, apiRequest, getGuestId, oauthLoginUrl } from '../lib/backend'
import { t } from '../i18n'

export interface AuthUser {
  id: string
  email: string | null
  nickname: string
  avatarColor: string
}

export interface AuthProviders {
  google: boolean
  github: boolean
  email: boolean
  emailDevMode: boolean
  dbMode: 'vercel-postgres' | 'local-pglite'
}

interface AuthState {
  user: AuthUser | null
  status: 'idle' | 'loading' | 'ready'
  providers: AuthProviders | null
  backendAvailable: boolean
  /** 初始化或探测后端时的具体错误信息，供弹窗展示诊断原因 */
  backendError: string | null
  modalOpen: boolean
  modalNext: string | null
  modalError: string | null
  init: () => Promise<void>
  retryInit: () => Promise<void>
  openLoginModal: (nextPath?: string, errorMessage?: string) => void
  closeLoginModal: () => void
  sendEmailCode: (email: string) => Promise<{ devCode?: string; delivered: boolean }>
  verifyEmailCode: (email: string, code: string, nickname?: string) => Promise<AuthUser>
  loginWithOAuth: (provider: 'google' | 'github', nextPath?: string) => void
  logout: () => Promise<void>
  updateNickname: (nickname: string) => Promise<void>
}

let initPromise: Promise<void> | null = null

type SetAuthState = (partial: Partial<AuthState>) => void

function runInit(set: SetAuthState): Promise<void> {
  if (initPromise) return initPromise
  initPromise = (async () => {
    set({ status: 'loading' })
    try {
      // providers 与 me 分开请求与容错：互不因对方失败而误关整个登录入口
      let providersOk = false
      try {
        const providers = await apiRequest<AuthProviders>('/auth/providers')
        providersOk = true
        set({ providers, backendAvailable: true, backendError: null })
      } catch (err) {
        const apiErr = err instanceof ApiError ? err : null
        // 只有明确非 JSON（纯静态托管/函数不存在/被拦截）或网络完全不通时才判定后端不可用；
        // 后端返回 500 JSON 时服务其实可达，保持入口可见并在弹窗内展示错误。
        const unreachable = apiErr ? apiErr.code === 'BACKEND_UNAVAILABLE' || apiErr.code === 'NETWORK_ERROR' : false
        set({
          backendAvailable: !unreachable,
          backendError: err instanceof Error ? err.message : t('连接服务器失败'),
        })
      }

      try {
        const me = await apiRequest<{ user: AuthUser | null }>('/auth/me')
        set({ user: me.user })
      } catch (err) {
        // 会话查询失败（如数据库连接异常）不影响登录入口显示
        if (providersOk) {
          set({ backendError: err instanceof Error ? err.message : t('连接服务器失败') })
        }
      }
    } finally {
      set({ status: 'ready' })
    }
  })()
  return initPromise
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  status: 'idle',
  providers: null,
  backendAvailable: true,
  backendError: null,
  modalOpen: false,
  modalNext: null,
  modalError: null,

  init: () => runInit(set),

  retryInit: () => {
    initPromise = null
    return runInit(set)
  },

  openLoginModal: (nextPath, errorMessage) => set({ modalOpen: true, modalNext: nextPath || null, modalError: errorMessage || null }),
  closeLoginModal: () => set({ modalOpen: false }),

  sendEmailCode: async (email) => {
    const res = await apiRequest<{ delivered: boolean; devCode?: string }>('/auth/email/start', {
      method: 'POST',
      body: { email },
    })
    return { devCode: res.devCode, delivered: res.delivered }
  },

  verifyEmailCode: async (email, code, nickname) => {
    const res = await apiRequest<{ user: AuthUser }>('/auth/email/verify', {
      method: 'POST',
      body: { email, code, nickname: nickname || undefined },
    })
    set({ user: res.user, backendError: null, backendAvailable: true })
    // 静默合并登录前游客提交过的成绩
    try {
      await apiRequest('/leaderboard/claim', { method: 'POST', body: { guestId: getGuestId() } })
    } catch {
      // 合并失败不影响登录
    }
    return res.user
  },

  loginWithOAuth: (provider, nextPath) => {
    const next = nextPath || `${window.location.pathname}${window.location.search}`
    window.location.href = oauthLoginUrl(provider, next)
  },

  logout: async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' })
    } finally {
      set({ user: null })
    }
  },

  updateNickname: async (nickname) => {
    const res = await apiRequest<{ user: AuthUser }>('/auth/profile', { method: 'POST', body: { nickname } })
    set({ user: res.user })
  },
}))

export function isAuthModalErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return fallback
}
