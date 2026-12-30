import { t } from '../i18n'
import { getActiveLocale } from '../i18n'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from '../i18n/router'
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react'
import { GameScreen } from '../components/game/GameScreen'
import { Silhouette } from '../components/Silhouette'
import { Stars } from '../components/Stars'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { RingMotif } from '../components/RingMotif'
import { getDailyLevel } from '../data/presets'
import { getLevelById, useLevelsVersion } from '../data/localized'
import { useAppStore } from '../store/useAppStore'
import { cn, dateKey, formatDateCN, formatTime } from '../utils/format'

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const WEEKDAYS_ZH = ['一', '二', '三', '四', '五', '六', '日']

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = parseDateKey(value)
  return dateKey(d) === value
}

function formatMonth(year: number, month: number): string {
  return getActiveLocale() === 'en' ? `${MONTHS_EN[month - 1]} ${year}` : `${year} 年 ${month} 月`
}

function formatCompletedAt(timestamp: number): string {
  const d = new Date(timestamp)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${dateKey(d)} ${hh}:${mm}`
}

/** 最长连续完成天数 */
function longestStreak(dates: string[]): number {
  const set = new Set(dates)
  let best = 0
  for (const key of dates) {
    const d = parseDateKey(key)
    if (set.has(dateKey(addDays(d, -1)))) continue
    let run = 0
    let cursor = d
    while (set.has(dateKey(cursor))) {
      run++
      cursor = addDays(cursor, 1)
    }
    if (run > best) best = run
  }
  return best
}

function currentStreak(dates: string[], today: string): number {
  const set = new Set(dates)
  let cursor = set.has(today) ? new Date() : addDays(new Date(), -1)
  let run = 0
  while (set.has(dateKey(cursor))) {
    run++
    cursor = addDays(cursor, -1)
  }
  return run
}

export function DailyPage() {
  const [params] = useSearchParams()
  const version = useLevelsVersion()
  const dailyRecords = useAppStore((s) => s.dailyRecords)
  const today = dateKey()
  const playParam = params.get('play')
  const playDate = playParam && isDateKey(playParam) && playParam <= today ? playParam : null

  // 进入某一天的挑战：复用 GameScreen，日期决定谜题与成绩归属
  if (playDate) {
    const level = getDailyLevel(playDate)
    return (
      <GameScreen
        key={`daily-${playDate}:${version}`}
        mode="daily"
        level={level}
        dailyDate={playDate}
        backTo="/daily"
        crumbs={[
          { name: t('首页'), to: '/' },
          { name: t('每日挑战'), to: '/daily' },
        ]}
      />
    )
  }

  return <DailyHub dailyRecords={dailyRecords} today={today} />
}

function DailyHub({
  dailyRecords,
  today,
}: {
  dailyRecords: ReturnType<typeof useAppStore.getState>['dailyRecords']
  today: string
}) {
  // 关卡覆盖变化时刷新每日谜题剪影与标题
  useLevelsVersion()
  const todayDate = parseDateKey(today)
  const [viewYear, setViewYear] = useState(todayDate.getFullYear())
  const [viewMonth, setViewMonth] = useState(todayDate.getMonth() + 1)
  const [selectedDate, setSelectedDate] = useState(today)

  const completedDates = useMemo(
    () => Object.values(dailyRecords).filter((r) => r.completed).map((r) => r.date).sort(),
    [dailyRecords],
  )
  const completedList = useMemo(
    () => [...completedDates].reverse().map((date) => dailyRecords[date]).filter((r) => r?.completed),
    [completedDates, dailyRecords],
  )
  const bestTime = useMemo(
    () => (completedList.length ? Math.min(...completedList.map((r) => r.time)) : null),
    [completedList],
  )
  const totalStars = useMemo(
    () => completedList.reduce((sum, r) => sum + (r.stars || 0), 0),
    [completedList],
  )
  const streak = useMemo(() => currentStreak(completedDates, today), [completedDates, today])
  const maxStreak = useMemo(() => longestStreak(completedDates), [completedDates])

  const todayLevel = getDailyLevel(today)
  const todayTitle = getLevelById(todayLevel.id)?.title ?? todayLevel.title
  const todayRecord = dailyRecords[today]
  const todayDone = Boolean(todayRecord?.completed)

  // 月历网格（周一开头）
  const firstWeekday = (new Date(viewYear, viewMonth - 1, 1).getDay() + 6) % 7
  const daysInMonth = new Date(viewYear, viewMonth, 0).getDate()
  const cells: (string | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) =>
      dateKey(new Date(viewYear, viewMonth - 1, i + 1)),
    ),
  ]
  const weekdays = getActiveLocale() === 'en' ? WEEKDAYS_EN : WEEKDAYS_ZH
  const canGoNext = viewYear < todayDate.getFullYear() || (viewYear === todayDate.getFullYear() && viewMonth < todayDate.getMonth() + 1)

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth - 1 + delta, 1)
    setViewYear(d.getFullYear())
    setViewMonth(d.getMonth() + 1)
  }

  const selectedLevel = getDailyLevel(selectedDate)
  const selectedTitle = getLevelById(selectedLevel.id)?.title ?? selectedLevel.title
  const selectedRecord = dailyRecords[selectedDate]
  const selectedDone = Boolean(selectedRecord?.completed)
  const selectedIsToday = selectedDate === today
  const selectedIsFuture = selectedDate > today

  return (
    <div className="pb-16">
      <section className="container-page pt-10 sm:pt-14">
        <Breadcrumbs
          className="mb-5"
          items={[
            { name: t('首页'), to: '/' },
            { name: t('每日挑战') },
          ]}
        />
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <span className="eyebrow">
              <span className="h-2 w-2 rounded-full bg-brand-orange" />
              {t('Daily · 每日一题')}{' '}
            </span>
            <h1 className="display mt-4 text-[40px] text-ink sm:text-[54px]">
              {t('每日挑战，')} <br className="sm:hidden" />
              <span className="relative inline-block">
                {t('记录每一天。')}{' '}
                <svg className="absolute -bottom-2 left-0 h-3 w-full" viewBox="0 0 300 12" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M2 8 Q 75 1 150 7 T 298 5" stroke="#EF8A4E" strokeWidth="5" strokeLinecap="round" fill="none" />
                </svg>
              </span>
            </h1>
            <p className="mt-5 text-[15px] leading-relaxed text-ink-soft">
              {t('每天一道固定谜题，所有人面对同一块剪影。这里能看到你哪几天挑战成功、用时与星级，也可以随时重新挑战任意一天。')}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-2">
            <StatCard icon={Check} label={t('已完成')} value={String(completedList.length)} tint="#E8F5EC" color="#5DBB80" />
            <StatCard icon={Flame} label={t('当前连续')} value={`${streak} ${t('天')}`} tint="#FDF0E8" color="#EF8A4E" />
            <StatCard icon={Trophy} label={t('最佳用时')} value={bestTime === null ? '—' : formatTime(bestTime)} tint="#EAF0FD" color="#5B8DEF" />
            <StatCard icon={Sparkles} label={t('最长连续')} value={`${maxStreak} ${t('天')}`} tint="#F2ECFC" color="#B18CE8" />
          </div>
        </div>
      </section>

      {/* 今日谜题卡片 */}
      <section className="container-page mt-10">
        <div className="relative overflow-hidden rounded-[32px] bg-ink px-6 py-7 text-white sm:px-9 sm:py-9">
          <div className="pointer-events-none absolute -right-20 -top-28 h-72 w-72 opacity-20">
            <RingMotif className="h-full w-full animate-spin-slow" thickness={20} gap={7} />
          </div>
          <div className="relative flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
              <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-[24px] bg-white p-3.5 sm:h-32 sm:w-32">
                <Silhouette pieces={todayLevel.solution} mode="silhouette" padding={4} />
              </div>
              <div className="max-w-xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">
                  <CalendarDays size={13} className="text-brand-orange" /> {t('每日挑战 ·')} {formatDateCN(todayDate)}
                </div>
                <h2 className="mt-3 text-[26px] font-extrabold tracking-[-0.03em] sm:text-[32px]">
                  {t('今日谜题 ·')} {todayTitle}
                </h2>
                {todayDone ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] font-semibold text-brand-green">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-green/15 px-3 py-1">
                      <Check size={13} /> {t('今日已完成')}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-white/85">
                      <Clock size={13} /> {t('最佳')} {formatTime(todayRecord.time)}
                    </span>
                    <Stars value={todayRecord.stars} size={13} />
                  </div>
                ) : (
                  <p className="mt-2.5 text-[14px] text-white/60">{t('今天的谜题还没挑战，随时可以开始。')}</p>
                )}
              </div>
            </div>
            <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row md:flex-col">
              <Link to={`/daily?play=${today}`} className={cn('btn btn-lg justify-center', todayDone ? 'border-white/20 bg-white/10 text-white hover:bg-white/15' : 'bg-white text-ink hover:bg-white/90')}>
                {todayDone ? <RotateCcw size={16} /> : <ArrowRight size={16} />}
                {todayDone ? t('重新挑战今日') : t('开始今日挑战')}
              </Link>
              <a href="#daily-calendar" className="btn btn-lg justify-center border-white/20 bg-white/5 text-white hover:bg-white/10">
                <CalendarDays size={16} /> {t('查看挑战日历')}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 挑战日历 + 选中日期的详情 */}
      <section id="daily-calendar" className="container-page mt-14 scroll-mt-28">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="rounded-[30px] border border-line bg-white p-5 shadow-soft sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="inline-flex items-center gap-2 text-[17px] font-extrabold text-ink">
                  <CalendarDays size={18} className="text-brand-orange" /> {t('我的挑战日历')}
                </h2>
                <p className="mt-1 text-[12.5px] text-muted">{t('点击任意日期查看当天的谜题与成绩')}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-ink-soft transition-colors hover:border-ink hover:text-ink"
                  aria-label={t('上个月')}
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="min-w-[112px] text-center text-[14px] font-extrabold tabular-nums text-ink">
                  {formatMonth(viewYear, viewMonth)}
                </span>
                <button
                  type="button"
                  disabled={!canGoNext}
                  onClick={() => shiftMonth(1)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-ink-soft transition-colors hover:border-ink hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
                  aria-label={t('下个月')}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-7 gap-1.5 sm:gap-2">
              {weekdays.map((w) => (
                <div key={w} className="pb-1 text-center text-[11.5px] font-bold text-muted">
                  {w}
                </div>
              ))}
              {cells.map((key, idx) => {
                if (!key) return <div key={`blank-${idx}`} className="aspect-square" />
                const record = dailyRecords[key]
                const done = Boolean(record?.completed)
                const isToday = key === today
                const isFuture = key > today
                const isSelected = key === selectedDate
                const dayNum = Number(key.slice(8))
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={isFuture}
                    onClick={() => setSelectedDate(key)}
                    aria-label={`${key}${done ? ` ${t('已完成')} ${record.time} ${t('秒')}` : ''}`}
                    aria-pressed={isSelected}
                    className={cn(
                      'relative flex aspect-square flex-col items-center justify-center rounded-2xl border text-center transition-all',
                      isFuture
                        ? 'cursor-not-allowed border-line/60 bg-paper/60 text-muted/45'
                        : 'cursor-pointer hover:-translate-y-0.5',
                      done
                        ? 'border-brand-green/30 bg-brand-green/12 text-ink'
                        : 'border-line bg-paper/60 text-ink-soft hover:border-ink/30',
                      isToday && !done && 'border-brand-orange/70 bg-brand-orange/10 text-ink',
                      isSelected && 'ring-2 ring-ink ring-offset-2',
                    )}
                  >
                    {isToday && (
                      <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-brand-orange" aria-hidden="true" />
                    )}
                    <span className="text-[14px] font-extrabold tabular-nums leading-none">{dayNum}</span>
                    {done ? (
                      <span className="mt-1 flex items-center gap-0.5">
                        <Check size={10} strokeWidth={3} className="text-brand-green" />
                        <span className="text-[9px] font-bold text-brand-green">{record.stars}★</span>
                      </span>
                    ) : isToday ? (
                      <span className="mt-1 text-[9px] font-extrabold text-brand-orange">{t('今天')}</span>
                    ) : null}
                  </button>
                )
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4 text-[11.5px] font-semibold text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-md border border-brand-green/30 bg-brand-green/12" />
                {t('已完成（含星级）')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-md border border-brand-orange/70 bg-brand-orange/10" />
                {t('今天')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-md border border-line bg-paper/60" />
                {t('未完成')}
              </span>
            </div>
          </div>

          {/* 选中日期详情 */}
          <div className="flex flex-col rounded-[30px] border border-line bg-white p-5 shadow-soft sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">{t('当日记录')}</div>
                <h3 className="mt-1 text-[18px] font-extrabold text-ink">{formatDateCN(parseDateKey(selectedDate))}</h3>
              </div>
              {selectedIsToday && (
                <span className="chip bg-brand-orange/12 text-brand-orange">{t('今天')}</span>
              )}
            </div>

            <div className="mt-5 flex items-center gap-4 rounded-2xl bg-paper px-4 py-3.5">
              <div className="h-16 w-16 shrink-0 rounded-xl bg-white p-1.5 shadow-sm">
                <Silhouette pieces={selectedLevel.solution} mode="silhouette" padding={4} />
              </div>
              <div className="min-w-0">
                <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
                  {t('每日谜题')} · {selectedLevel.id}
                </div>
                <div className="mt-1 truncate text-[15px] font-extrabold text-ink">{selectedTitle}</div>
                <div className="mt-1 text-[12px] text-muted">
                  {selectedDone ? t('挑战成功') : selectedIsFuture ? t('尚未到来') : t('尚未挑战')}
                </div>
              </div>
            </div>

            {selectedDone && selectedRecord ? (
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl border border-line bg-white px-4 py-3">
                  <div className="text-[11px] font-semibold text-muted">{t('用时')}</div>
                  <div className="mt-1 flex items-center gap-1.5 text-[18px] font-extrabold tabular-nums text-ink">
                    <Clock size={15} className="text-brand-blue" /> {formatTime(selectedRecord.time)}
                  </div>
                </div>
                <div className="rounded-2xl border border-line bg-white px-4 py-3">
                  <div className="text-[11px] font-semibold text-muted">{t('星级')}</div>
                  <div className="mt-1.5">
                    <Stars value={selectedRecord.stars} size={17} />
                  </div>
                </div>
                <div className="col-span-2 rounded-2xl border border-line bg-white px-4 py-3">
                  <div className="text-[11px] font-semibold text-muted">{t('完成时间')}</div>
                  <div className="mt-1 text-[13.5px] font-bold tabular-nums text-ink-soft">
                    {formatCompletedAt(selectedRecord.completedAt)}
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-4 rounded-2xl border border-dashed border-line-strong bg-paper px-4 py-5 text-center text-[13px] font-semibold text-ink-soft">
                {selectedIsFuture ? t('这一天还没到，暂时不能挑战') : t('这一天还没有挑战记录，随时可以补上。')}
              </p>
            )}

            <div className="mt-auto pt-5">
              {!selectedIsFuture && (
                <Link to={`/daily?play=${selectedDate}`} className={cn('btn h-11 w-full justify-center text-[14px]', selectedDone ? 'btn-outline' : 'btn-primary')}>
                  {selectedDone ? <RotateCcw size={16} /> : <ArrowRight size={16} />}
                  {selectedDone ? t('重新挑战这一天') : t('开始这一天的挑战')}
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 最近完成记录 */}
      {completedList.length > 0 && (
        <section className="container-page mt-10">
          <div className="rounded-[30px] border border-line bg-white p-5 shadow-soft sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-2 text-[17px] font-extrabold text-ink">
                <Trophy size={18} className="text-brand-purple" /> {t('最近挑战记录')}
              </h2>
              <span className="text-[12.5px] font-semibold text-muted">
                {t('共完成')} {completedList.length} {t('次每日挑战')} · {t('累计')} {totalStars} {t('星')}
              </span>
            </div>
            <ul className="mt-4 divide-y divide-line">
              {completedList.slice(0, 10).map((record) => {
                const lvl = getDailyLevel(record.date)
                const lvlTitle = getLevelById(lvl.id)?.title ?? lvl.title
                return (
                  <li key={record.date} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-green/12 text-brand-green">
                        <Check size={15} strokeWidth={2.6} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 truncate text-[13.5px] font-bold text-ink">
                          <span>{formatDateCN(parseDateKey(record.date))}</span>
                          {record.date === today && (
                            <span className="rounded-full bg-brand-orange/12 px-2 py-0.5 text-[10.5px] font-extrabold text-brand-orange">{t('今天')}</span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-muted">
                          {lvlTitle} {t('· 用时')} {formatTime(record.time)} {t('·')} {formatCompletedAt(record.completedAt)}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Stars value={record.stars} size={13} />
                      <Link
                        to={`/daily?play=${record.date}`}
                        className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1.5 text-[12px] font-bold text-ink-soft transition-colors hover:border-ink hover:text-ink"
                      >
                        <RotateCcw size={12} /> {t('重新挑战')}
                      </Link>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>
      )}
    </div>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  tint,
  color,
}: {
  icon: typeof Check
  label: string
  value: string
  tint: string
  color: string
}) {
  return (
    <div className="rounded-2xl border border-line bg-white px-4 py-3 shadow-soft">
      <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-muted">
        <span className="flex h-6 w-6 items-center justify-center rounded-full" style={{ backgroundColor: tint, color }}>
          <Icon size={13} />
        </span>
        {label}
      </div>
      <div className="mt-1.5 text-[20px] font-extrabold tabular-nums tracking-[-0.02em] text-ink">{value}</div>
    </div>
  )
}
