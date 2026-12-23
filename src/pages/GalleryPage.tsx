import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from '../i18n/router'
import { ArrowRight, Pencil, Search, Share2, Sparkles, X } from 'lucide-react'
import { OFFICIAL_WORKS, WORK_CATEGORIES } from '../data/presets'
import { authorLabel, categoryLabel } from '../i18n/content'
import { t } from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { decodeWork, cacheSharedWork } from '../utils/share'
import { cn } from '../utils/format'
import { WorkCard } from '../components/WorkCard'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { Silhouette } from '../components/Silhouette'
import { RingMotif } from '../components/RingMotif'
const FILTERS = ['all', ...WORK_CATEGORIES, 'mine'] as const
export function GalleryPage() {
  const [params] = useSearchParams()
  const works = useAppStore((s) => s.works)
  const shareParam = params.get('share')
  const sharedWork = useMemo(() => (shareParam ? decodeWork(shareParam) : null), [shareParam])
  useEffect(() => {
    if (sharedWork) cacheSharedWork(sharedWork)
  }, [sharedWork])
  const [filter, setFilter] = useState<string>('all')
  const [query, setQuery] = useState('')
  const allWorks = useMemo(() => {
    const list = [...OFFICIAL_WORKS, ...works]
    return sharedWork ? [sharedWork, ...list] : list
  }, [sharedWork, works])
  const counts = useMemo(() => {
    const map: Record<string, number> = {
      all: allWorks.length,
      mine: works.filter((w) => w.source === 'user').length,
    }
    for (const c of WORK_CATEGORIES) map[c] = allWorks.filter((w) => w.category === c).length
    return map
  }, [allWorks, works])
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allWorks.filter((w) => {
      if (filter === 'mine' && w.source !== 'user') return false
      if (filter !== 'all' && filter !== 'mine' && w.category !== filter) return false
      if (q && !`${w.title} ${authorLabel(w.author)} ${w.category} ${categoryLabel(w.category)} ${w.description ?? ''}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [allWorks, filter, query])
  return (
    <div className="pb-10">
      {/* Header */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 opacity-60">
          <RingMotif className="h-full w-full animate-spin-slow" thickness={22} gap={7} />
        </div>
        <div className="container-page relative pt-10 sm:pt-14">
          <Breadcrumbs
            className="mb-5"
            items={[
              {
                name: t('首页'),
                to: '/',
              },
              {
                name: t('作品图鉴'),
              },
            ]}
          />
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <span className="eyebrow">
                <span className="h-2 w-2 rounded-full bg-brand-purple" /> {t('Gallery · 作品图鉴')}{' '}
              </span>
              <h1 className="display mt-4 text-[42px] text-ink sm:text-[56px]">
                {t('看看七块板，')}
                <br />
                {t('还能拼出什么。')}
              </h1>
              <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-ink-soft">
                {t('这里既是作品展，也是谜题库。悬停任意卡片，黑色剪影会变成完整的彩色作品；点进去，就能直接向它发起挑战。')}{' '}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-[22px] border border-line bg-white px-4 py-4 text-center shadow-soft">
                <div className="text-[24px] font-extrabold tabular-nums text-ink">{allWorks.length}</div>
                <div className="mt-1 text-[11px] font-semibold text-muted">{t('全部作品')}</div>
              </div>
              <div className="rounded-[22px] border border-line bg-white px-4 py-4 text-center shadow-soft">
                <div className="text-[24px] font-extrabold tabular-nums text-ink">{OFFICIAL_WORKS.length}</div>
                <div className="mt-1 text-[11px] font-semibold text-muted">{t('官方精选')}</div>
              </div>
              <div className="rounded-[22px] border border-line bg-white px-4 py-4 text-center shadow-soft">
                <div className="text-[24px] font-extrabold tabular-nums text-ink">{works.filter((w) => w.source === 'user').length}</div>
                <div className="mt-1 text-[11px] font-semibold text-muted">{t('我的创作')}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Shared banner */}
      {sharedWork && shareParam && (
        <section className="container-page mt-8">
          <div className="relative flex flex-col items-start gap-5 overflow-hidden rounded-[28px] bg-ink p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="pointer-events-none absolute -right-12 -top-20 h-56 w-56 opacity-25">
              <RingMotif className="h-full w-full" thickness={22} gap={6} />
            </div>
            <div className="relative flex items-center gap-4">
              <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-[22px] bg-white p-3">
                <Silhouette pieces={sharedWork.pieces} mode="silhouette" padding={4} />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
                  <Share2 size={13} className="text-brand-yellow" /> {t('朋友分享给你的作品')}{' '}
                </div>
                <h2 className="mt-1.5 text-[22px] font-extrabold tracking-[-0.02em]">{sharedWork.title}</h2>
                <p className="mt-1 text-sm text-white/60">
                  {t('来自')} {authorLabel(sharedWork.author)} · {categoryLabel(sharedWork.category)} {t('· 只展示剪影，完成后才能看到配色')}{' '}
                </p>
              </div>
            </div>
            <div className="relative flex flex-wrap gap-2.5">
              <Link to={`/challenge?work=${shareParam}`} className="btn bg-white text-ink hover:bg-white/90">
                {t('接受挑战')} <ArrowRight size={16} />
              </Link>
              <Link to={`/gallery/${sharedWork.id}`} className="btn border-white/20 bg-white/5 text-white hover:bg-white/10">
                {t('查看详情')}{' '}
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Filters */}
      <section className="container-page mt-10">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            {FILTERS.map((item) => {
              const label = item === 'all' ? t('全部') : item === 'mine' ? t('我的作品') : categoryLabel(item)
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setFilter(item)}
                  className={cn(
                    'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[13px] font-semibold transition-all',
                    filter === item ? 'border-ink bg-ink text-white shadow-soft' : 'border-line bg-white text-ink-soft hover:border-line-strong hover:text-ink',
                  )}
                >
                  {label}
                  <span className={cn('text-[11px] font-bold tabular-nums', filter === item ? 'text-white/55' : 'text-muted')}>{counts[item] ?? 0}</span>
                </button>
              )
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('搜索作品、作者或主题')}
              aria-label={t('搜索作品')}
              className="field h-11 rounded-full pl-10 pr-10"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-paper-deep text-muted hover:text-ink"
                aria-label={t('清空搜索')}
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {filtered.length ? (
          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((work) => (
              <WorkCard key={work.id} work={work} />
            ))}
          </div>
        ) : (
          <div className="mt-10 flex flex-col items-center justify-center rounded-[32px] border border-dashed border-line-strong bg-white/60 px-6 py-16 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-paper-deep text-ink-soft">
              {filter === 'mine' ? <Pencil size={24} /> : <Search size={24} />}
            </span>
            <h3 className="mt-4 text-xl font-extrabold text-ink">{filter === 'mine' && !query ? t('还没有自己的作品') : t('没有找到匹配的作品')}</h3>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
              {filter === 'mine' && !query
                ? t('去创作工坊排列七块板，保存后会出现在这里，还可以发布成挑战题。')
                : t('换一个关键词或分类试试，或者自己创作一个全新的图形。')}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {(query || filter !== 'all') && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setFilter('all')
                    setQuery('')
                  }}
                >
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
            <h3 className="mt-4 text-[26px] font-extrabold tracking-[-0.03em] text-ink sm:text-[30px]">{t('你的作品，也可以成为别人的谜题。')}</h3>
            <p className="mt-2 text-[14.5px] leading-relaxed text-ink-soft">
              {t('在创作工坊拼出图形后，一键发布为挑战链接。朋友看到的是剪影，完成后才会看到你的配色。')}{' '}
            </p>
          </div>
          <Link to="/create" className="btn btn-primary btn-lg relative shrink-0">
            <Pencil size={16} /> {t('开始创作')}{' '}
          </Link>
        </div>
      </section>
    </div>
  )
}
