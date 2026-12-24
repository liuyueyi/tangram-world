import { t } from '../i18n'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from '../i18n/router'
import { ArrowLeft, ArrowRight, Check, Copy, Eye, Globe2, Heart, Image as ImageIcon, Palette, Pencil, Play, Share2, Sparkles, Trash2 } from 'lucide-react'
import { OFFICIAL_WORKS } from '../data/presets'
import { categoryStyle } from '../data/styles'
import { authorLabel, categoryLabel } from '../i18n/content'
import { useAppStore } from '../store/useAppStore'
import { buildChallengeUrl, copyText, encodeWork, getCachedSharedWork } from '../utils/share'
import { cn, difficultyLabel, formatCount, formatDateShort } from '../utils/format'
import { WorkCard } from '../components/WorkCard'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { Silhouette } from '../components/Silhouette'
import { DifficultyDots } from '../components/Stars'
import { Modal } from '../components/Modal'
import { SharePosterModal } from '../components/SharePosterModal'
import { CommunityPublishModal } from '../components/CommunityPublishModal'
import { RingMotif } from '../components/RingMotif'
export function WorkDetailPage() {
  const { workId } = useParams()
  const navigate = useNavigate()
  const works = useAppStore((s) => s.works)
  const favorites = useAppStore((s) => s.favorites)
  const toggleFavorite = useAppStore((s) => s.toggleFavorite)
  const deleteWork = useAppStore((s) => s.deleteWork)
  const work = useMemo(() => {
    if (!workId) return null
    return OFFICIAL_WORKS.find((w) => w.id === workId) ?? works.find((w) => w.id === workId) ?? getCachedSharedWork(workId)
  }, [workId, works])
  const [mode, setMode] = useState<'silhouette' | 'color'>('silhouette')
  const [copied, setCopied] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [posterOpen, setPosterOpen] = useState(false)
  const [communityOpen, setCommunityOpen] = useState(false)
  const related = useMemo(() => {
    if (!work) return []
    const all = [...OFFICIAL_WORKS, ...works]
    const same = all.filter((w) => w.id !== work.id && w.category === work.category)
    const others = all.filter((w) => w.id !== work.id && w.category !== work.category)
    return [...same, ...others].slice(0, 4)
  }, [work, works])
  if (!work) {
    return (
      <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
        <span className="flex h-20 w-20 items-center justify-center rounded-full bg-paper-deep text-ink-soft">
          <Sparkles size={30} />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold text-ink">{t('没有找到这个作品')}</h1>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">{t('它可能已经被作者删除，或者这个分享链接已经失效。')}</p>
        <Link to="/gallery" className="btn btn-primary mt-6">
          <ArrowLeft size={16} /> {t('返回作品图鉴')}{' '}
        </Link>
      </div>
    )
  }
  const style = categoryStyle(work.category)
  const encoded = encodeWork(work)
  const challengePath = `/challenge?work=${encoded}`
  const isFavorite = favorites.includes(work.id)
  const isUser = work.source === 'user'
  const isShared = work.source === 'shared'
  const sourceLabel = isUser ? t('我的作品') : isShared ? t('朋友分享') : t('官方精选')
  const handleCopy = async () => {
    const ok = await copyText(buildChallengeUrl(work))
    setCopied(ok)
    window.setTimeout(() => setCopied(false), 2200)
  }
  const handleDelete = () => {
    deleteWork(work.id)
    setDeleteOpen(false)
    navigate('/profile?tab=works')
  }
  return (
    <div className="container-page pb-16 pt-6 sm:pt-8">
      <Breadcrumbs
        className="mb-4"
        items={[
          {
            name: t('首页'),
            to: '/',
          },
          {
            name: t('作品图鉴'),
            to: '/gallery',
          },
          {
            name: work.title,
          },
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/gallery" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted transition-colors hover:text-ink">
          <ArrowLeft size={15} /> {t('返回作品图鉴')}{' '}
        </Link>
        <span className="text-xs font-medium text-muted">
          {t('作品编号 ·')} {work.id.slice(0, 18)}
        </span>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
        {/* Preview */}
        <section className="lg:sticky lg:top-24">
          <div className="card overflow-hidden p-3 sm:p-4">
            <div
              className="relative flex min-h-[380px] items-center justify-center overflow-hidden rounded-[26px] p-6 sm:min-h-[480px] sm:p-10"
              style={{
                backgroundColor: style.tint,
              }}
            >
              <div className="absolute inset-0 dotted-bg opacity-35" />
              <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 opacity-50">
                <RingMotif className="h-full w-full animate-spin-slow" thickness={22} gap={6} />
              </div>

              <div className="absolute left-4 top-4 z-10 flex items-center gap-2 rounded-full border border-line bg-white/90 px-3.5 py-2 text-xs font-bold text-ink shadow-soft backdrop-blur">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: style.color,
                  }}
                />
                {mode === 'silhouette' ? t('剪影模式 · 挑战时看到的样子') : t('完整作品 · 配色与分割线')}
              </div>

              <div className="absolute right-4 top-4 z-10 flex items-center gap-1 rounded-full border border-line bg-white/90 p-1 shadow-soft backdrop-blur">
                <button
                  type="button"
                  onClick={() => setMode('silhouette')}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-bold transition-all',
                    mode === 'silhouette' ? 'bg-ink text-white' : 'text-ink-soft hover:text-ink',
                  )}
                >
                  <Eye size={13} /> {t('剪影')}{' '}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('color')}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-bold transition-all',
                    mode === 'color' ? 'bg-ink text-white' : 'text-ink-soft hover:text-ink',
                  )}
                >
                  <Palette size={13} /> {t('完整作品')}{' '}
                </button>
              </div>

              <div className="relative h-[300px] w-full max-w-[440px] sm:h-[380px]">
                <div className={cn('absolute inset-0 transition-all duration-500', mode === 'silhouette' ? 'scale-100 opacity-100' : 'scale-95 opacity-0')}>
                  <Silhouette pieces={work.pieces} mode="silhouette" padding={6} />
                </div>
                <div className={cn('absolute inset-0 transition-all duration-500', mode === 'color' ? 'scale-100 opacity-100' : 'scale-95 opacity-0')}>
                  <Silhouette pieces={work.pieces} mode="color" padding={6} strokeWidth={2} />
                </div>
              </div>

              <div className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/85 px-4 py-1.5 text-[11.5px] font-semibold text-ink-soft shadow-soft backdrop-blur">
                {mode === 'silhouette' ? t('点击右上角「完整作品」，看看七块板如何填满它') : t('这就是作者为它选择的七种颜色')}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-2 pb-1 pt-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Play size={13} /> {formatCount(work.plays)} {t('次挑战')}{' '}
                </span>
                <span className="text-line-strong">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Heart size={13} /> {formatCount(work.likes + (isFavorite ? 1 : 0))} {t('人喜欢')}{' '}
                </span>
                <span className="text-line-strong">·</span>
                <span>{formatDateShort(work.createdAt)}</span>
              </div>
              <span className="text-[11px] font-semibold text-muted">{t('7 块标准板 · 无重叠')}</span>
            </div>
          </div>
        </section>

        {/* Info */}
        <section>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="chip"
              style={{
                backgroundColor: style.tint,
                color: style.color,
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{
                  backgroundColor: style.color,
                }}
              />
              {categoryLabel(work.category)}
            </span>
            <span className="chip bg-paper-deep text-ink-soft">{sourceLabel}</span>
            {isShared && (
              <span className="chip bg-brand-yellow/20 text-ink">
                <Share2 size={12} /> {t('来自分享链接')}{' '}
              </span>
            )}
          </div>

          <h1 className="display mt-4 text-[36px] text-ink sm:text-[46px]">{work.title}</h1>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-full text-[13px] font-extrabold text-white"
              style={{
                backgroundColor: style.color,
              }}
            >
              {authorLabel(work.author).slice(0, 1)}
            </span>
            <div>
              <div className="text-[14px] font-bold text-ink">{authorLabel(work.author)}</div>
              <div className="text-[11px] font-medium text-muted">{isUser ? t('七巧世界创作者') : isShared ? t('通过挑战链接分享') : t('七巧世界编辑部')}</div>
            </div>
            <span className="ml-1 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-ink-soft shadow-soft">
              <span
                style={{
                  color: style.color,
                }}
              >
                <DifficultyDots level={work.difficulty ?? 3} />
              </span>
              {t('难度 ·')} {difficultyLabel(work.difficulty ?? 3)}
            </span>
          </div>

          <p className="mt-5 text-[15.5px] leading-[1.85] text-ink-soft">
            {work.description || t('一个由七块标准板组成的图形。先看剪影，再用七块板把它完整还原出来。')}
          </p>

          <div className="mt-7 flex flex-wrap gap-2.5">
            <Link to={challengePath} className="btn btn-primary btn-lg">
              <Play size={17} fill="currentColor" /> {t('直接挑战')}{' '}
            </Link>
            <button
              type="button"
              onClick={() => toggleFavorite(work.id)}
              className={cn(
                'btn btn-lg border',
                isFavorite ? 'border-brand-pink bg-brand-pink/10 text-brand-pink' : 'border-line-strong bg-white text-ink hover:border-ink',
              )}
            >
              <Heart size={17} fill={isFavorite ? 'currentColor' : 'transparent'} />
              {isFavorite ? t('已收藏') : t('收藏')}
            </button>
            <button type="button" onClick={handleCopy} className="btn btn-outline btn-lg">
              {copied ? <Check size={17} /> : <Copy size={17} />}
              {copied ? t('挑战链接已复制') : t('分享挑战')}
            </button>
            <button type="button" onClick={() => setPosterOpen(true)} className="btn btn-outline btn-lg">
              <ImageIcon size={17} /> {t('生成分享图')}
            </button>
          </div>

          {isUser && (
            <div className="mt-3 flex flex-wrap gap-2.5">
              <Link to={`/create?work=${work.id}`} className="btn btn-soft btn-sm">
                <Pencil size={14} /> {t('编辑作品')}{' '}
              </Link>
              <button type="button" onClick={() => setCommunityOpen(true)} className="btn btn-soft btn-sm">
                <Globe2 size={14} /> {t('发布到剪影广场')}{' '}
              </button>
              <button type="button" onClick={() => setDeleteOpen(true)} className="btn btn-soft btn-sm text-brand-orange hover:bg-brand-orange/10">
                <Trash2 size={14} /> {t('删除作品')}{' '}
              </button>
            </div>
          )}

          {isShared && (
            <div className="mt-3">
              <Link to="/create" className="btn btn-soft btn-sm">
                <Pencil size={14} /> {t('我也要创作一个')}{' '}
              </Link>
            </div>
          )}

          {/* Challenge steps */}
          <div className="card mt-8 p-5 sm:p-6">
            <h3 className="text-[15px] font-bold text-ink">{t('挑战规则')}</h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                {
                  no: '01',
                  title: t('观察剪影'),
                  text: t('先看整体轮廓、尖角与凹口，不要急着放第一块。'),
                },
                {
                  no: '02',
                  title: t('拼出轮廓'),
                  text: t('七块板全部使用、互不重叠，拖到附近会自动吸附。'),
                },
                {
                  no: '03',
                  title: t('揭晓作品'),
                  text: t('还原成功后，就能看到作者为它选择的完整配色。'),
                },
              ].map((step) => (
                <div key={step.no} className="rounded-2xl bg-paper px-4 py-3.5">
                  <div
                    className="text-[11px] font-extrabold tracking-[0.12em]"
                    style={{
                      color: style.color,
                    }}
                  >
                    {step.no}
                  </div>
                  <div className="mt-1 text-[13.5px] font-bold text-ink">{step.title}</div>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">{step.text}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Data row */}
          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-[22px] border border-line bg-white px-4 py-4 shadow-soft">
              <div className="text-[11px] font-semibold text-muted">{t('挑战次数')}</div>
              <div className="mt-1 text-[22px] font-extrabold tabular-nums text-ink">{formatCount(work.plays)}</div>
            </div>
            <div className="rounded-[22px] border border-line bg-white px-4 py-4 shadow-soft">
              <div className="text-[11px] font-semibold text-muted">{t('喜欢')}</div>
              <div className="mt-1 text-[22px] font-extrabold tabular-nums text-ink">{formatCount(work.likes + (isFavorite ? 1 : 0))}</div>
            </div>
            <div className="rounded-[22px] border border-line bg-white px-4 py-4 shadow-soft">
              <div className="text-[11px] font-semibold text-muted">{t('拼块')}</div>
              <div className="mt-1 text-[22px] font-extrabold tabular-nums text-ink">7 / 7</div>
            </div>
          </div>
        </section>
      </div>

      {/* Related */}
      {related.length > 0 && (
        <section className="mt-20">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <span className="eyebrow">
                <span className="h-2 w-2 rounded-full bg-brand-blue" /> More to explore
              </span>
              <h2 className="mt-3 text-[28px] font-extrabold tracking-[-0.03em] text-ink sm:text-[34px]">{t('继续逛逛')}</h2>
            </div>
            <Link to="/gallery" className="link-underline self-start text-[14px] sm:self-auto">
              {t('查看全部作品')} <ArrowRight size={15} />
            </Link>
          </div>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((w) => (
              <WorkCard key={w.id} work={w} compact />
            ))}
          </div>
        </section>
      )}

      <SharePosterModal open={posterOpen} onClose={() => setPosterOpen(false)} work={work} />
      <CommunityPublishModal open={communityOpen} onClose={() => setCommunityOpen(false)} work={work} />

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} className="max-w-sm text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-orange/12 text-brand-orange">
          <Trash2 size={22} />
        </span>
        <h2 className="mt-4 text-[22px] font-extrabold tracking-[-0.02em] text-ink">{t('删除这个作品？')}</h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">
          「{work.title}
          {t('」将从你的作品集中移除，收藏记录也会一并删除。此操作无法撤销。')}{' '}
        </p>
        <div className="mt-6 flex gap-2.5">
          <button type="button" className="btn btn-outline flex-1" onClick={() => setDeleteOpen(false)}>
            {t('再想想')}{' '}
          </button>
          <button type="button" className="btn flex-1 bg-brand-orange text-white hover:bg-[#e0783b]" onClick={handleDelete}>
            {t('确认删除')}{' '}
          </button>
        </div>
      </Modal>
    </div>
  )
}
