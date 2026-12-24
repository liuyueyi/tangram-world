import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, CircleAlert, Copy, Download, ExternalLink, Image as ImageIcon, Link2 } from 'lucide-react'
import { useNavigate } from '../i18n/router'
import { Modal } from './Modal'
import { buildChallengeUrl, copyText, encodeWork } from '../utils/share'
import {
  buildPosterSvg,
  copyPosterImage,
  downloadPoster,
  POSTER_RATIOS,
  POSTER_STYLES,
  type PosterRatio,
  type PosterScore,
  type PosterStyle,
  type PosterWork,
} from '../utils/sharePoster'
import { categoryStyle } from '../data/styles'
import { t } from '../i18n'
import { useLocale } from '../i18n/I18nProvider'
import { cn } from '../utils/format'

interface SharePosterModalProps {
  open: boolean
  onClose: () => void
  work: PosterWork | null
  /** 闯关成功后分享时传入成绩，海报会展示耗时 / 步数 / 星级供朋友对比 */
  score?: PosterScore | null
}

type BusyKind = 'download' | 'copyImage' | 'copyLink' | null

function swatchBackground(style: PosterStyle, accent: string): string {
  switch (style) {
    case 'paper':
      return '#FBFAF7'
    case 'ink':
      return 'linear-gradient(135deg,#14161D,#2A3042)'
    case 'candy':
      return 'linear-gradient(135deg,#EAF0FD,#E8F5EC,#FDF0E8,#FCF6DF,#F2ECFC,#FDEDF3)'
    case 'split':
      return `linear-gradient(180deg, ${accent} 0 55%, #FBFAF7 55% 100%)`
  }
}

const RATIO_ICON: Record<PosterRatio, string> = {
  poster: 'h-4 w-3',
  square: 'h-3.5 w-3.5',
  wide: 'h-2.5 w-4',
}

export function SharePosterModal({ open, onClose, work, score }: SharePosterModalProps) {
  const locale = useLocale()
  const navigate = useNavigate()
  const [style, setStyle] = useState<PosterStyle>('paper')
  const [ratio, setRatio] = useState<PosterRatio>('poster')
  const [busy, setBusy] = useState<BusyKind>(null)
  const [copied, setCopied] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null)
  const noticeTimer = useRef<number | null>(null)

  const url = useMemo(() => (open && work ? buildChallengeUrl(work) : ''), [open, work])
  const encoded = useMemo(() => (open && work ? encodeWork(work) : ''), [open, work])
  // 成绩只影响海报展示，不写进挑战链接与二维码
  const posterWork = useMemo<PosterWork | null>(() => (work && score ? { ...work, score } : work), [work, score])
  const poster = useMemo(
    () => (open && posterWork && url ? buildPosterSvg({ work: posterWork, url, style, ratio, locale }) : null),
    [open, posterWork, url, style, ratio, locale],
  )
  const previewUrl = useMemo(() => {
    if (!poster) return ''
    return URL.createObjectURL(new Blob([poster.svg], { type: 'image/svg+xml;charset=utf-8' }))
  }, [poster])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  useEffect(() => {
    if (!open) {
      setNotice(null)
      setBusy(null)
      setCopied(false)
    }
  }, [open])

  useEffect(() => {
    return () => {
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    }
  }, [])

  const showNotice = (text: string, tone: 'ok' | 'warn' = 'ok') => {
    setNotice({ tone, text })
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2600)
  }

  const handleDownload = async () => {
    if (!work || !url || busy) return
    setBusy('download')
    try {
      await downloadPoster({ work: posterWork ?? work, url, style, ratio, locale })
      showNotice(t('已开始下载分享图'))
    } catch (err) {
      showNotice((err as Error).message || t('下载失败，请重试'), 'warn')
    } finally {
      setBusy(null)
    }
  }

  const handleCopyImage = async () => {
    if (!work || !url || busy) return
    setBusy('copyImage')
    try {
      const ok = await copyPosterImage({ work: posterWork ?? work, url, style, ratio, locale })
      if (ok) showNotice(t('图片已复制，可直接粘贴分享'))
      else showNotice(t('当前浏览器不支持复制图片，请使用下载分享图'), 'warn')
    } catch (err) {
      showNotice((err as Error).message || t('复制图片失败，请重试'), 'warn')
    } finally {
      setBusy(null)
    }
  }

  const handleCopyLink = async () => {
    if (!url || busy) return
    setBusy('copyLink')
    try {
      const ok = await copyText(url)
      if (ok) {
        setCopied(true)
        showNotice(t('挑战链接已复制'))
        window.setTimeout(() => setCopied(false), 2200)
      } else {
        showNotice(t('复制失败，请手动选择链接复制'), 'warn')
      }
    } finally {
      setBusy(null)
    }
  }

  const handleOpenPreview = () => {
    if (!encoded) return
    onClose()
    navigate(`/challenge?work=${encoded}`)
  }

  const accent = work ? categoryStyle(work.category).color : '#B18CE8'

  return (
    <Modal open={open && !!work} onClose={onClose} className="max-w-6xl p-5 sm:p-6">
      {work && poster && (
        <div className="relative">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pr-10">
            <div className="flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-brand-purple" />
              <h2 className="text-[22px] font-extrabold tracking-[-0.03em] text-ink sm:text-[25px]">{t('做一张挑战分享图')}</h2>
            </div>
            <p className="text-[12px] text-muted">{t('右下角自带二维码，朋友扫码即可直达挑战页')}</p>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
            {/* 预览：高度随视口自适应，居中展示完整海报 */}
            <div className="flex items-center justify-center rounded-[24px] bg-paper p-3 sm:p-4">
              <img
                src={previewUrl}
                alt={t('挑战分享图预览')}
                className="max-h-[min(66vh,620px)] w-auto max-w-full rounded-[16px] shadow-lift"
              />
            </div>

            {/* 紧凑控制面板：一屏内完整显示，无需滚动 */}
            <div className="flex flex-col gap-2.5">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11.5px] font-bold text-ink-soft">{t('海报风格')}</span>
                  <span className="text-[11px] font-semibold text-muted">
                    {POSTER_STYLES.find((s) => s.id === style) ? t(POSTER_STYLES.find((s) => s.id === style)!.label) : ''}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {POSTER_STYLES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setStyle(item.id)}
                      className={cn(
                        'flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[12px] font-bold transition-all',
                        style === item.id ? 'border-ink bg-white text-ink shadow-soft' : 'border-line bg-white/70 text-ink-soft hover:border-line-strong hover:text-ink',
                      )}
                      aria-pressed={style === item.id}
                    >
                      <span
                        className="h-5 w-5 shrink-0 rounded-[7px] border border-black/10"
                        style={{ background: swatchBackground(item.id, accent) }}
                      />
                      {t(item.label)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11.5px] font-bold text-ink-soft">{t('图片尺寸')}</span>
                  <span className="text-[11px] font-semibold tabular-nums text-muted">{poster.width} × {poster.height}</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {POSTER_RATIOS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRatio(item.id)}
                      className={cn(
                        'flex flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 transition-all',
                        ratio === item.id ? 'border-ink bg-white text-ink shadow-soft' : 'border-line bg-white/70 text-ink-soft hover:border-line-strong hover:text-ink',
                      )}
                      aria-pressed={ratio === item.id}
                    >
                      <span className={cn('rounded-[3px] border-2 border-current', RATIO_ICON[item.id])} />
                      <span className="text-[11.5px] font-bold">{t(item.label)}</span>
                      <span className="text-[10px] font-semibold tabular-nums text-muted">{item.size}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button type="button" onClick={handleDownload} disabled={busy !== null} className="btn btn-primary w-full">
                  <Download size={16} /> {t('下载分享图')}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={handleCopyImage} disabled={busy !== null} className="btn btn-outline btn-sm">
                    <ImageIcon size={14} /> {t('复制图片')}
                  </button>
                  <button type="button" onClick={handleOpenPreview} disabled={!encoded} className="btn btn-outline btn-sm">
                    <ExternalLink size={14} /> {t('打开挑战页预览')}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11.5px] font-bold text-ink-soft" htmlFor="poster-challenge-link">
                  {t('挑战链接')}{' '}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="poster-challenge-link"
                    readOnly
                    value={url}
                    onFocus={(e) => e.currentTarget.select()}
                    className="field min-w-0 flex-1 truncate text-[12px] text-ink-soft"
                  />
                  <button type="button" onClick={handleCopyLink} disabled={busy !== null} className="btn btn-primary btn-sm shrink-0">
                    {copied || busy === 'copyLink' ? <Check size={14} /> : <Link2 size={14} />}
                    {copied ? t('已复制') : t('复制')}
                  </button>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  {t('链接已压缩成紧凑格式，包含完整的作品几何数据，不需要登录即可打开。')}{' '}
                </p>
              </div>

              <div className="rounded-2xl bg-paper px-3.5 py-2 text-[11px] leading-relaxed text-muted">
                <div className="flex items-center gap-1.5 font-bold text-ink-soft">
                  <Copy size={12} /> {t('分享图里已经藏好入口')}
                </div>
                <p className="mt-1">{t('二维码已写入这条挑战链接，朋友长按识别或扫码即可打开同一道题；下载 PNG 发到微信、朋友圈或小红书都很清晰。')}</p>
              </div>
            </div>
          </div>

          {/* 悬浮提示条：不占据布局高度，避免撑高弹窗 */}
          {notice && (
            <div
              className={cn(
                'pointer-events-none absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-[12px] font-semibold shadow-lift',
                notice.tone === 'ok' ? 'bg-[#2f7d54] text-white' : 'bg-[#a5562a] text-white',
              )}
            >
              {notice.tone === 'ok' ? <Check size={14} className="shrink-0" /> : <CircleAlert size={14} className="shrink-0" />}
              <span>{notice.text}</span>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
