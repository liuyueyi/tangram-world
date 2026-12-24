import { create } from 'zustand'
import { ApiError, apiRequest, getGuestId, oauthLoginUrl } from '../lib/backend'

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
  modalOpen: boolean
  modalNext: string | null
  modalError: string | null
  init: () => Promise<void>
  openLoginModal: (nextPath?: string, errorMessage?: string) => void
  closeLoginModal: () => void
  sendEmailCode: (email: string) => Promise<{ devCode?: string; delivered: boolean }>
  verifyEmailCode: (email: string, code: string, nickname?: string) => Promise<AuthUser>
  loginWithOAuth: (provider: 'google' | 'github', nextPath?: string) => void
  logout: () => Promise<void>
  updateNickname: (nickname: string) => Promise<void>
}

let initPromise: Promise<void> | null = null

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  status: 'idle',
  providers: null,
  backendAvailable: true,
  modalOpen: false,
  modalNext: null,
  modalError: null,

  init: () => {
    if (initPromise) return initPromise
    initPromise = (async () => {
      set({ status: 'loading' })
      try {
        const providers = await apiRequest<AuthProviders>('/auth/providers')
        set({ providers, backendAvailable: true })
        const me = await apiRequest<{ user: AuthUser | null }>('/auth/me')
        set({ user: me.user })
      } catch {
        set({ backendAvailable: false })
      } finally {
        set({ status: 'ready' })
      }
    })()
    return initPromise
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
    set({ user: res.user })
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
