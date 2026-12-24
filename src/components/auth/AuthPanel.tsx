import { useEffect, useState } from 'react'
import { AlertCircle, ArrowLeft, Check, Loader2, Mail, RefreshCw, Sparkles } from 'lucide-react'
import { t } from '../../i18n'
import { useAuthStore, type AuthUser } from '../../store/useAuthStore'
import { cn } from '../../utils/format'

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.81Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path fill="#FBBC05" d="M5.29 14.29A7.18 7.18 0 0 1 4.91 12c0-.8.14-1.58.38-2.29v-3.1H1.28a12 12 0 0 0 0 10.78l4.01-3.1Z" />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4.01 3.1c.94-2.84 3.59-4.95 6.71-4.95Z"
      />
    </svg>
  )
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.27-.01-1.17-.02-2.12-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.75 2.69 1.25 3.35.95.1-.74.4-1.25.72-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11.05 11.05 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.58.23 2.75.11 3.04.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.38-5.26 5.67.41.35.78 1.05.78 2.12 0 1.53-.01 2.76-.01 3.14 0 .31.2.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  )
}

interface AuthPanelProps {
  onSuccess?: (user: AuthUser) => void
  compact?: boolean
  initialError?: string | null
  titleAsH1?: boolean
}

export function AuthPanel({ onSuccess, compact = false, initialError = null, titleAsH1 = false }: AuthPanelProps) {
  const { providers, backendAvailable, backendError, sendEmailCode, verifyEmailCode, loginWithOAuth, retryInit } = useAuthStore()
  const authStatus = useAuthStore((s) => s.status)
  const [retrying, setRetrying] = useState(false)

  const handleRetry = async () => {
    setRetrying(true)
    try {
      await retryInit()
    } finally {
      setRetrying(false)
    }
  }

  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [busy, setBusy] = useState<'oauth-google' | 'oauth-github' | 'send' | 'verify' | null>(null)
  const [error, setError] = useState<string | null>(initialError)
  const [info, setInfo] = useState<string | null>(null)
  useEffect(() => {
    if (initialError) setError(initialError)
  }, [initialError])
  const [devCode, setDevCode] = useState<string | null>(null)
  const [countdown, setCountdown] = useState(0)

  useEffect(() => {
    if (countdown <= 0) return
    const timer = window.setInterval(() => setCountdown((c) => (c <= 1 ? 0 : c - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [countdown])

  const hasOAuth = providers ? providers.google || providers.github : true
  const showEmailSection = providers ? providers.email : true

  const handleSendCode = async () => {
    const trimmed = email.trim()
    if (!trimmed) {
      setError(t('请输入邮箱地址'))
      return
    }
    setBusy('send')
    setError(null)
    setInfo(null)
    try {
      const res = await sendEmailCode(trimmed)
      setStep('code')
      setCountdown(60)
      setCode('')
      setDevCode(res.devCode || null)
      setInfo(res.delivered ? t('验证码已发送，请查收邮箱（10 分钟内有效）') : null)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('发送失败，请稍后重试'))
    } finally {
      setBusy(null)
    }
  }

  const handleVerify = async (overrideCode?: string) => {
    const finalCode = (overrideCode ?? code).trim()
    if (!/^\d{6}$/.test(finalCode)) {
      setError(t('请输入 6 位数字验证码'))
      return
    }
    setBusy('verify')
    setError(null)
    try {
      const user = await verifyEmailCode(email.trim(), finalCode)
      onSuccess?.(user)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('登录失败，请稍后重试'))
      setBusy(null)
    }
  }

  if (!backendAvailable) {
    const isStaticHint = !backendError || backendError.includes('404') || backendError.includes('GitHub Pages')
    return (
      <div className="rounded-2xl bg-brand-orange/10 p-4 text-left text-[13px] leading-relaxed text-ink-soft">
        <p className="flex items-center gap-2 font-bold text-ink">
          <AlertCircle size={16} className="text-brand-orange" /> {t('在线账号服务暂未连接')}
        </p>
        {isStaticHint && (
          <p className="mt-1.5">{t('当前访问环境是纯静态托管（例如 GitHub Pages），没有运行数据库接口。请访问部署在 Vercel 上的版本使用在线登录与排行榜。')}</p>
        )}
        {backendError && (
          <p className="mt-2 rounded-xl bg-white/80 px-3 py-2 text-xs font-medium text-ink">{backendError}</p>
        )}
        <button
          type="button"
          onClick={() => void handleRetry()}
          disabled={retrying || authStatus === 'loading'}
          className="btn btn-outline mt-3 h-9 px-3.5 text-xs"
        >
          {retrying || authStatus === 'loading' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          {t('重试连接')}
        </button>
      </div>
    )
  }

  return (
    <div className="w-full">
      <div className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-ink text-white shadow-soft">
          <Sparkles size={22} />
        </div>
        {titleAsH1 ? (
          <h1 className={cn('mt-3.5 font-extrabold tracking-[-0.025em] text-ink', compact ? 'text-xl' : 'text-[26px]')}>
            {step === 'email' ? t('登录七巧世界') : t('输入邮箱验证码')}
          </h1>
        ) : (
          <h2 className={cn('mt-3.5 font-extrabold tracking-[-0.025em] text-ink', compact ? 'text-xl' : 'text-[26px]')}>
            {step === 'email' ? t('登录七巧世界') : t('输入邮箱验证码')}
          </h2>
        )}
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">
          {step === 'email'
            ? t('登录后可使用专属昵称登上排行榜，并在多设备间识别身份')
            : t('验证码已发送至 {p0}', { p0: email })}
        </p>
      </div>

      {backendError && !error && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-brand-orange/10 px-3.5 py-2.5 text-left text-[13px] font-medium text-ink">
          <span className="flex items-start gap-2">
            <AlertCircle size={15} className="mt-0.5 shrink-0 text-brand-orange" />
            <span>{backendError}</span>
          </span>
          <button type="button" onClick={() => void handleRetry()} disabled={retrying} className="inline-flex items-center gap-1 text-xs font-bold text-brand-orange hover:underline">
            <RefreshCw size={12} /> {t('重试')}
          </button>
        </div>
      )}
      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-2xl bg-[#FDECEC] px-3.5 py-2.5 text-left text-[13px] font-medium text-[#C0392B]">
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {info && !error && (
        <div className="mt-4 flex items-center gap-2 rounded-2xl bg-brand-green/12 px-3.5 py-2.5 text-[13px] font-semibold text-[#2E7D52]">
          <Check size={15} className="shrink-0" />
          <span>{info}</span>
        </div>
      )}

      {step === 'email' ? (
        <div className="mt-5 space-y-3">
          {providers?.google && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => loginWithOAuth('google')}
              className="flex h-12 w-full items-center justify-center gap-2.5 rounded-2xl border border-line-strong bg-white text-[14px] font-bold text-ink transition-all hover:-translate-y-0.5 hover:border-ink disabled:opacity-50"
            >
              <GoogleIcon /> {t('使用 Google 账号登录')}
            </button>
          )}
          {providers?.github && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => loginWithOAuth('github')}
              className="flex h-12 w-full items-center justify-center gap-2.5 rounded-2xl bg-ink text-[14px] font-bold text-white transition-all hover:-translate-y-0.5 disabled:opacity-50"
            >
              <GitHubIcon /> {t('使用 GitHub 账号登录')}
            </button>
          )}

          {hasOAuth && showEmailSection && (
            <div className="flex items-center gap-3 py-1.5 text-[11px] font-semibold text-muted">
              <div className="h-px flex-1 bg-line" />
              {t('或使用邮箱验证码')}
              <div className="h-px flex-1 bg-line" />
            </div>
          )}

          {showEmailSection && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void handleSendCode()
              }}
              className="space-y-3"
            >
              <div className="relative">
                <Mail size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    setError(null)
                  }}
                  placeholder={t('输入你的邮箱地址')}
                  autoComplete="email"
                  className="field h-12 pl-10"
                  aria-label={t('邮箱地址')}
                />
              </div>
              <button type="submit" disabled={busy !== null} className="btn btn-primary h-12 w-full">
                {busy === 'send' ? <Loader2 size={17} className="animate-spin" /> : null}
                {t('获取验证码')}
              </button>
            </form>
          )}

          {providers && !providers.email && !hasOAuth && (
            <p className="text-center text-[12px] text-muted">{t('管理员尚未配置登录方式，请稍后再试。')}</p>
          )}
          <p className="text-center text-[11.5px] leading-relaxed text-muted">
            {t('首次验证的邮箱将自动创建账号。游客也可以不登录直接以昵称登上排行榜。')}
          </p>
        </div>
      ) : (
        <form
          className="mt-5 space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void handleVerify()
          }}
        >
          <input
            type="text"
            inputMode="numeric"
            pattern="\d{6}"
            maxLength={6}
            value={code}
            autoFocus
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 6)
              setCode(digits)
              setError(null)
              if (digits.length === 6) void handleVerify(digits)
            }}
            placeholder="· · · · · ·"
            className="field h-14 text-center text-[26px] font-extrabold tracking-[0.4em]"
            aria-label={t('6 位验证码')}
          />

          {devCode && (
            <button
              type="button"
              onClick={() => {
                setCode(devCode)
                void handleVerify(devCode)
              }}
              className="w-full rounded-2xl border border-dashed border-brand-blue/40 bg-brand-blue/8 px-3.5 py-2.5 text-left text-[12px] leading-relaxed text-ink-soft transition hover:bg-brand-blue/14"
            >
              <span className="font-bold text-brand-blue">{t('本地开发模式（未配置发信服务）')}</span>
              <br />
              {t('本次验证码：{p0}（点击直接填入并登录）', { p0: devCode })}
            </button>
          )}

          <button type="submit" disabled={busy !== null} className="btn btn-primary h-12 w-full">
            {busy === 'verify' ? <Loader2 size={17} className="animate-spin" /> : null}
            {t('登录 / 注册')}
          </button>

          <div className="flex items-center justify-between pt-1 text-[12.5px] font-semibold">
            <button
              type="button"
              onClick={() => {
                setStep('email')
                setError(null)
                setInfo(null)
                setCode('')
              }}
              className="inline-flex items-center gap-1 text-ink-soft hover:text-ink"
            >
              <ArrowLeft size={14} /> {t('更换邮箱')}
            </button>
            <button
              type="button"
              disabled={countdown > 0 || busy !== null}
              onClick={() => void handleSendCode()}
              className="text-brand-blue disabled:text-muted"
            >
              {countdown > 0 ? t('{p0} 秒后可重发', { p0: countdown }) : t('重新发送验证码')}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
