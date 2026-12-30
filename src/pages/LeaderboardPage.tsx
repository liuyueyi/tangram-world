import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowRight, Clock, Footprints, Loader2, Play, Search, Trophy } from 'lucide-react'
import { CHAPTERS, LEVELS, useLevelsVersion } from '../data/localized'
import { t } from '../i18n'
import { categoryLabel } from '../i18n/content'
import { Link } from '../i18n/router'
import { cn, difficultyLabel } from '../utils/format'
import { Silhouette } from '../components/Silhouette'
import { fetchLeaderboard, type LeaderboardData } from '../lib/leaderboardApi'
import { DualLeaderboardColumns, LeaderboardTabs } from '../components/leaderboard/LeaderboardView'

export function LeaderboardPage() {
  // 关卡覆盖变化时刷新剪影与关卡名
  useLevelsVersion()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialLevelId = searchParams.get('level') || LEVELS[0]?.id || 'geo-01'
  const [selectedId, setSelectedId] = useState(
    LEVELS.some((l) => l.id === initialLevelId) ? initialLevelId : LEVELS[0]?.id || '',
  )
  const [chapterFilter, setChapterFilter] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [visibleCount, setVisibleCount] = useState(40)
  const [kind, setKind] = useState<'time' | 'moves'>('time')

  const [data, setData] = useState<LeaderboardData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedLevel = useMemo(() => LEVELS.find((l) => l.id === selectedId) ?? LEVELS[0], [selectedId])

  const filteredLevels = useMemo(() => {
    const q = query.trim().toLowerCase()
    return LEVELS.filter((level) => {
      if (chapterFilter !== 'all' && level.category !== chapterFilter) return false
      if (q && !`${level.title} ${level.id} ${level.category}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [chapterFilter, query])

  useEffect(() => {
    setVisibleCount(40)
  }, [chapterFilter, query])

  useEffect(() => {
    if (!selectedLevel) return
    let cancelled = false
    setLoading(true)
    setError(null)
    fetchLeaderboard(selectedLevel.id)
      .then((res) => {
        if (!cancelled) setData(res)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : t('加载排行榜失败'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedLevel])

  const selectLevel = (id: string) => {
    setSelectedId(id)
    setSearchParams({ level: id }, { replace: true })
  }

  return (
    <div className="pb-20">
      <section className="border-b border-line/60 bg-white/60">
        <div className="container-page py-10 sm:py-14">
          <span className="eyebrow">
            <span className="h-2 w-2 rounded-full bg-brand-yellow" /> {t('LEADERBOARD · 排行榜')}
          </span>
          <h1 className="display mt-3 text-[36px] text-ink sm:text-[48px]">{t('每一关，都有一位最强大脑')}</h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-soft">
            {t('耗时越短、步数越少，排名越靠前。所有上榜成绩都经过服务端拼块几何校验；你可以登录账号上榜，也可以直接以游客昵称挑战榜首。')}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-4 text-[12.5px] font-semibold text-ink-soft">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 shadow-sm">
              <Clock size={14} className="text-brand-blue" /> {t('耗时榜：比谁先拼完')}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 shadow-sm">
              <Footprints size={14} className="text-brand-green" /> {t('步数榜：比谁出手最少')}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 shadow-sm">
              <Trophy size={14} className="text-[#D9A81E]" /> {t('每人每关只保留最佳纪录')}
            </span>
          </div>
        </div>
      </section>

      <section className="container-page mt-8 grid gap-6 lg:grid-cols-[330px_minmax(0,1fr)] lg:items-start">
        {/* 左侧选关 */}
        <aside className="card flex max-h-[720px] flex-col overflow-hidden p-4">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('搜索关卡名称或编号')}
              className="field h-10 pl-9 text-[13px]"
              aria-label={t('搜索关卡')}
            />
          </div>
          <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setChapterFilter('all')}
              className={cn(
                'shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-bold transition-colors',
                chapterFilter === 'all' ? 'bg-ink text-white' : 'bg-paper-deep text-ink-soft',
              )}
            >
              {t('全部')}
            </button>
            {[...new Set(LEVELS.map((l) => l.category))].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setChapterFilter(cat)}
                className={cn(
                  'shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-bold transition-colors',
                  chapterFilter === cat ? 'bg-ink text-white' : 'bg-paper-deep text-ink-soft',
                )}
              >
                {categoryLabel(cat)}
              </button>
            ))}
          </div>

          <div className="mt-3 space-y-1.5 overflow-y-auto pr-1" style={{ maxHeight: 520 }}>
            {filteredLevels.slice(0, visibleCount).map((level) => {
              const chapter = CHAPTERS.find((c) => c.id === level.chapterId)
              const active = level.id === selectedId
              return (
                <button
                  key={level.id}
                  type="button"
                  onClick={() => selectLevel(level.id)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left transition-all',
                    active ? 'border-ink bg-ink text-white shadow-sm' : 'border-transparent bg-paper/70 hover:bg-paper',
                  )}
                >
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: active ? 'rgba(255,255,255,0.12)' : chapter?.tint || '#f3f1ea' }}
                  >
                    <Silhouette pieces={level.solution} fill={active ? '#FFFFFF' : '#20242E'} padding={5} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className={cn('truncate text-[13px] font-bold', active ? 'text-white' : 'text-ink')}>{level.title}</div>
                    <div className={cn('mt-0.5 text-[11px] font-medium', active ? 'text-white/65' : 'text-muted')}>
                      {difficultyLabel(level.difficulty)} · {level.id}
                    </div>
                  </div>
                </button>
              )
            })}
            {filteredLevels.length > visibleCount && (
              <button
                type="button"
                onClick={() => setVisibleCount((v) => v + 40)}
                className="w-full rounded-2xl bg-paper-deep py-2.5 text-[12px] font-bold text-ink-soft"
              >
                {t('加载更多（剩余 {p0} 关）', { p0: filteredLevels.length - visibleCount })}
              </button>
            )}
            {!filteredLevels.length && <p className="py-8 text-center text-[13px] text-muted">{t('没有找到匹配的关卡')}</p>}
          </div>
        </aside>

        {/* 右侧榜单 */}
        <div className="space-y-5">
          {selectedLevel && (
            <div className="card flex flex-col items-start gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
              <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-paper-deep sm:h-28 sm:w-28">
                <Silhouette pieces={selectedLevel.solution} padding={4} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
                  {categoryLabel(selectedLevel.category)} · {difficultyLabel(selectedLevel.difficulty)}
                </p>
                <h2 className="mt-1 text-2xl font-extrabold tracking-[-0.02em] text-ink">{selectedLevel.title}</h2>
                <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-ink-soft">{selectedLevel.description}</p>
              </div>
              <Link to={`/play/${selectedLevel.id}`} className="btn btn-primary shrink-0">
                <Play size={15} fill="currentColor" /> {t('挑战这一关')}
              </Link>
            </div>
          )}

          {loading && (
            <div className="card flex items-center justify-center py-24 text-muted">
              <Loader2 size={24} className="animate-spin" />
            </div>
          )}
          {error && !loading && (
            <div className="card px-6 py-12 text-center">
              <Trophy size={32} className="mx-auto text-brand-yellow" style={{ color: '#D9A81E' }} />
              <h3 className="mt-3 text-lg font-extrabold text-ink">{t('暂时无法获取在线排行榜')}</h3>
              <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-ink-soft">{error}</p>
              <p className="mt-2 text-xs text-muted">{t('提示：部署到 Vercel 并连接 Postgres 数据库后，排行榜将自动开启。')}</p>
            </div>
          )}
          {data && !loading && (
            <div>
              <div className="hidden sm:block">
                <DualLeaderboardColumns data={data} limit={20} />
              </div>
              <div className="card p-4 sm:hidden">
                <LeaderboardTabs data={data} kind={kind} onChangeKind={setKind} limit={20} />
              </div>
              <p className="mt-4 flex items-center justify-end gap-1 text-right text-xs text-muted">
                <ArrowRight size={12} /> {t('成绩经服务端真实解法校验后即时更新')}
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
