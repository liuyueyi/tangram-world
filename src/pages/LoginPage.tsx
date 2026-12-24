import { useSearchParams } from 'react-router-dom'
import { useNavigate } from '../i18n/router'
import { AuthPanel } from '../components/auth/AuthPanel'
import { oauthErrorText } from '../components/auth/AuthModal'
import { RingMotif } from '../components/RingMotif'
import { useAuthStore } from '../store/useAuthStore'

export function LoginPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const rawNext = searchParams.get('next') || '/profile'
  const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.includes('://') ? rawNext : '/profile'

  return (
    <div className="container-page relative flex min-h-[78vh] items-center justify-center overflow-hidden py-14">
      <div className="pointer-events-none absolute left-1/2 top-6 h-80 w-80 -translate-x-1/2 opacity-25">
        <RingMotif className="h-full w-full animate-spin-slow" thickness={20} gap={7} />
      </div>
      <div className="card relative w-full max-w-[430px] p-7 sm:p-8">
        <AuthPanel titleAsH1 initialError={oauthErrorText(searchParams.get('auth_error'))} onSuccess={() => navigate(safeNext)} />
      </div>
      {user && (
        <p className="absolute bottom-4 text-xs text-muted">已登录为 {user.nickname}，登录新账号将替换当前会话。</p>
      )}
    </div>
  )
}
