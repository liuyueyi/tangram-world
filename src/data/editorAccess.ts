/**
 * 关卡编辑权限：本地开发环境，或白名单账号登录后可进入 `/editor`。
 * 注意：这是前端展示层限制；关卡覆盖本身只写浏览器本地存储，导出后仍需提交仓库才会进入构建。
 */
import { useAuthStore } from '../store/useAuthStore'

/** 允许进入关卡编辑的账号邮箱（小写） */
export const LEVEL_EDITOR_EMAILS = ['bangzewu@126.com', 'yihuihuiyi@gmail.com']

/** 本地开发：`npm run dev`，或在本机 localhost / 127.0.0.1 上运行 */
export function isLocalDevHost(): boolean {
  if (import.meta.env?.DEV) return true
  if (typeof window === 'undefined') return false
  return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname)
}

export function canEditLevels(user: { email?: string | null } | null | undefined): boolean {
  if (isLocalDevHost()) return true
  const email = user?.email?.trim().toLowerCase()
  return Boolean(email && LEVEL_EDITOR_EMAILS.includes(email))
}

export interface EditorAccess {
  /** 登录态是否已确定（避免刷新时先闪一下无权限） */
  ready: boolean
  allowed: boolean
  /** 放行原因：本地开发 / 白名单账号 / 未放行 */
  reason: 'dev' | 'account' | 'none'
}

export function useEditorAccess(): EditorAccess {
  const user = useAuthStore((s) => s.user)
  const status = useAuthStore((s) => s.status)
  if (isLocalDevHost()) return { ready: true, allowed: true, reason: 'dev' }
  const allowed = canEditLevels(user)
  return { ready: status === 'ready' || allowed, allowed, reason: allowed ? 'account' : 'none' }
}
