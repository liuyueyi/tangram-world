import { t } from '../i18n'
import { displayNickname } from '../i18n/content'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from '../i18n/router'
import {
  ArrowRight,
  Award,
  Bird,
  CalendarDays,
  Check,
  Clock,
  Compass,
  Grid3x3,
  Heart,
  Info,
  Library,
  Lock,
  LogIn,
  LogOut,
  Medal,
  Palette,
  Pencil,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Star,
  Timer,
  Trash2,
  TriangleAlert,
  Trophy,
  UserRound,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { CHAPTERS, LEVELS, LEVELS_BY_CHAPTER, getLevelById, useLevelsVersion } from '../data/localized'
import { OFFICIAL_WORKS } from '../data/presets'
import { useAppStore } from '../store/useAppStore'
import { computeAchievements, type Achievement } from '../utils/achievements'
import { getCachedSharedWork } from '../utils/share'
import { cn, dateKey, formatDateShort, formatTime } from '../utils/format'
import type { WorkRecord } from '../engine/types'
import { WorkCard } from '../components/WorkCard'
import { Silhouette } from '../components/Silhouette'
import { Stars } from '../components/Stars'
import { Modal } from '../components/Modal'
import { RingMotif } from '../components/RingMotif'
import { useAuthStore } from '../store/useAuthStore'
import { useEditorAccess } from '../data/editorAccess'
const TABS = [
  {
    id: 'works',
    label: '我的作品',
    icon: Pencil,
  },
  {
    id: 'favorites',
    label: '我的收藏',
    icon: Heart,
  },
  {
    id: 'records',
    label: '闯关记录',
    icon: Trophy,
  },
  {
    id: 'achievements',
    label: '成就系统',
    icon: Medal,
  },
  {
    id: 'settings',
    label: '设置',
    icon: Settings,
  },
] as const
type TabId = (typeof TABS)[number]['id']
const ACHIEVEMENT_ICONS = {
  sparkles: Sparkles,
  compass: Compass,
  bird: Bird,
  palette: Palette,
  calendar: CalendarDays,
  library: Library,
} as const
const ACHIEVEMENT_COLORS: Record<
  Achievement['icon'],
  {
    color: string
    tint: string
  }
> = {
  sparkles: {
    color: '#5B8DEF',
    tint: '#EAF0FD',
  },
  compass: {
    color: '#5DBB80',
    tint: '#E8F5EC',
  },
  bird: {
    color: '#EF8A4E',
    tint: '#FDF0E8',
  },
  palette: {
    color: '#EF8FB4',
    tint: '#FDEDF3',
  },
  calendar: {
    color: '#B18CE8',
    tint: '#F2ECFC',
  },
  library: {
    color: '#D9A81E',
    tint: '#FCF6DF',
  },
}
function prettyDate(dateStr: string): string {
  const parts = dateStr.split('-')
  if (parts.length !== 3) return dateStr
  return t('{p0} 月 {p1} 日', {
    p0: Number(parts[1]),
    p1: Number(parts[2]),
  })
}

/* ------------------------------------------------------------------ */
/* 小组件                                                              */
/* ------------------------------------------------------------------ */

function ToggleRow({
  checked,
  onChange,
  label,
  description,
  icon: Icon,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label: string
  description: string
  icon: typeof Volume2
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl bg-paper px-4 py-3.5">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-ink-soft shadow-soft">
          <Icon size={16} />
        </span>
        <div>
          <div className="text-[14px] font-bold text-ink">{label}</div>
          <div className="mt-0.5 text-xs leading-relaxed text-muted">{description}</div>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', checked ? 'bg-ink' : 'bg-line-strong')}
      >
        <span className={cn('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all duration-200', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
    </div>
  )
}
function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: typeof Heart
  title: string
  text: string
  action?: {
    label: string
    to: string
    icon: typeof Heart
  }
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[32px] border border-dashed border-line-strong bg-white/60 px-6 py-16 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-paper-deep text-ink-soft">
        <Icon size={24} />
      </span>
      <h3 className="mt-4 text-xl font-extrabold text-ink">{title}</h3>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">{text}</p>
      {action && (
        <Link to={action.to} className="btn btn-primary btn-sm mt-5">
          <action.icon size={14} /> {action.label}
        </Link>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 页面                                                                */
/* ------------------------------------------------------------------ */

export function ProfilePage() {
  // 关卡覆盖变化时刷新收藏等区域中的关卡剪影
  useLevelsVersion()
  const [params, setParams] = useSearchParams()
  const progress = useAppStore((s) => s.progress)
  const works = useAppStore((s) => s.works)
  const favorites = useAppStore((s) => s.favorites)
  const dailyRecords = useAppStore((s) => s.dailyRecords)
  const settings = useAppStore((s) => s.settings)
  const deleteWork = useAppStore((s) => s.deleteWork)
  const toggleFavorite = useAppStore((s) => s.toggleFavorite)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const resetProgress = useAppStore((s) => s.resetProgress)
  const authUser = useAuthStore((s) => s.user)
  const backendAvailable = useAuthStore((s) => s.backendAvailable)
  const openLoginModal = useAuthStore((s) => s.openLoginModal)
  const logoutAuth = useAuthStore((s) => s.logout)
  const updateAuthNickname = useAuthStore((s) => s.updateNickname)
  const editorAccess = useEditorAccess()
  const [accountNickname, setAccountNickname] = useState('')
  const [accountBusy, setAccountBusy] = useState(false)
  useEffect(() => {
    if (authUser) setAccountNickname(authUser.nickname)
  }, [authUser])
  const tabParam = params.get('tab')
  const activeTab: TabId = TABS.some((t) => t.id === tabParam) ? (tabParam as TabId) : 'works'
  const [toast, setToast] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<WorkRecord | null>(null)
  const [resetOpen, setResetOpen] = useState(false)
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2400)
    return () => window.clearTimeout(timer)
  }, [toast])
  const completedEntries = useMemo(() => Object.entries(progress).filter(([, p]) => p.completed), [progress])
  const completedCount = completedEntries.length
  const totalStars = completedEntries.reduce((sum, [, p]) => sum + p.stars, 0)
  const userWorks = useMemo(() => works.filter((w) => w.source === 'user'), [works])
  const dailyList = useMemo(
    () =>
      Object.values(dailyRecords)
        .filter((d) => d.completed)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [dailyRecords],
  )
  const nextLevel = useMemo(() => LEVELS.find((l) => !progress[l.id]?.completed) ?? LEVELS[0], [progress])
  const favoriteWorks = useMemo(() => {
    return favorites
      .map((id) => OFFICIAL_WORKS.find((w) => w.id === id) ?? works.find((w) => w.id === id) ?? getCachedSharedWork(id))
      .filter((w): w is WorkRecord => Boolean(w))
  }, [favorites, works])
  const recentCompleted = useMemo(() => {
    return [...completedEntries]
      .sort((a, b) => b[1].completedAt - a[1].completedAt)
      .slice(0, 6)
      .map(([id, p]) => ({
        level: getLevelById(id),
        progress: p,
      }))
      .filter(
        (
          item,
        ): item is {
          level: NonNullable<ReturnType<typeof getLevelById>>
          progress: (typeof completedEntries)[number][1]
        } => Boolean(item.level),
      )
  }, [completedEntries])
  const chapterStats = useMemo(() => {
    return CHAPTERS.map((chapter) => {
      const levels = LEVELS_BY_CHAPTER[chapter.id] ?? []
      const done = levels.filter((l) => progress[l.id]?.completed)
      const stars = done.reduce((sum, l) => sum + (progress[l.id]?.stars ?? 0), 0)
      return {
        chapter,
        total: levels.length,
        done: done.length,
        stars,
        maxStars: levels.length * 3,
      }
    })
  }, [progress])
  const achievements = useMemo(() => computeAchievements(progress, works, dailyRecords), [progress, works, dailyRecords])
  const unlockedCount = achievements.filter((a) => a.unlocked).length
  const counts: Record<TabId, number | null> = {
    works: userWorks.length,
    favorites: favoriteWorks.length,
    records: null,
    achievements: unlockedCount,
    settings: null,
  }
  function switchTab(id: TabId) {
    setParams(
      id === 'works'
        ? {}
        : {
            tab: id,
          },
      {
        replace: true,
      },
    )
  }
  function confirmDelete() {
    if (!pendingDelete) return
    const title = pendingDelete.title
    deleteWork(pendingDelete.id)
    setPendingDelete(null)
    setToast(
      t('已删除作品「{p0}」', {
        p0: title,
      }),
    )
  }
  function confirmReset() {
    resetProgress()
    setResetOpen(false)
    setToast(t('闯关进度与每日挑战记录已重置'))
  }
  return (
    <div className="pb-8">
      {/* Header */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-28 -top-32 h-[380px] w-[380px] opacity-45">
          <RingMotif className="h-full w-full animate-spin-slow" thickness={22} gap={7} />
        </div>
        <div className="container-page relative pt-10 sm:pt-14">
          <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex items-center gap-5">
              <div
                className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-[28px] text-[32px] font-extrabold text-white shadow-lift sm:h-24 sm:w-24"
                style={{ backgroundColor: authUser ? authUser.avatarColor : '#20242E' }}
              >
                {(authUser ? authUser.nickname : displayNickname(settings.nickname)).slice(0, 1) || <UserRound size={32} />}
                <span className="absolute -bottom-1.5 -right-1.5 flex h-8 w-8 items-center justify-center rounded-full border-4 border-paper bg-brand-yellow text-ink">
                  <Star size={13} fill="currentColor" />
                </span>
              </div>
              <div>
                <span className="eyebrow">
                  <span className="h-2 w-2 rounded-full bg-brand-blue" /> {t('My Space · 个人中心')}{' '}
                </span>
                <h1 className="mt-2.5 text-[34px] font-extrabold leading-tight tracking-[-0.03em] text-ink sm:text-[42px]">
                  {authUser ? authUser.nickname : displayNickname(settings.nickname)}
                </h1>
                <p className="mt-2 inline-flex flex-wrap items-center gap-2 text-[13px] font-medium text-muted">
                  <span className="rounded-full bg-white px-3 py-1 font-semibold text-ink-soft shadow-soft">
                    {authUser ? t('云端账号') : t('本地玩家')}
                  </span>
                  {authUser ? authUser.email || t('已连接排行榜账号') : t('进度保存在本机 · 登录后使用账号昵称上榜')}{' '}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {authUser ? (
                    <button
                      type="button"
                      onClick={() => void logoutAuth()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong bg-white px-3.5 text-[12.5px] font-semibold text-ink-soft transition hover:border-ink hover:text-ink"
                    >
                      <LogOut size={13} /> {t('退出登录')}
                    </button>
                  ) : (
                    backendAvailable && (
                      <button
                        type="button"
                        onClick={() => openLoginModal()}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[12.5px] font-bold text-white transition hover:-translate-y-0.5"
                      >
                        <LogIn size={13} /> {t('登录 / 注册账号')}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:w-[520px]">
              {[
                {
                  label: t('已通关'),
                  value: `${completedCount}`,
                  sub: `/ ${LEVELS.length}`,
                  color: '#5B8DEF',
                  icon: Trophy,
                },
                {
                  label: t('获得星星'),
                  value: `${totalStars}`,
                  sub: `/ ${LEVELS.length * 3}`,
                  color: '#D9A81E',
                  icon: Star,
                },
                {
                  label: t('我的作品'),
                  value: `${userWorks.length}`,
                  sub: t('个'),
                  color: '#EF8FB4',
                  icon: Pencil,
                },
                {
                  label: t('每日挑战'),
                  value: `${dailyList.length}`,
                  sub: t('次'),
                  color: '#B18CE8',
                  icon: CalendarDays,
                },
              ].map((s) => (
                <div key={s.label} className="rounded-[22px] border border-line bg-white px-4 py-3.5 shadow-soft">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                    <s.icon
                      size={12}
                      style={{
                        color: s.color,
                      }}
                    />{' '}
                    {s.label}
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="text-[24px] font-extrabold tabular-nums leading-none text-ink">{s.value}</span>
                    <span className="text-[11px] font-bold text-muted">{s.sub}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="sticky top-[72px] z-30 mt-8 border-y border-line/70 bg-paper/90 backdrop-blur-xl">
        <div className="container-page no-scrollbar flex items-center gap-1.5 overflow-x-auto py-2.5">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[13.5px] font-semibold transition-all',
                  isActive ? 'bg-ink text-white shadow-soft' : 'text-ink-soft hover:bg-white hover:text-ink',
                )}
              >
                <tab.icon size={15} />
                {t(tab.label)}
                {counts[tab.id] !== null && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10.5px] font-extrabold tabular-nums',
                      isActive ? 'bg-white/15 text-white' : 'bg-paper-deep text-muted',
                    )}
                  >
                    {counts[tab.id]}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div className="container-page mt-9">
        {/* ----------------------------- 我的作品 ----------------------------- */}
        {activeTab === 'works' && (
          <div>
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <h2 className="text-[26px] font-extrabold tracking-[-0.03em] text-ink sm:text-[30px]">{t('我的作品')}</h2>
                <p className="mt-1.5 text-[14px] text-ink-soft">
                  {t('共')} {userWorks.length} {t('件作品，保存在浏览器本地。你可以随时编辑它们，或发布成挑战题分享给朋友。')}{' '}
                </p>
              </div>
              <Link to="/create" className="btn btn-primary btn-sm self-start sm:self-auto">
                <Pencil size={14} /> {t('新建作品')}{' '}
              </Link>
            </div>

            {userWorks.length === 0 ? (
              <div className="mt-7">
                <EmptyState
                  icon={Pencil}
                  title={t('还没有自己的作品')}
                  text={t('去创作工坊拖动七块板，拼一个只属于你的图形。保存之后，它会出现在这里，也能发布成挑战题。')}
                  action={{
                    label: t('去创作工坊'),
                    to: '/create',
                    icon: Pencil,
                  }}
                />
              </div>
            ) : (
              <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
                {userWorks.map((work) => (
                  <div key={work.id} className="flex flex-col">
                    <WorkCard work={work} />
                    <div className="mt-2 flex items-center gap-2 px-1">
                      <Link to={`/create?work=${work.id}`} className="btn btn-soft btn-sm flex-1">
                        <Pencil size={13} /> {t('编辑')}{' '}
                      </Link>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(work)}
                        className="btn btn-soft btn-sm text-brand-orange hover:bg-brand-orange/10"
                        aria-label={t('删除作品 {p0}', {
                          p0: work.title,
                        })}
                      >
                        <Trash2 size={13} /> {t('删除')}{' '}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ----------------------------- 我的收藏 ----------------------------- */}
        {activeTab === 'favorites' && (
          <div>
            <div>
              <h2 className="text-[26px] font-extrabold tracking-[-0.03em] text-ink sm:text-[30px]">{t('我的收藏')}</h2>
              <p className="mt-1.5 text-[14px] text-ink-soft">{t('在作品详情页点击「收藏」，喜欢的图形就会留在这里，随时回来挑战。')} </p>
            </div>

            {favoriteWorks.length === 0 ? (
              <div className="mt-7">
                <EmptyState
                  icon={Heart}
                  title={t('还没有收藏任何作品')}
                  text={t('去作品图鉴逛逛，遇到喜欢的剪影就点一下收藏，它会出现在这里。')}
                  action={{
                    label: t('逛作品图鉴'),
                    to: '/gallery',
                    icon: Compass,
                  }}
                />
              </div>
            ) : (
              <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
                {favoriteWorks.map((work) => (
                  <div key={work.id} className="flex flex-col">
                    <WorkCard work={work} />
                    <div className="mt-2 px-1">
                      <button
                        type="button"
                        onClick={() => {
                          toggleFavorite(work.id)
                          setToast(
                            t('已取消收藏「{p0}」', {
                              p0: work.title,
                            }),
                          )
                        }}
                        className="btn btn-soft btn-sm w-full text-ink-soft"
                      >
                        <Heart size={13} /> {t('取消收藏')}{' '}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ----------------------------- 闯关记录 ----------------------------- */}
        {activeTab === 'records' && (
          <div className="space-y-6">
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
              {/* 总体进度 */}
              <div className="relative overflow-hidden rounded-[28px] bg-ink p-6 text-white shadow-soft sm:p-8">
                <div className="pointer-events-none absolute -right-16 -top-20 h-60 w-60 opacity-25">
                  <RingMotif className="h-full w-full animate-spin-slow" thickness={22} gap={6} />
                </div>
                <div className="relative">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
                    <Trophy size={13} className="text-brand-yellow" /> {t('闯关总进度')}{' '}
                  </span>
                  <div className="mt-4 flex items-end gap-2">
                    <span className="text-[56px] font-extrabold leading-none tracking-[-0.04em] tabular-nums">{completedCount}</span>
                    <span className="pb-1.5 text-[15px] font-bold text-white/50">
                      / {LEVELS.length} {t('关')}
                    </span>
                  </div>
                  <div className="mt-5 h-2.5 w-full overflow-hidden rounded-full bg-white/12">
                    <div
                      className="h-full rounded-full bg-brand-yellow transition-all duration-700"
                      style={{
                        width: `${(completedCount / LEVELS.length) * 100}%`,
                      }}
                    />
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs font-semibold text-white/60">
                    <span>
                      {t('已完成')} {Math.round((completedCount / LEVELS.length) * 100)}%
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Star size={13} className="text-brand-yellow" fill="currentColor" /> {totalStars} / {LEVELS.length * 3} {t('颗星')}{' '}
                    </span>
                  </div>
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <Link to={`/play/${nextLevel.id}`} className="btn bg-white text-ink hover:bg-white/90">
                      {completedCount === 0 ? t('开始第一关') : completedCount >= LEVELS.length ? t('重温经典关卡') : t('继续闯关')} <ArrowRight size={16} />
                    </Link>
                    <Link to="/play" className="btn border-white/20 bg-white/5 text-white hover:bg-white/10">
                      {t('查看关卡地图')}{' '}
                    </Link>
                  </div>
                </div>
              </div>

              {/* 每日挑战 */}
              <div className="rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-7">
                <div className="flex items-center justify-between">
                  <h3 className="inline-flex items-center gap-2 text-[16px] font-extrabold text-ink">
                    <CalendarDays size={17} className="text-brand-purple" /> {t('每日挑战记录')}{' '}
                  </h3>
                  <Link to="/daily" className="link-underline text-[13px]">
                    {t('挑战日历')} <ArrowRight size={13} />
                  </Link>
                </div>
                {dailyList.length === 0 ? (
                  <div className="mt-5 rounded-2xl border border-dashed border-line-strong bg-paper px-5 py-8 text-center">
                    <p className="text-[13.5px] font-semibold text-ink-soft">{t('还没有完成过每日挑战')}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{t('每天 0 点更新一道谜题，坚持 7 天可解锁「挑战达人」成就。')}</p>
                  </div>
                ) : (
                  <ul className="mt-4 divide-y divide-line">
                    {dailyList.slice(0, 5).map((record) => {
                      const level = getLevelById(record.levelId)
                      return (
                        <li key={record.date} className="flex items-center justify-between gap-3 py-3 first:pt-1">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-purple/12 text-brand-purple">
                              <Check size={15} strokeWidth={2.6} />
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-[13.5px] font-bold text-ink">
                                {level?.title ?? t('每日谜题')}
                                {record.date === dateKey() && (
                                  <span className="ml-2 rounded-full bg-brand-orange/12 px-2 py-0.5 text-[10.5px] font-extrabold text-brand-orange">
                                    {t('今天')}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-[11.5px] text-muted">
                                {prettyDate(record.date)} {t('· 用时')} {formatTime(record.time)}
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2.5">
                            <Stars value={record.stars} size={13} />
                            <Link
                              to={`/daily?play=${record.date}`}
                              className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[11.5px] font-bold text-ink-soft transition-colors hover:border-ink hover:text-ink"
                            >
                              <RotateCcw size={11} /> {t('重新挑战')}
                            </Link>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
                {dailyList.length > 5 && (
                  <p className="mt-3 text-[11.5px] font-semibold text-muted">
                    {t('共完成')} {dailyList.length} {t('次每日挑战')}
                  </p>
                )}
              </div>
            </div>

            {/* 章节进度 */}
            <div className="rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-7">
              <h3 className="text-[16px] font-extrabold text-ink">{t('章节进度')}</h3>
              <div className="mt-5 grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                {chapterStats.map(({ chapter, total, done, stars, maxStars }) => (
                  <Link
                    key={chapter.id}
                    to={`/play/${chapter.id}`}
                    className="group rounded-[22px] border border-line bg-paper/60 p-4 transition-all hover:-translate-y-0.5 hover:border-line-strong hover:bg-white hover:shadow-soft"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor: chapter.color,
                          }}
                        />
                        <span className="text-[14px] font-extrabold text-ink">{chapter.title}</span>
                      </div>
                      <span className="text-[12px] font-bold tabular-nums text-ink-soft">
                        {done}
                        <span className="text-muted"> / {total}</span>
                      </span>
                    </div>
                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-paper-deep">
                      <div
                        className="h-full rounded-full transition-all duration-700"
                        style={{
                          width: `${(done / total) * 100}%`,
                          backgroundColor: chapter.color,
                        }}
                      />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between text-[11.5px] font-semibold text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Star size={11} className="text-brand-yellow" fill="#F4CF4B" /> {stars} / {maxStars}
                      </span>
                      <span className="inline-flex items-center gap-0.5 transition-transform group-hover:translate-x-0.5">
                        {done === total ? t('全部通关') : done === 0 ? t('还没开始') : t('继续')} <ArrowRight size={12} />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            {/* 最近通关 */}
            <div className="rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-7">
              <h3 className="text-[16px] font-extrabold text-ink">{t('最近通关')}</h3>
              {recentCompleted.length === 0 ? (
                <div className="mt-4 flex flex-col items-center rounded-2xl border border-dashed border-line-strong bg-paper px-5 py-9 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-ink-soft shadow-soft">
                    <Trophy size={20} />
                  </span>
                  <p className="mt-3 text-[13.5px] font-semibold text-ink-soft">{t('还没有通关记录')}</p>
                  <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">{t('完成任意一关后，这里会记录你的星星、最佳用时与最佳步数。')}</p>
                  <Link to="/play" className="btn btn-primary btn-sm mt-4">
                    {t('去选一关')} <ArrowRight size={14} />
                  </Link>
                </div>
              ) : (
                <ul className="mt-4 divide-y divide-line">
                  {recentCompleted.map(({ level, progress: p }) => {
                    const chapter = CHAPTERS.find((c) => c.id === level.chapterId)
                    return (
                      <li key={level.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-0">
                        <div className="flex min-w-0 items-center gap-3.5">
                          <span
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[16px] p-1.5"
                            style={{
                              backgroundColor: chapter?.tint ?? '#F3F1EA',
                            }}
                          >
                            <Silhouette pieces={level.solution} mode="silhouette" padding={6} />
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-[14.5px] font-bold text-ink">{level.title}</span>
                              <span className="rounded-full bg-paper-deep px-2 py-0.5 text-[10.5px] font-bold text-muted">{chapter?.title ?? t('关卡')}</span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] font-medium text-muted">
                              <span className="inline-flex items-center gap-1">
                                <Clock size={11} /> {t('最佳')} {formatTime(p.bestTime)}
                              </span>
                              <span>
                                {p.bestMoves} {t('步')}
                              </span>
                              <span>
                                {p.hintsUsed === 0
                                  ? t('独立完成')
                                  : t('用了 {p0} 次提示', {
                                      p0: p.hintsUsed,
                                    })}
                              </span>
                              <span>{formatDateShort(p.completedAt)}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <Stars value={p.stars} size={15} />
                          <Link to={`/play/${level.id}`} className="btn btn-soft btn-sm">
                            <RotateCcw size={13} /> {t('再玩一次')}{' '}
                          </Link>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* ----------------------------- 成就系统 ----------------------------- */}
        {activeTab === 'achievements' && (
          <div>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h2 className="text-[26px] font-extrabold tracking-[-0.03em] text-ink sm:text-[30px]">{t('成就系统')}</h2>
                <p className="mt-1.5 text-[14px] text-ink-soft">
                  {t('每一枚徽章，都记录着你在七巧世界里走过的一小步。已解锁')} {unlockedCount} / {achievements.length} {t('枚。')}{' '}
                </p>
              </div>
              <div className="flex items-center gap-3 rounded-full border border-line bg-white px-4 py-2 shadow-soft">
                <Award size={16} className="text-brand-yellow" />
                <span className="text-[13px] font-bold text-ink">
                  {unlockedCount === achievements.length
                    ? t('全部解锁，太厉害了！')
                    : t('还差 {p0} 枚', {
                        p0: achievements.length - unlockedCount,
                      })}
                </span>
              </div>
            </div>

            <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {achievements.map((a) => {
                const palette = ACHIEVEMENT_COLORS[a.icon]
                const Icon = ACHIEVEMENT_ICONS[a.icon]
                const pct = Math.min(100, Math.round((a.progress / a.target) * 100))
                return (
                  <article
                    key={a.id}
                    className={cn(
                      'relative flex flex-col overflow-hidden rounded-[28px] border bg-white p-6 shadow-soft transition-all',
                      a.unlocked ? 'border-line' : 'border-line/80',
                    )}
                  >
                    {a.unlocked && (
                      <span className="absolute right-5 top-5 inline-flex items-center gap-1 rounded-full bg-brand-green/12 px-2.5 py-1 text-[10.5px] font-extrabold text-brand-green">
                        <Check size={11} strokeWidth={3} /> {t('已解锁')}{' '}
                      </span>
                    )}
                    <span
                      className={cn('flex h-14 w-14 items-center justify-center rounded-[20px] transition-all', !a.unlocked && 'grayscale-[0.35] opacity-80')}
                      style={{
                        backgroundColor: palette.tint,
                        color: palette.color,
                      }}
                    >
                      {a.unlocked ? <Icon size={24} /> : <Lock size={20} />}
                    </span>
                    <h3 className="mt-4 text-[18px] font-extrabold tracking-[-0.02em] text-ink">{a.title}</h3>
                    <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">{a.description}</p>
                    <div className="mt-5">
                      <div className="flex items-center justify-between text-[11.5px] font-bold">
                        <span
                          style={{
                            color: a.unlocked ? palette.color : '#8A8F9C',
                          }}
                        >
                          {a.unlocked ? t('已完成') : t('进行中')}
                        </span>
                        <span className="tabular-nums text-muted">
                          {a.progress} / {a.target} {a.unit}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-paper-deep">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: a.unlocked ? palette.color : `${palette.color}99`,
                          }}
                        />
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>

            <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-[26px] border border-line bg-white p-5 shadow-soft sm:flex-row sm:items-center sm:p-6">
              <div className="flex items-start gap-3">
                <Info size={18} className="mt-0.5 shrink-0 text-brand-blue" />
                <p className="text-[13px] leading-relaxed text-ink-soft">
                  {t('成就进度会自动更新：完成关卡、发布作品、完成每日挑战都会推进对应的徽章。每道题少用提示，还能拿到更多星星。')}{' '}
                </p>
              </div>
              <Link to="/play" className="btn btn-primary btn-sm shrink-0">
                {t('去闯关')} <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        )}

        {/* ----------------------------- 设置 ----------------------------- */}
        {activeTab === 'settings' && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <div className="space-y-5">
              {/* 云端账号 */}
              <section className="rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-7">
                <div className="flex items-center justify-between">
                  <h3 className="text-[17px] font-extrabold tracking-[-0.01em] text-ink">{t('账号与排行榜')}</h3>
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[11px] font-bold',
                      authUser ? 'bg-brand-green/15 text-[#2E7D52]' : 'bg-paper-deep text-muted',
                    )}
                  >
                    {authUser ? t('已登录') : t('未登录')}
                  </span>
                </div>
                {authUser ? (
                  <div className="mt-4 space-y-3">
                    <p className="text-[12.5px] text-ink-soft">
                      {t('绑定邮箱')}{authUser.email ? `：${authUser.email}` : t('：第三方账号')}
                    </p>
                    <div>
                      <label className="text-[12px] font-bold text-ink-soft">{t('排行榜昵称')}</label>
                      <div className="mt-1.5 flex items-center gap-2">
                        <input
                          value={accountNickname}
                          onChange={(e) => setAccountNickname(e.target.value.slice(0, 14))}
                          maxLength={14}
                          className="field h-10"
                          aria-label={t('排行榜昵称')}
                        />
                        <button
                          type="button"
                          disabled={accountBusy || !accountNickname.trim() || accountNickname.trim() === authUser.nickname}
                          onClick={async () => {
                            setAccountBusy(true)
                            try {
                              await updateAuthNickname(accountNickname.trim())
                              setToast(t('昵称已更新，排行榜同步刷新'))
                            } catch (err) {
                              setToast(err instanceof Error ? err.message : t('修改失败，请稍后重试'))
                            } finally {
                              setAccountBusy(false)
                            }
                          }}
                          className="btn btn-primary h-10 shrink-0 px-4 text-[12.5px]"
                        >
                          {t('保存')}
                        </button>
                      </div>
                    </div>
                    <p className="text-[12px] leading-relaxed text-muted">{t('修改后你在排行榜上的历史成绩昵称也会一并更新。闯关进度与本地作品仍保存在当前浏览器。')}</p>
                  </div>
                ) : (
                  <div className="mt-3">
                    <p className="text-[13px] leading-relaxed text-muted">
                      {t('登录后可用专属昵称登上各关卡排行榜；游客上榜的成绩在你登录后也会自动合并到账号名下。')}
                    </p>
                    {backendAvailable && (
                      <button type="button" onClick={() => openLoginModal()} className="btn btn-primary btn-sm mt-4">
                        <LogIn size={14} /> {t('立即登录 / 注册')}
                      </button>
                    )}
                  </div>
                )}
              </section>

              {/* 个人资料 */}
              <section className="rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-7">
                <h3 className="text-[17px] font-extrabold tracking-[-0.01em] text-ink">{t('个人资料')}</h3>
                <p className="mt-1 text-[13px] text-muted">{t('昵称会显示在你发布的作品上。')}</p>
                <label className="mt-4 block">
                  <span className="text-[12px] font-bold text-ink-soft">{t('昵称')}</span>
                  <div className="mt-2 flex items-center gap-2.5">
                    <input
                      value={settings.nickname}
                      onChange={(e) =>
                        updateSettings({
                          nickname: e.target.value.slice(0, 12),
                        })
                      }
                      maxLength={12}
                      placeholder={t('小小拼图家')}
                      className="field"
                      aria-label={t('昵称')}
                    />
                    <span className="shrink-0 rounded-full bg-paper-deep px-3 py-1.5 text-[11.5px] font-bold tabular-nums text-muted">
                      {settings.nickname.length} / 12
                    </span>
                  </div>
                </label>
                <div className="mt-3 flex items-center gap-2 text-[12px] text-muted">
                  <UserRound size={13} />
                  {settings.nickname.trim()
                    ? t('作品署名将显示为「{p0}」', {
                        p0: settings.nickname.trim(),
                      })
                    : t('留空时使用默认署名「小小拼图家」')}
                </div>
              </section>

              {/* 游戏体验 */}
              <section className="rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-7">
                <h3 className="text-[17px] font-extrabold tracking-[-0.01em] text-ink">{t('游戏体验')}</h3>
                <p className="mt-1 text-[13px] text-muted">{t('调整拼图时的音效、计时与辅助显示。')}</p>
                <div className="mt-4 space-y-2.5">
                  <ToggleRow
                    checked={settings.sound}
                    onChange={(v) =>
                      updateSettings({
                        sound: v,
                      })
                    }
                    label={t('音效')}
                    description={t('选中、旋转、吸附与完成时播放轻量提示音。')}
                    icon={settings.sound ? Volume2 : VolumeX}
                  />
                  <ToggleRow
                    checked={settings.showTimer}
                    onChange={(v) =>
                      updateSettings({
                        showTimer: v,
                      })
                    }
                    label={t('显示计时器')}
                    description={t('在闯关页面顶部显示用时。关闭后仍会记录成绩。')}
                    icon={Timer}
                  />
                  <ToggleRow
                    checked={settings.showGrid}
                    onChange={(v) =>
                      updateSettings({
                        showGrid: v,
                      })
                    }
                    label={t('默认显示网格')}
                    description={t('进入关卡时默认打开拼装画布的参考网格。')}
                    icon={Grid3x3}
                  />
                  <ToggleRow
                    checked={settings.freePlay}
                    onChange={(v) =>
                      updateSettings({
                        freePlay: v,
                      })
                    }
                    label={t('自由选关')}
                    description={t('不按顺序解锁，直接挑战任意一关。')}
                    icon={Play}
                  />
                </div>
              </section>
            </div>

            <div className="space-y-5">
              {/* 本地数据 */}
              <section className="rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-7">
                <h3 className="text-[17px] font-extrabold tracking-[-0.01em] text-ink">{t('本地数据')}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">
                  {authUser ? t('闯关进度、作品、收藏与设置仍保存在当前浏览器本地；排行榜成绩和你的昵称保存在云端数据库。') : t('闯关进度、作品、收藏与设置保存在当前浏览器本地；只有你主动提交排行榜成绩时，相关成绩与昵称才会上传到云端。')}{' '}
                </p>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  {[
                    {
                      label: t('闯关记录'),
                      value: `${completedCount} / ${LEVELS.length}`,
                    },
                    {
                      label: t('我的作品'),
                      value: t('{p0} 个', {
                        p0: userWorks.length,
                      }),
                    },
                    {
                      label: t('我的收藏'),
                      value: t('{p0} 个', {
                        p0: favoriteWorks.length,
                      }),
                    },
                    {
                      label: t('每日挑战'),
                      value: t('{p0} 次', {
                        p0: dailyList.length,
                      }),
                    },
                  ].map((item) => (
                    <div key={item.label} className="rounded-2xl bg-paper px-4 py-3.5">
                      <div className="text-[11px] font-semibold text-muted">{item.label}</div>
                      <div className="mt-1 text-[18px] font-extrabold tabular-nums text-ink">{item.value}</div>
                    </div>
                  ))}
                </div>
                <p className="mt-4 flex items-start gap-2 text-[12px] leading-relaxed text-muted">
                  <Info size={14} className="mt-0.5 shrink-0" />
                  {t('清除浏览器数据或更换设备后，进度不会同步。已发布的作品可以通过挑战链接分享给朋友。')}{' '}
                </p>
              </section>

              {/* 关卡编辑（仅本地开发或白名单账号可见） */}
              {editorAccess.allowed && (
                <section className="rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-7">
                  <h3 className="inline-flex items-center gap-2 text-[17px] font-extrabold tracking-[-0.01em] text-ink">
                    <Pencil size={16} className="text-brand-blue" /> {t('关卡编辑')}
                  </h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
                    {t('像创作工坊一样直接拖拽、旋转、翻转七块板来调整关卡剪影，并修改标题、描述与难度。修改保存在当前浏览器，可导出覆盖 JSON 写回仓库后永久生效。')}
                  </p>
                  <Link to="/editor" className="btn btn-outline btn-sm mt-4">
                    <Pencil size={14} /> {t('打开关卡编辑')}
                  </Link>
                </section>
              )}

              {/* 重置进度 */}
              <section className="rounded-[28px] border border-brand-orange/25 bg-brand-orange/6 p-6 sm:p-7">
                <h3 className="inline-flex items-center gap-2 text-[17px] font-extrabold tracking-[-0.01em] text-ink">
                  <TriangleAlert size={17} className="text-brand-orange" /> {t('重置闯关进度')}{' '}
                </h3>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
                  {t('清空全部关卡的完成记录、星星与每日挑战记录，重新从第 1 关开始。你的作品、收藏和设置不会被删除。')}{' '}
                </p>
                <button
                  type="button"
                  onClick={() => setResetOpen(true)}
                  disabled={completedCount === 0 && dailyList.length === 0}
                  className="btn btn-outline btn-sm mt-4 border-brand-orange/40 text-brand-orange hover:border-brand-orange"
                >
                  <RotateCcw size={14} /> {t('重置闯关进度')}{' '}
                </button>
                {completedCount === 0 && dailyList.length === 0 && (
                  <p className="mt-2 text-[12px] font-semibold text-muted">{t('目前还没有闯关记录，无需重置。')}</p>
                )}
              </section>

              <div className="rounded-[28px] border border-line bg-white px-6 py-5 text-[12px] leading-relaxed text-muted shadow-soft">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink-soft">{t('七巧世界 Tangram World')}</span>
                  <span className="rounded-full bg-paper-deep px-2.5 py-0.5 font-bold">{t('本地版 v1.0')}</span>
                </div>
                <p className="mt-2">{t('七块板，拼出无限可能。玩、创、看、学，都在这里发生。')}</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 删除作品确认 */}
      <Modal open={Boolean(pendingDelete)} onClose={() => setPendingDelete(null)} className="max-w-sm text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-orange/12 text-brand-orange">
          <Trash2 size={22} />
        </span>
        <h2 className="mt-4 text-[22px] font-extrabold tracking-[-0.02em] text-ink">{t('删除这个作品？')}</h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">
          「{pendingDelete?.title}
          {t('」将从你的作品集中移除，收藏记录也会一并删除。此操作无法撤销。')}{' '}
        </p>
        <div className="mt-6 flex gap-2.5">
          <button type="button" className="btn btn-outline flex-1" onClick={() => setPendingDelete(null)}>
            {t('再想想')}{' '}
          </button>
          <button type="button" className="btn flex-1 bg-brand-orange text-white hover:bg-[#e0783b]" onClick={confirmDelete}>
            {t('确认删除')}{' '}
          </button>
        </div>
      </Modal>

      {/* 重置进度确认 */}
      <Modal open={resetOpen} onClose={() => setResetOpen(false)} className="max-w-sm text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-orange/12 text-brand-orange">
          <TriangleAlert size={24} />
        </span>
        <h2 className="mt-4 text-[22px] font-extrabold tracking-[-0.02em] text-ink">{t('重置全部闯关进度？')}</h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">
          {t('已完成')} {completedCount} {t('关、共')} {totalStars} {t('颗星，以及')} {dailyList.length}{' '}
          {t('次每日挑战记录将被清空。作品、收藏与设置会保留。')}{' '}
        </p>
        <div className="mt-6 flex gap-2.5">
          <button type="button" className="btn btn-outline flex-1" onClick={() => setResetOpen(false)}>
            {t('取消')}{' '}
          </button>
          <button type="button" className="btn flex-1 bg-brand-orange text-white hover:bg-[#e0783b]" onClick={confirmReset}>
            {t('确认重置')}{' '}
          </button>
        </div>
      </Modal>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-7 left-1/2 z-[120] -translate-x-1/2 rounded-full bg-ink px-5 py-3 text-[13.5px] font-semibold text-white shadow-lift"
        >
          {toast}
        </div>
      )}
    </div>
  )
}
