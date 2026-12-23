import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { CalendarDays, Menu, UserRound, X } from 'lucide-react'
import { Logo } from './Logo'
import { useAppStore } from '../store/useAppStore'
import { cn } from '../utils/format'

const NAV_ITEMS = [
  { to: '/play', label: '玩七巧板' },
  { to: '/create', label: '创作工坊' },
  { to: '/gallery', label: '作品图鉴' },
  { to: '/learn', label: '七巧课堂' },
]

export function Navbar() {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const nickname = useAppStore((s) => s.settings.nickname)

  useEffect(() => {
    setOpen(false)
  }, [location.pathname, location.search])

  return (
    <header className="sticky top-0 z-50 border-b border-line/70 bg-paper/85 backdrop-blur-xl">
      <div className="container-page flex h-[72px] items-center justify-between gap-4">
        <Logo />

        <nav className="hidden items-center gap-1 rounded-full border border-line/80 bg-white/60 p-1 lg:flex" aria-label="主导航">
          {NAV_ITEMS.map((item) => (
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
          <Link
            to="/daily"
            className="hidden h-10 items-center gap-2 rounded-full border border-line-strong bg-white px-4 text-[13px] font-semibold text-ink transition-all hover:-translate-y-0.5 hover:border-ink sm:inline-flex"
          >
            <CalendarDays size={15} className="text-brand-orange" />
            每日挑战
          </Link>
          <Link
            to="/profile"
            className="group flex h-10 items-center gap-2 rounded-full border border-line-strong bg-white pl-1.5 pr-3.5 transition-all hover:-translate-y-0.5 hover:border-ink"
            aria-label="个人中心"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-blue/15 text-[12px] font-extrabold text-brand-blue">
              {nickname.trim().slice(0, 1) || <UserRound size={14} />}
            </span>
            <span className="hidden max-w-24 truncate text-[13px] font-semibold text-ink md:inline">{nickname || '个人中心'}</span>
          </Link>
          <button
            type="button"
            className="btn-icon lg:hidden"
            aria-label={open ? '关闭菜单' : '打开菜单'}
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
            <nav className="container-page flex flex-col gap-1.5" aria-label="移动端导航">
              {NAV_ITEMS.map((item) => (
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
                  <CalendarDays size={17} className="text-brand-orange" /> 每日挑战
                </span>
                <span className="text-xs font-medium opacity-50">→</span>
              </NavLink>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
