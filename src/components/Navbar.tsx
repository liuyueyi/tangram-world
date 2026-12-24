import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from '../i18n/router'
import { useNavigate as useRawNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { CalendarDays, Languages, LogIn, LogOut, Menu, UserRound, X } from 'lucide-react'
import { Logo } from './Logo'
import { useAppStore } from '../store/useAppStore'
import { cn } from '../utils/format'
import { t } from '../i18n'
import { displayNickname } from '../i18n/content'
import { useLocale } from '../i18n/I18nProvider'
import { LOCALE_META, switchLocalePath } from '../i18n/locale'
import { useAuthStore } from '../store/useAuthStore'

export function Navbar() {
  const [open, setOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const userMenuRef = useRef<HTMLDivElement | null>(null)
  const authUser = useAuthStore((s) => s.user)
  const backendAvailable = useAuthStore((s) => s.backendAvailable)
  const openLoginModal = useAuthStore((s) => s.openLoginModal)
  const logoutAuth = useAuthStore((s) => s.logout)
  const location = useLocation()
  const navigate = useRawNavigate()
  const locale = useLocale()
  const nickname = useAppStore((s) => s.settings.nickname)
  const nextLocale = locale === 'zh' ? 'en' : 'zh'

  const navItems = [
    { to: '/play', label: t('玩七巧板') },
    { to: '/leaderboard', label: t('排行榜') },
    { to: '/create', label: t('创作工坊') },
    { to: '/gallery', label: t('作品图鉴') },
    { to: '/learn', label: t('七巧课堂') },
  ]

  useEffect(() => {
    setOpen(false)
    setUserMenuOpen(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    if (!userMenuOpen) return
    const onDocClick = (e: PointerEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setUserMenuOpen(false)
    }
    document.addEventListener('pointerdown', onDocClick)
    return () => document.removeEventListener('pointerdown', onDocClick)
  }, [userMenuOpen])

  const switchLanguage = () => {
    navigate(switchLocalePath(location.pathname, location.search, location.hash, nextLocale))
  }

  return (
    <header className="sticky top-0 z-50 border-b border-line/70 bg-paper/85 backdrop-blur-xl">
      <div className="container-page flex h-[72px] items-center justify-between gap-4">
        <Logo />

        <nav className="hidden items-center gap-1 rounded-full border border-line/80 bg-white/60 p-1 lg:flex" aria-label={t('主导航')}>
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'rounded-full px-4 py-2 text-[14px] font-semibold transition-all duration-200',
                  isActive ? 'bg-ink text-white shadow-sm' : 'text-ink-soft hover:bg-paper-deep hover:text-ink',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={switchLanguage}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line-strong bg-white px-3 text-[12.5px] font-bold text-ink transition-all hover:-translate-y-0.5 hover:border-ink"
            aria-label={t('切换语言')}
            title={t('切换语言')}
          >
            <Languages size={15} className="text-brand-blue" />
            <span>{LOCALE_META[nextLocale].short}</span>
          </button>
          <Link
            to="/daily"
            className="hidden h-10 items-center gap-2 rounded-full border border-line-strong bg-white px-4 text-[13px] font-semibold text-ink transition-all hover:-translate-y-0.5 hover:border-ink sm:inline-flex"
          >
            <CalendarDays size={15} className="text-brand-orange" />
            {t('每日挑战')}
          </Link>
          {authUser ? (
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                className="group flex h-10 items-center gap-2 rounded-full border border-line-strong bg-white pl-1.5 pr-3.5 transition-all hover:-translate-y-0.5 hover:border-ink"
                aria-label={t('账号菜单')}
                aria-expanded={userMenuOpen}
              >
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-extrabold text-white"
                  style={{ backgroundColor: authUser.avatarColor }}
                >
                  {authUser.nickname.slice(0, 1) || <UserRound size={14} />}
                </span>
                <span className="hidden max-w-24 truncate text-[13px] font-semibold text-ink md:inline">{authUser.nickname}</span>
              </button>
              {userMenuOpen && (
                <div className="absolute right-0 top-12 z-50 w-48 rounded-2xl border border-line bg-white p-1.5 shadow-lift">
                  <Link
                    to="/profile"
                    className="flex items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-semibold text-ink hover:bg-paper"
                  >
                    {t('个人中心')} <span className="text-xs text-muted">→</span>
                  </Link>
                  <Link
                    to="/leaderboard"
                    className="flex items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-semibold text-ink hover:bg-paper"
                  >
                    {t('排行榜')} <span className="text-xs text-muted">→</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false)
                      void logoutAuth()
                    }}
                    className="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-line px-3 py-2.5 text-left text-[13px] font-semibold text-[#C0392B] hover:bg-paper"
                  >
                    <LogOut size={14} /> {t('退出登录')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link
                to="/profile"
                className="group flex h-10 items-center gap-2 rounded-full border border-line-strong bg-white pl-1.5 pr-3.5 transition-all hover:-translate-y-0.5 hover:border-ink"
                aria-label={t('个人中心')}
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-blue/15 text-[12px] font-extrabold text-brand-blue">
                  {displayNickname(nickname).slice(0, 1) || <UserRound size={14} />}
                </span>
                <span className="hidden max-w-24 truncate text-[13px] font-semibold text-ink md:inline">{displayNickname(nickname)}</span>
              </Link>
              {backendAvailable && (
                <button
                  type="button"
                  onClick={() => openLoginModal(location.pathname)}
                  className="hidden h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-bold text-white transition-all hover:-translate-y-0.5 sm:inline-flex"
                >
                  <LogIn size={14} /> {t('登录')}
                </button>
              )}
            </>
          )}
          <button
            type="button"
            className="btn-icon lg:hidden"
            aria-label={open ? t('关闭菜单') : t('打开菜单')}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            className="absolute inset-x-0 top-[72px] z-50 border-b border-line bg-paper/98 px-4 pb-6 pt-3 shadow-lift backdrop-blur-xl lg:hidden"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.18 }}
          >
            <nav className="container-page flex flex-col gap-1.5" aria-label={t('移动端导航')}>
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center justify-between rounded-2xl px-4 py-3.5 text-[16px] font-bold transition-colors',
                      isActive ? 'bg-ink text-white' : 'text-ink hover:bg-white',
                    )
                  }
                >
                  {item.label}
                  <span className="text-xs font-medium opacity-50">→</span>
                </NavLink>
              ))}
              <NavLink
                to="/daily"
                className={({ isActive }) =>
                  cn(
                    'mt-1 flex items-center justify-between rounded-2xl px-4 py-3.5 text-[16px] font-bold transition-colors',
                    isActive ? 'bg-ink text-white' : 'text-ink hover:bg-white',
                  )
                }
              >
                <span className="inline-flex items-center gap-2">
                  <CalendarDays size={17} className="text-brand-orange" /> {t('每日挑战')}
                </span>
                <span className="text-xs font-medium opacity-50">→</span>
              </NavLink>
              {authUser ? (
                <div className="mt-2 flex items-center justify-between rounded-2xl bg-white px-4 py-3">
                  <span className="flex items-center gap-2 text-[14px] font-bold text-ink">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full text-xs text-white" style={{ backgroundColor: authUser.avatarColor }}>
                      {authUser.nickname.slice(0, 1)}
                    </span>
                    {authUser.nickname}
                  </span>
                  <button type="button" onClick={() => void logoutAuth()} className="text-xs font-semibold text-[#C0392B]">
                    {t('退出登录')}
                  </button>
                </div>
              ) : (
                backendAvailable && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      openLoginModal(location.pathname)
                    }}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-3.5 text-[15px] font-bold text-white"
                  >
                    <LogIn size={16} /> {t('登录 / 注册账号')}
                  </button>
                )
              )}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
