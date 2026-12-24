import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '../i18n/router'
import {
  ArrowRight,
  CalendarDays,
  Compass,
  Flame,
  Globe2,
  Loader2,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { WORK_CATEGORIES } from '../data/presets'
import { categoryStyle } from '../data/styles'
import { authorLabel, categoryLabel } from '../i18n/content'
import { t } from '../i18n'
import { cn, difficultyLabel, formatCount, formatDateShort } from '../utils/format'
import { decodeWork } from '../utils/share'
import type { WorkRecord } from '../engine/types'
import { ApiError } from '../lib/backend'
import { deleteCommunityWork, fetchCommunityWorks, type CommunityStats, type CommunityWork } from '../lib/worksApi'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { Silhouette } from '../components/Silhouette'
import { DifficultyDots } from '../components/Stars'
import { RingMotif } from '../components/RingMotif'
import { Modal } from '../components/Modal'

const PAGE_SIZE = 24
const FILTERS = ['all', ...WORK_CATEGORIES] as const

/** 解码缓存：列表刷新或加载更多时避免重复解析同一份紧凑编码 */
const decodeCache = new Map<string, WorkRecord | null>()
function decodePayload(payload: string): WorkRecord | null {
  if (decodeCache.has(payload)) return decodeCache.get(payload) ?? null
  const decoded = decodeWork(payload)
  if (decodeCache.size > 400) decodeCache.clear()
  decodeCache.set(payload, decoded)
  return decoded
}

function SkeletonCard() {
  return (
    <div className="flex flex-col overflow-hidden rounded-[28px] border border-line bg-white p-3 shadow-soft">
      <div className="animate-pulse rounded-[22px] bg-paper-deep" style={{ aspectRatio: '4 / 3' }} />
      <div className="animate-pulse px-2 pb-2 pt-4">
        <div className="h-4 w-2/3 rounded-full bg-paper-deep" />
        <div className="mt-3 h-3 w-1/2 rounded-full bg-paper-deep" />
        <div className="mt-4 h-3 w-full rounded-full bg-paper-deep" />
      </div>
    </div>
  )
}

function CommunityCard({ work, onDelete }: { work: CommunityWork; onDelete: (work: CommunityWork) => void }) {
  const decoded = useMemo(() => decodePayload(work.payload), [work.payload])
  const style = categoryStyle(work.category)
  if (!decoded) return null
  const challengePath = `/challenge?work=${encodeURIComponent(work.payload)}&wid=${work.id}&from=explore`
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-[28px] border border-line bg-white p-3 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lift">
      <Link to={challengePath} className="block" aria-label={t('挑战 {p0}', { p0: work.title })}>
        <div className="relative overflow-hidden rounded-[22px]" style={{ backgroundColor: style.tint, aspectRatio: '4 / 3' }}>
          <div className="absolute inset-0 p-6 transition-transform duration-500 group-hover:scale-[1.04]">
            <Silhouette pieces={decoded.pieces} mode="silhouette" />
          </div>
          <span
            className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-bold backdrop-blur"
            style={{ color: style.color }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: style.color }} />
            {categoryLabel(work.category)}
          </span>
          {work.isMine && (
            <span className="absolute right-3 top-3 rounded-full bg-ink/85 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">
              {t('我发布的')}
            </span>
          )}
          <span className="pointer-events-none absolute inset-x-0 bottom-3 mx-auto flex w-fit items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[12.5px] font-bold text-white opacity-0 shadow-lift transition-all duration-300 group-hover:opacity-100">
            <Play size={13} fill="currentColor" /> {t('接受挑战')}
          </span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col px-2 pb-1 pt-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 flex-1 truncate text-[17px] font-bold tracking-[-0.01em] text-ink" title={work.title}>
            {work.title}
          </h3>
          <span
            className="mt-1 inline-flex shrink-0 items-center gap-1"
            title={t('难度：{p0}', { p0: difficultyLabel(work.difficulty) })}
            style={{ color: style.color }}
          >
            <DifficultyDots level={work.difficulty} />
          </span>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-3 text-xs text-muted">
          <span className="inline-flex min-w-0 items-center gap-2">
            <span
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-extrabold text-white"
              style={{ backgroundColor: work.avatarColor }}
            >
              {work.author.slice(0, 1)}
            </span>
            <span className="truncate">{authorLabel(work.author)}</span>
            {work.isGuest && (
              <span className="shrink-0 rounded-full bg-paper-deep px-1.5 py-0.5 text-[10px] font-semibold text-muted">{t('游客')}</span>
            )}
          </span>
          <span className="shrink-0">{formatDateShort(work.createdAt)}</span>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/80 pt-3 text-xs font-medium text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Play size={13} /> {formatCount(work.plays)} {t('次挑战')}
          </span>
          {work.isMine ? (
            <button
              type="button"
              onClick={() => onDelete(work)}
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] font-semibold text-ink-soft transition-colors hover:bg-brand-orange/10 hover:text-brand-orange"
            >
              <Trash2 size={12} /> {t('下架')}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-ink-soft transition-colors group-hover:text-ink">
              {t('去挑战')} <ArrowRight size={12} />
            </span>
          )}
        </div>
      </div>
    </article>
  )
}

export function CommunityPage() {
  const [category, setCategory] = useState<string>('all')
  const [sort, setSort] = useState<'latest' | 'hot'>('latest')
  const [queryInput, setQueryInput] = useState('')
  const [query, setQuery] = useState('')
  const [mineOnly, setMineOnly] = useState(false)
  const [items, setItems] = useState<CommunityWork[]>([])
  const [total, setTotal] = useState(0)
  const [stats, setStats] = useState<CommunityStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<{ message: string; unreachable: boolean } | null>(null)
  const [pendingDelete, setPendingDelete] = useState<CommunityWork | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const requestSeq = useRef(0)

  // 搜索输入防抖，避免每敲一个字都请求
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(queryInput.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [queryInput])

  const loadFirstPage = useCallback(async () => {
    const seq = ++requestSeq.current
    setLoading(true)
    setError(null)
    try {
      const res = await fetchCommunityWorks({
        category: category === 'all' ? undefined : category,
        sort,
        query: query || undefined,
        mine: mineOnly,
        limit: PAGE_SIZE,
        offset: 0,
      })
      if (seq !== requestSeq.current) return
      setItems(res.items)
      setTotal(res.total)
      setStats(res.stats)
    } catch (err) {
      if (seq !== requestSeq.current) return
      const apiErr = err instanceof ApiError ? err : null
      setError({
        message: err instanceof Error ? err.message : t('加载剪影失败，请稍后重试'),
        unreachable: apiErr ? apiErr.code === 'BACKEND_UNAVAILABLE' || apiErr.code === 'NETWORK_ERROR' : false,
      })
      setItems([])
      setTotal(0)
    } finally {
      if (seq === requestSeq.current) setLoading(false)
    }
  }, [category, sort, query, mineOnly])

  useEffect(() => {
    void loadFirstPage()
  }, [loadFirstPage])

  const handleLoadMore = async () => {
    if (loadingMore || loading) return
    const seq = requestSeq.current
    setLoadingMore(true)
    try {
      const res = await fetchCommunityWorks({
        category: category === 'all' ? undefined : category,
        sort,
        query: query || undefined,
        mine: mineOnly,
        limit: PAGE_SIZE,
        offset: items.length,
      })
      if (seq !== requestSeq.current) return
      setItems((prev) => {
        const seen = new Set(prev.map((w) => w.id))
        return [...prev, ...res.items.filter((w) => !seen.has(w.id))]
      })
      setTotal(res.total)
      setStats(res.stats)
    } catch {
      // 加载更多失败时保留已有列表，用户可以再次点击重试
    } finally {
      setLoadingMore(false)
    }
  }

  const clearFilters = () => {
    setCategory('all')
    setQueryInput('')
    setQuery('')
    setMineOnly(false)
    setSort('latest')
  }

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return
    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteCommunityWork(pendingDelete.id)
      setItems((prev) => prev.filter((w) => w.id !== pendingDelete.id))
      setTotal((prev) => Math.max(0, prev - 1))
      setStats((prev) => (prev ? { ...prev, total: Math.max(0, prev.total - 1) } : prev))
      setPendingDelete(null)
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : t('下架失败，请稍后重试'))
    } finally {
      setDeleting(false)
    }
  }

  const hasActiveFilter = category !== 'all' || query !== '' || mineOnly

  return (
    <div className="pb-10">
      {/* Header */}
      <section className="relative overflow-hidden border-b border-line/60 bg-white/60">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 opacity-60">
          <RingMotif className="h-full w-full animate-spin-slow" thickness={22} gap={7} />
        </div>
        <div className="container-page relative py-10 sm:py-14">
          <Breadcrumbs
            className="mb-5"
            items={[
              {
                name: t('首页'),
                to: '/',
              },
              {
                name: t('剪影广场'),
              },
            ]}
          />
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <span className="eyebrow">
                <span className="h-2 w-2 rounded-full bg-brand-pink" /> {t('Explore · 剪影广场')}{' '}
              </span>
              <h1 className="display mt-4 text-[36px] text-ink sm:text-[48px]">
                {t('大家出的剪影，')}
                <br />
                {t('等你来还原。')}
              </h1>
              <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-ink-soft">
                {t('这里是玩家自由创作的七巧板剪影广场：只展示黑色轮廓，不剧透配色。挑一个顺眼的剪影，用七块标准板把它拼出来；也可以把自己的创作发布上来，考考其他玩家。')}{' '}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-2.5 text-[12.5px] font-semibold text-ink-soft">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 shadow-sm">
                  <Sparkles size={14} className="text-brand-purple" /> {t('玩家自由创作')}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 shadow-sm">
                  <Compass size={14} className="text-brand-blue" /> {t('只展示剪影')}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 shadow-sm">
                  <Play size={13} className="text-brand-green" /> {t('无需登录即可挑战')}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-[22px] border border-line bg-white px-4 py-4 text-center shadow-soft">
                  <div data-stat="total" className="text-[24px] font-extrabold tabular-nums text-ink">{stats ? formatCount(stats.total) : '—'}</div>
                  <div className="mt-1 text-[11px] font-semibold text-muted">{t('剪影总数')}</div>
                </div>
                <div className="rounded-[22px] border border-line bg-white px-4 py-4 text-center shadow-soft">
                  <div data-stat="today" className="text-[24px] font-extrabold tabular-nums text-ink">{stats ? formatCount(stats.today) : '—'}</div>
                  <div className="mt-1 text-[11px] font-semibold text-muted">{t('今日新增')}</div>
                </div>
                <div className="rounded-[22px] border border-line bg-white px-4 py-4 text-center shadow-soft">
                  <div data-stat="plays" className="text-[24px] font-extrabold tabular-nums text-ink">{stats ? formatCount(stats.plays) : '—'}</div>
                  <div className="mt-1 text-[11px] font-semibold text-muted">{t('累计挑战')}</div>
                </div>
              </div>
              <Link to="/create" className="btn btn-primary justify-center">
                <Pencil size={15} /> {t('发布我的剪影')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Filters + list */}
      <section className="container-page mt-8">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 xl:flex-wrap xl:overflow-visible xl:pb-0">
            {FILTERS.map((item) => {
              const label = item === 'all' ? t('全部') : categoryLabel(item)
              const active = category === item
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCategory(item)}
                  className={cn(
                    'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition-all',
                    active ? 'border-ink bg-ink text-white shadow-soft' : 'border-line bg-white text-ink-soft hover:border-line-strong hover:text-ink',
                  )}
                  aria-pressed={active}
                >
                  {label}
                </button>
              )
            })}
            <span className="mx-0.5 h-5 w-px shrink-0 bg-line" />
            <button
              type="button"
              onClick={() => setMineOnly((v) => !v)}
              className={cn(
                'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[13px] font-semibold transition-all',
                mineOnly ? 'border-ink bg-ink text-white shadow-soft' : 'border-line bg-white text-ink-soft hover:border-line-strong hover:text-ink',
              )}
              aria-pressed={mineOnly}
            >
              <UserRound size={14} /> {t('我发布的')}
            </button>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="inline-flex shrink-0 rounded-full bg-paper-deep p-1">
              <button
                type="button"
                onClick={() => setSort('latest')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-bold transition-all',
                  sort === 'latest' ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink',
                )}
                aria-pressed={sort === 'latest'}
              >
                <CalendarDays size={13} /> {t('最新发布')}
              </button>
              <button
                type="button"
                onClick={() => setSort('hot')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-bold transition-all',
                  sort === 'hot' ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink',
                )}
                aria-pressed={sort === 'hot'}
              >
                <Flame size={13} /> {t('最热挑战')}
              </button>
            </div>
            <div className="relative w-full sm:w-52">
              <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
              <input
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder={t('搜索剪影或作者')}
                aria-label={t('搜索剪影')}
                className="field h-11 rounded-full pl-10 pr-10"
              />
              {queryInput && (
                <button
                  type="button"
                  onClick={() => setQueryInput('')}
                  className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-paper-deep text-muted hover:text-ink"
                  aria-label={t('清空搜索')}
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        ) : error ? (
          <div className="mt-8 flex flex-col items-center justify-center rounded-[32px] border border-dashed border-line-strong bg-white/70 px-6 py-14 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-orange/12 text-brand-orange">
              <Globe2 size={26} />
            </span>
            <h3 className="mt-4 text-xl font-extrabold text-ink">{error.unreachable ? t('剪影广场暂未连接') : t('加载剪影失败')}</h3>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
              {error.unreachable
                ? t('在线剪影广场需要服务端支持（Vercel 部署版本可用）。你也可以先去作品图鉴挑选官方作品挑战。')
                : error.message}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void loadFirstPage()}>
                <RefreshCw size={14} /> {t('刷新重试')}
              </button>
              <Link to="/gallery" className="btn btn-outline btn-sm">
                {t('去作品图鉴')}
              </Link>
              <Link to="/create" className="btn btn-outline btn-sm">
                <Pencil size={14} /> {t('去创作工坊')}
              </Link>
            </div>
          </div>
        ) : items.length ? (
          <>
            <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
              {items.map((work) => (
                <CommunityCard key={work.id} work={work} onDelete={(w) => { setDeleteError(null); setPendingDelete(w) }} />
              ))}
            </div>
            <div className="mt-8 flex flex-col items-center gap-2">
              {items.length < total ? (
                <button type="button" onClick={() => void handleLoadMore()} disabled={loadingMore} className="btn btn-outline">
                  {loadingMore ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                  {loadingMore ? t('加载中…') : t('加载更多（还有 {p0} 个）', { p0: total - items.length })}
                </button>
              ) : (
                <span className="text-xs font-semibold text-muted">{t('已经看到全部 {p0} 个剪影', { p0: total })}</span>
              )}
            </div>
          </>
        ) : (
          <div className="mt-8 flex flex-col items-center justify-center rounded-[32px] border border-dashed border-line-strong bg-white/70 px-6 py-16 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-paper-deep text-ink-soft">
              {hasActiveFilter ? <Search size={24} /> : <Sparkles size={24} />}
            </span>
            <h3 className="mt-4 text-xl font-extrabold text-ink">
              {hasActiveFilter ? t('没有找到匹配的剪影') : t('还没有人发布剪影')}
            </h3>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
              {hasActiveFilter
                ? t('换一个关键词或分类试试，或者自己发布一个全新的剪影。')
                : t('来当第一个在剪影广场出题的人吧：在创作工坊拼好七块板，一键发布，让其他玩家来挑战你的剪影。')}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {hasActiveFilter && (
                <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>
                  {t('清除筛选')}{' '}
                </button>
              )}
              <Link to="/create" className="btn btn-primary btn-sm">
                <Pencil size={14} /> {t('去创作工坊')}{' '}
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* CTA */}
      <section className="container-page mt-16">
        <div className="relative flex flex-col items-start justify-between gap-6 overflow-hidden rounded-[32px] border border-line bg-white p-7 shadow-soft sm:p-9 md:flex-row md:items-center">
          <div className="pointer-events-none absolute -bottom-20 -right-8 h-56 w-56 opacity-20">
            <RingMotif className="h-full w-full animate-spin-slow" thickness={20} gap={6} />
          </div>
          <div className="relative max-w-xl">
            <span className="chip bg-brand-pink/12 text-brand-pink">
              <Sparkles size={12} /> {t('从欣赏到创造')}{' '}
            </span>
            <h3 className="mt-4 text-[26px] font-extrabold tracking-[-0.03em] text-ink sm:text-[30px]">{t('你的剪影，也可以出现在这里。')}</h3>
            <p className="mt-2 text-[14.5px] leading-relaxed text-ink-soft">
              {t('在创作工坊拼出图形后，点击「发布到剪影广场」，其他玩家就能看到你的黑色剪影并直接挑战。')}{' '}
            </p>
          </div>
          <Link to="/create" className="btn btn-primary btn-lg relative shrink-0">
            <Pencil size={16} /> {t('开始创作')}{' '}
          </Link>
        </div>
      </section>

      {/* 下架确认 */}
      <Modal
        open={!!pendingDelete}
        onClose={() => {
          if (!deleting) {
            setPendingDelete(null)
            setDeleteError(null)
          }
        }}
        className="max-w-sm text-center"
      >
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-orange/12 text-brand-orange">
          <Trash2 size={22} />
        </span>
        <h3 className="mt-4 text-lg font-extrabold text-ink">{t('下架这个剪影？')}</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {t('下架后「{p0}」会从剪影广场移除，其他玩家将无法再看到它；你本地保存的作品不受影响。', { p0: pendingDelete?.title ?? '' })}
        </p>
        {deleteError && <p className="mt-2 text-[12px] font-medium text-[#C0392B]">{deleteError}</p>}
        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            disabled={deleting}
            onClick={() => {
              setPendingDelete(null)
              setDeleteError(null)
            }}
            className="btn btn-outline flex-1"
          >
            {t('取消')}
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => void confirmDelete()}
            className="btn flex-1 bg-brand-orange text-white hover:bg-[#e0783b]"
          >
            {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />} {t('确认下架')}
          </button>
        </div>
      </Modal>
    </div>
  )
}
