import { t } from '../i18n'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from '../i18n/router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, CalendarDays, Check, ChevronRight, Lock, Pencil, Sparkles, Star, Trophy } from 'lucide-react'
import { CHAPTERS, LEVELS, LEVELS_BY_CHAPTER, useLevelsVersion } from '../data/localized'
import { getDailyLevel } from '../data/presets'
import { CHAPTER_STYLES } from '../data/styles'
import { useAppStore } from '../store/useAppStore'
import { cn, dateKey, difficultyLabel } from '../utils/format'
import { Silhouette } from '../components/Silhouette'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { Stars, DifficultyDots } from '../components/Stars'
import { RingMotif } from '../components/RingMotif'
export function PlayPage({
  chapterId,
}: {
  chapterId?: string
} = {}) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const fixedChapter = chapterId && CHAPTERS.some((c) => c.id === chapterId) ? chapterId : null
  const param = params.get('chapter')
  // 章节优先走独立路径 /play/:chapterId，同时兼容旧的 ?chapter= 查询参数
  const selectedChapterId = fixedChapter ?? (CHAPTERS.some((c) => c.id === param) ? (param as string) : CHAPTERS[0].id)
  const chapter = CHAPTERS.find((c) => c.id === selectedChapterId)!
  const chapterLevels = LEVELS_BY_CHAPTER[selectedChapterId] ?? []
  const chapterStyle = CHAPTER_STYLES[selectedChapterId]
  const progress = useAppStore((s) => s.progress)
  const dailyRecords = useAppStore((s) => s.dailyRecords)
  const settings = useAppStore((s) => s.settings)
  const updateSettings = useAppStore((s) => s.updateSettings)
  // 关卡覆盖变化时刷新章节关卡剪影
  useLevelsVersion()
  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 2400)
    return () => window.clearTimeout(timer)
  }, [notice])
  const completedCount = useMemo(() => Object.values(progress).filter((p) => p.completed).length, [progress])
  const totalStars = useMemo(() => Object.values(progress).reduce((sum, p) => sum + (p.stars || 0), 0), [progress])
  const today = dateKey()
  const dailyLevel = getDailyLevel(today)
  const todayDone = dailyRecords[today]?.completed
  const chapterDone = chapterLevels.filter((l) => progress[l.id]?.completed).length
  const nextLevel = chapterLevels.find((l) => !progress[l.id]?.completed) ?? chapterLevels[0]
  return (
    <div className="pb-10">
      {/* Header */}
      <section className="container-page pt-10 sm:pt-14">
        <Breadcrumbs
          className="mb-5"
          items={[
            {
              name: t('首页'),
              to: '/',
            },
            {
              name: t('玩七巧板'),
              to: fixedChapter ? '/play' : undefined,
            },
            ...(fixedChapter
              ? [
                  {
                    name: chapter.title,
                  },
                ]
              : []),
          ]}
        />
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <span className="eyebrow">
              <span className="h-2 w-2 rounded-full bg-brand-blue" />
              {t('Play · 经典闯关')}{' '}
            </span>
            <h1 className="display mt-4 text-[42px] text-ink sm:text-[56px]">
              {t('玩七巧板，')} <br className="sm:hidden" />
              <span className="relative inline-block">
                {t('从第一块开始。')}{' '}
                <svg className="absolute -bottom-2 left-0 h-3 w-full" viewBox="0 0 300 12" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M3 8 C 60 2, 120 11, 180 5 S 260 3, 297 7" fill="none" stroke="#5B8DEF" strokeWidth="4" strokeLinecap="round" opacity="0.55" />
                </svg>
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-[16px] leading-relaxed text-ink-soft">
              {LEVELS.length} {t('道经过几何校验的关卡，分为 {p0} 个章节。每一关的剪影都真实可拼——先观察轮廓，再动手旋转、翻转与吸附，最后让七块板严丝合缝。', { p0: CHAPTERS.length })}{' '}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            <StatCard
              icon={<Trophy size={16} />}
              color="#5B8DEF"
              tint="#EAF0FD"
              value={`${completedCount}`}
              suffix={`/ ${LEVELS.length}`}
              label={t('已通关')}
            />
            <StatCard
              icon={<Star size={16} />}
              color="#E0A800"
              tint="#FCF6DF"
              value={`${totalStars}`}
              suffix={`/ ${LEVELS.length * 3}`}
              label={t('获得星星')}
            />
            <StatCard icon={<CalendarDays size={16} />} color="#EF8A4E" tint="#FDF0E8" value={todayDone ? t('已') : t('未')} suffix="" label={t('今日挑战')} />
          </div>
        </div>
      </section>

      {/* Chapter selector */}
      <section className="container-page mt-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-ink">{t('选择章节')}</h2>
            <p className="mt-1 text-sm text-muted">{t('{p0} 个主题，从几何启蒙到字母与餐具、创意挑战', { p0: CHAPTERS.length })}</p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-full border border-line bg-white px-4 py-2 text-[13px] font-semibold text-ink-soft shadow-soft">
            <button
              type="button"
              role="switch"
              aria-checked={settings.freePlay}
              onClick={() =>
                updateSettings({
                  freePlay: !settings.freePlay,
                })
              }
              className={cn('relative h-5 w-9 rounded-full transition-colors duration-200', settings.freePlay ? 'bg-ink' : 'bg-line-strong')}
            >
              <span
                className={cn(
                  'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all duration-200',
                  settings.freePlay ? 'left-[18px]' : 'left-0.5',
                )}
              />
            </button>
            {t('自由选关')}{' '}
          </label>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {CHAPTERS.map((c) => {
            const st = CHAPTER_STYLES[c.id]
            const levels = LEVELS_BY_CHAPTER[c.id] ?? []
            const done = levels.filter((l) => progress[l.id]?.completed).length
            const active = c.id === selectedChapterId
            return (
              <Link
                key={c.id}
                to={`/play/${c.id}`}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group relative overflow-hidden rounded-[24px] border bg-white p-4 text-left transition-all duration-300',
                  active ? 'border-ink shadow-lift' : 'border-line shadow-soft hover:-translate-y-1 hover:border-line-strong hover:shadow-lift',
                )}
              >
                <div
                  className="absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-70 transition-transform duration-500 group-hover:scale-125"
                  style={{
                    backgroundColor: st.tint,
                  }}
                />
                <div className="relative flex items-center justify-between">
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-2xl text-[13px] font-extrabold"
                    style={{
                      backgroundColor: st.tint,
                      color: st.color,
                    }}
                  >
                    {String(c.index).padStart(2, '0')}
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">{difficultyLabel(c.difficulty)}</span>
                </div>
                <h3 className="relative mt-4 text-[17px] font-extrabold tracking-[-0.01em] text-ink">{c.title}</h3>
                <p className="relative mt-1 line-clamp-1 text-xs text-muted">{c.subtitle}</p>
                <div className="relative mt-4 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-deep">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${(done / levels.length) * 100}%`,
                        backgroundColor: st.color,
                      }}
                    />
                  </div>
                  <span className="text-[11px] font-bold tabular-nums text-muted">
                    {done}/{levels.length}
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      </section>

      {/* Daily banner */}
      <section className="container-page mt-8">
        <div className="relative flex flex-col items-stretch gap-5 overflow-hidden rounded-[28px] bg-ink p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 opacity-25">
            <RingMotif className="h-full w-full" thickness={22} gap={6} />
          </div>
          <div className="relative flex items-center gap-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-white/95 p-2">
              <Silhouette pieces={dailyLevel.solution} mode="silhouette" padding={4} />
            </div>
            <div>
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-white/50">
                <CalendarDays size={13} /> {t('每日挑战')}{' '}
              </div>
              <h3 className="mt-1.5 text-xl font-extrabold tracking-[-0.02em]">
                {t('今日谜题 ·')} {dailyLevel.title}
              </h3>
              <p className="mt-1 text-sm text-white/55">
                {todayDone
                  ? t('今日已完成，最佳用时 {p0} 分 {p1} 秒', {
                      p0: Math.floor((dailyRecords[today]?.time ?? 0) / 60),
                      p1: (dailyRecords[today]?.time ?? 0) % 60,
                    })
                  : t('每天一道固定谜题，和所有人拼同一块剪影。')}
              </p>
            </div>
          </div>
          <Link to="/daily" className="btn btn-lg relative shrink-0 bg-white text-ink hover:bg-white/90">
            {todayDone ? t('查看挑战日历') : t('接受今日挑战')} <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      {/* Levels of selected chapter */}
      <section id="chapter-levels" className="container-page mt-14 scroll-mt-28">
        <div
          className="relative overflow-hidden rounded-[32px] border border-line p-6 sm:p-8"
          style={{
            backgroundColor: chapterStyle.tint,
          }}
        >
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <div
                className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em]"
                style={{
                  color: chapterStyle.color,
                }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: chapterStyle.color,
                  }}
                />
                Chapter {String(chapter.index).padStart(2, '0')} · {chapter.theme}
              </div>
              <h2 className="mt-3 text-[32px] font-extrabold tracking-[-0.03em] text-ink sm:text-[40px]">{chapter.title}</h2>
              <p className="mt-2 text-[16px] font-semibold text-ink-soft">{chapter.subtitle}</p>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-soft/80">{chapter.description}</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="rounded-2xl bg-white/75 px-4 py-3 backdrop-blur">
                <div className="flex items-center justify-between gap-8 text-xs font-semibold text-muted">
                  <span>{t('章节进度')}</span>
                  <span className="tabular-nums text-ink">
                    {chapterDone} / {chapterLevels.length}
                  </span>
                </div>
                <div className="mt-2 h-2 w-44 overflow-hidden rounded-full bg-white">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${(chapterDone / chapterLevels.length) * 100}%`,
                      backgroundColor: chapterStyle.color,
                    }}
                  />
                </div>
              </div>
              {nextLevel && (
                <button type="button" className="btn btn-primary" onClick={() => navigate(`/play/${nextLevel.id}`)}>
                  {chapterDone === 0 ? t('开始本章') : chapterDone === chapterLevels.length ? t('重新挑战') : t('继续挑战')} <ArrowRight size={16} />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
          {chapterLevels.map((level, idx) => {
            const p = progress[level.id]
            const prev = chapterLevels[idx - 1]
            const unlocked = settings.freePlay || idx === 0 || !!progress[prev.id]?.completed
            const done = !!p?.completed
            const card = (
              <div
                className={cn(
                  'group relative flex h-full flex-col overflow-hidden rounded-[24px] border bg-white p-2.5 text-left transition-all duration-300',
                  unlocked ? 'border-line shadow-soft hover:-translate-y-1 hover:border-line-strong hover:shadow-lift' : 'cursor-not-allowed border-line/70',
                )}
              >
                <div
                  className="relative flex aspect-[5/4] items-center justify-center overflow-hidden rounded-[18px]"
                  style={{
                    backgroundColor: unlocked ? chapterStyle.tint : '#F3F1EA',
                  }}
                >
                  <div className={cn('h-[86%] w-[86%] p-1 transition-transform duration-500', unlocked && 'group-hover:scale-[1.04]')}>
                    <Silhouette pieces={level.solution} mode="silhouette" padding={3} fill={unlocked ? '#20242E' : '#B9B7B0'} />
                  </div>
                  <span className="absolute left-2 top-2 rounded-full bg-white/85 px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-ink-soft backdrop-blur">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  {done ? (
                    <span className="absolute right-2 top-2 rounded-full bg-white/90 p-1.5 backdrop-blur" title={t('已完成')}>
                      <Stars value={p?.stars ?? 0} size={11} />
                    </span>
                  ) : !unlocked ? (
                    <span className="absolute inset-0 flex items-center justify-center bg-white/35 backdrop-blur-[1.5px]">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-muted shadow-soft">
                        <Lock size={15} />
                      </span>
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className={cn('text-[15px] font-bold leading-snug tracking-[-0.01em]', unlocked ? 'text-ink' : 'text-muted')}>{level.title}</h3>
                    {done && (
                      <span
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white"
                        style={{
                          backgroundColor: chapterStyle.color,
                        }}
                      >
                        <Check size={12} strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        style={{
                          color: unlocked ? chapterStyle.color : '#B9B7B0',
                        }}
                      >
                        <DifficultyDots level={level.difficulty} />
                      </span>
                      {difficultyLabel(level.difficulty)}
                    </span>
                    {done ? (
                      <span className="tabular-nums">
                        {p?.bestTime ? `${Math.floor(p.bestTime / 60)}:${String(p.bestTime % 60).padStart(2, '0')}` : t('已完成')}
                      </span>
                    ) : unlocked ? (
                      <span className="inline-flex items-center gap-0.5 font-semibold text-ink-soft transition-transform group-hover:translate-x-0.5">
                        {t('挑战')} <ChevronRight size={12} />
                      </span>
                    ) : (
                      <span>{t('未解锁')}</span>
                    )}
                  </div>
                </div>
              </div>
            )

            // 未解锁的关卡同样渲染为真实链接（便于抓取与直接访问），点击时拦截并提示
            return (
              <Link
                key={level.id}
                to={`/play/${level.id}`}
                className="block h-full w-full text-left"
                onClick={(e) => {
                  if (unlocked) return
                  e.preventDefault()
                  setNotice(
                    t('先完成上一关「{p0}」，即可解锁「{p1}」', {
                      p0: prev?.title ?? '',
                      p1: level.title,
                    }),
                  )
                }}
              >
                {card}
              </Link>
            )
          })}
        </div>
      </section>

      {/* Workshop CTA */}
      <section className="container-page mt-14">
        <div className="relative flex flex-col items-start justify-between gap-6 overflow-hidden rounded-[32px] border border-line bg-white p-7 shadow-soft sm:p-9 md:flex-row md:items-center">
          <div className="pointer-events-none absolute -bottom-20 -right-10 h-64 w-64 opacity-20">
            <RingMotif className="h-full w-full animate-spin-slow" thickness={20} gap={6} />
          </div>
          <div className="relative max-w-xl">
            <span className="chip bg-brand-purple/12 text-brand-purple">
              <Pencil size={12} /> {t('创作工坊')}{' '}
            </span>
            <h3 className="mt-4 text-[28px] font-extrabold tracking-[-0.03em] text-ink sm:text-[32px]">{t('拼完一关，不如自己出一题。')}</h3>
            <p className="mt-2.5 text-[15px] leading-relaxed text-ink-soft">
              {t('在自由创作画布上排列七块板，一键生成黑色剪影，把它发布成只属于你的谜题，邀请朋友来挑战。')}{' '}
            </p>
          </div>
          <Link to="/create" className="btn btn-primary btn-lg relative shrink-0">
            <Sparkles size={17} /> {t('进入创作工坊')}{' '}
          </Link>
        </div>
      </section>

      {/* Toast */}
      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{
              opacity: 0,
              y: 18,
              scale: 0.96,
            }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
            }}
            exit={{
              opacity: 0,
              y: 12,
              scale: 0.97,
            }}
            className="fixed bottom-6 left-1/2 z-[80] flex max-w-[90vw] -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white shadow-lift"
          >
            <Lock size={14} className="shrink-0 text-brand-yellow" />
            {notice}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
function StatCard({ icon, color, tint, value, suffix, label }: { icon: ReactNode; color: string; tint: string; value: string; suffix: string; label: string }) {
  return (
    <div className="rounded-[22px] border border-line bg-white px-4 py-4 shadow-soft">
      <span
        className="flex h-8 w-8 items-center justify-center rounded-xl"
        style={{
          backgroundColor: tint,
          color,
        }}
      >
        {icon}
      </span>
      <div className="mt-3 flex items-baseline gap-1">
        <span className="text-[22px] font-extrabold tabular-nums tracking-[-0.02em] text-ink">{value}</span>
        {suffix && <span className="text-[11px] font-semibold text-muted">{suffix}</span>}
      </div>
      <div className="mt-0.5 text-[11px] font-semibold text-muted">{label}</div>
    </div>
  )
}
