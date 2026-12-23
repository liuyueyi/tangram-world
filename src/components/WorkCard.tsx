import { t } from '../i18n'
import { Link } from '../i18n/router'
import { ArrowUpRight, Heart, Play } from 'lucide-react'
import type { WorkRecord } from '../engine/types'
import { categoryStyle } from '../data/styles'
import { authorLabel, categoryLabel } from '../i18n/content'
import { cn, formatCount, difficultyLabel } from '../utils/format'
import { Silhouette } from './Silhouette'
import { DifficultyDots } from './Stars'
interface WorkCardProps {
  work: WorkRecord
  className?: string
  compact?: boolean
}
export function WorkCard({ work, className, compact = false }: WorkCardProps) {
  const style = categoryStyle(work.category)
  return (
    <Link
      to={`/gallery/${work.id}`}
      className={cn(
        'group flex flex-col overflow-hidden rounded-[28px] border border-line bg-white p-3 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lift',
        className,
      )}
    >
      <div
        className="relative overflow-hidden rounded-[22px]"
        style={{
          backgroundColor: style.tint,
          aspectRatio: compact ? '5 / 4' : '4 / 3',
        }}
      >
        <div className="absolute inset-0 p-5">
          <Silhouette pieces={work.pieces} mode="silhouette" className="transition-opacity duration-500 group-hover:opacity-0" />
        </div>
        <div className="absolute inset-0 p-5 opacity-0 transition-opacity duration-500 group-hover:opacity-100">
          <Silhouette pieces={work.pieces} mode="color" />
        </div>
        <span
          className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-bold backdrop-blur"
          style={{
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
        {work.source === 'user' && (
          <span className="absolute right-3 top-3 rounded-full bg-ink/85 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">{t('我的作品')} </span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-2 pb-1 pt-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-[17px] font-bold leading-snug tracking-[-0.01em] text-ink">{work.title}</h3>
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-paper-deep text-ink-soft transition-all duration-300 group-hover:bg-ink group-hover:text-white">
            <ArrowUpRight size={15} />
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted">
          <span className="inline-flex items-center gap-2">
            <span
              className="flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-extrabold text-white"
              style={{
                backgroundColor: style.color,
              }}
            >
              {work.author.slice(0, 1)}
            </span>
            {authorLabel(work.author)}
          </span>
          <span
            className="inline-flex items-center gap-1.5"
            title={t('难度：{p0}', {
              p0: difficultyLabel(work.difficulty ?? 3),
            })}
            style={{
              color: style.color,
            }}
          >
            <DifficultyDots level={work.difficulty ?? 3} />
          </span>
        </div>
        <div className="mt-3 flex items-center gap-4 border-t border-line/80 pt-3 text-xs font-medium text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Play size={13} /> {formatCount(work.plays)} {t('次挑战')}{' '}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Heart size={13} /> {formatCount(work.likes)}
          </span>
        </div>
      </div>
    </Link>
  )
}
