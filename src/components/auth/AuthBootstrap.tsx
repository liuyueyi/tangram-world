import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/useAuthStore'
import { AuthModal } from './AuthModal'

/** 在 AppShell 内挂载：初始化会话状态、处理 OAuth 回跳参数，并渲染全局登录弹窗 */
export function AuthBootstrap() {
  const location = useLocation()
  const navigate = useNavigate()
  const openLoginModal = useAuthStore((s) => s.openLoginModal)

  useEffect(() => {
    void useAuthStore.getState().init()
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const authSuccess = params.get('auth')
    const authError = params.get('auth_error')
    if (!authSuccess && !authError) return
    params.delete('auth')
    params.delete('auth_error')
    const nextSearch = params.toString() ? `?${params.toString()}` : ''
    navigate(`${location.pathname}${nextSearch}${location.hash}`, { replace: true })
    if (authError) openLoginModal(location.pathname, authError)
  }, [location.pathname, location.search, location.hash, navigate, openLoginModal])

  return <AuthModal />
}
