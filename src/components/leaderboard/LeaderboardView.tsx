import { Clock, Crown, Footprints, Users } from 'lucide-react'
import { t } from '../../i18n'
import { formatLeaderboardTime, type LeaderboardData, type LeaderboardItem } from '../../lib/leaderboardApi'
import { cn } from '../../utils/format'

interface LeaderboardListProps {
  items: LeaderboardItem[]
  kind: 'time' | 'moves'
  compact?: boolean
}

export function LeaderboardList({ items, kind, compact = false }: LeaderboardListProps) {
  if (!items.length) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-paper/60 px-4 py-9 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-yellow/25 text-[#C89212]">
          <Crown size={22} />
        </div>
        <p className="mt-3 text-sm font-bold text-ink">{t('虚位以待，等你来拿第 1 名')}</p>
        <p className="mt-1 text-xs text-muted">{t('完成这一关后提交成绩，即可登上榜首')}</p>
      </div>
    )
  }

  return (
    <ol className={compact ? 'space-y-1' : 'space-y-1.5'}>
      {items.map((item) => {
        const medalColor =
          item.rank === 1 ? 'bg-brand-yellow text-ink' : item.rank === 2 ? 'bg-[#E8EAEE] text-ink' : item.rank === 3 ? 'bg-[#F5D7B8] text-[#7C4A1D]' : 'bg-paper-deep text-muted'
        return (
          <li
            key={`${item.rank}-${item.playerName}`}
            className={cn(
              'flex items-center rounded-2xl border px-3 transition-colors',
              compact ? 'gap-2 py-1' : 'gap-2.5 py-2.5',
              item.isMe ? 'border-brand-blue/50 bg-brand-blue/8' : 'border-transparent bg-paper/70',
            )}
          >
            <span
              className={cn(
                'flex shrink-0 items-center justify-center rounded-full font-extrabold tabular-nums',
                compact ? 'h-6 w-6 text-[11px]' : 'h-7 w-7 text-[12px]',
                medalColor,
              )}
            >
              {item.rank}
            </span>
            <span
              className={cn(
                'flex shrink-0 items-center justify-center rounded-full font-extrabold text-white',
                compact ? 'h-7 w-7 text-[11px]' : 'h-8 w-8 text-[12px]',
              )}
              style={{ backgroundColor: item.avatarColor }}
            >
              {item.playerName.slice(0, 1)}
            </span>
            {compact ? (
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="truncate text-[12.5px] font-bold text-ink">{item.playerName}</span>
                {item.isGuest && (
                  <span className="shrink-0 rounded-full bg-paper-deep px-1.5 py-0.5 text-[10px] font-semibold text-muted">{t('游客')}</span>
                )}
                {item.isMe && (
                  <span className="shrink-0 rounded-full bg-brand-blue px-1.5 py-0.5 text-[10px] font-bold text-white">{t('我')}</span>
                )}
                <span className="shrink-0 text-[10.5px] font-medium text-muted">
                  {kind === 'time' ? t('{p0} 步', { p0: item.moves }) : formatLeaderboardTime(item.timeMs)}
                </span>
              </div>
            ) : (
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[13px] font-bold text-ink">{item.playerName}</span>
                  {item.isGuest && (
                    <span className="shrink-0 rounded-full bg-paper-deep px-1.5 py-0.5 text-[10px] font-semibold text-muted">{t('游客')}</span>
                  )}
                  {item.isMe && (
                    <span className="shrink-0 rounded-full bg-brand-blue px-1.5 py-0.5 text-[10px] font-bold text-white">{t('我')}</span>
                  )}
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-muted">
                  {kind === 'time' ? t('{p0} 步', { p0: item.moves }) : formatLeaderboardTime(item.timeMs)}
                </div>
              </div>
            )}
            <div className="shrink-0 text-right">
              <div className={cn('font-extrabold tabular-nums text-ink', compact ? 'text-[13px]' : 'text-[13.5px]')}>
                {kind === 'time' ? formatLeaderboardTime(item.timeMs) : t('{p0} 步', { p0: item.moves })}
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export function LeaderboardTabs({
  data,
  kind,
  onChangeKind,
  limit = 20,
  compact = false,
  hideMyBest = false,
}: {
  data: LeaderboardData
  kind: 'time' | 'moves'
  onChangeKind: (k: 'time' | 'moves') => void
  limit?: number
  compact?: boolean
  hideMyBest?: boolean
}) {
  return (
    <div>
      <div className={cn('flex items-center justify-between gap-2', compact ? 'mb-1.5' : 'mb-3')}>
        <div className={cn('inline-flex rounded-full bg-paper-deep', compact ? 'p-0.5' : 'p-1')}>
          <button
            type="button"
            onClick={() => onChangeKind('time')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full font-bold transition-all',
              compact ? 'px-3 py-1 text-[12px]' : 'px-3.5 py-1.5 text-[12.5px]',
              kind === 'time' ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink',
            )}
          >
            <Clock size={compact ? 13 : 14} className="text-brand-blue" /> {t('耗时榜')}
          </button>
          <button
            type="button"
            onClick={() => onChangeKind('moves')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full font-bold transition-all',
              compact ? 'px-3 py-1 text-[12px]' : 'px-3.5 py-1.5 text-[12.5px]',
              kind === 'moves' ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink',
            )}
          >
            <Footprints size={compact ? 13 : 14} className="text-brand-green" /> {t('步数榜')}
          </button>
        </div>
        <span className={cn('inline-flex items-center gap-1 font-semibold text-muted', compact ? 'text-[11px]' : 'text-[11.5px]')}>
          <Users size={compact ? 12 : 13} /> {t('{p0} 人上榜', { p0: data.total })}
        </span>
      </div>
      <LeaderboardList items={(kind === 'time' ? data.time : data.moves).slice(0, limit)} kind={kind} compact={compact} />
      {data.me && !hideMyBest && (
        <div className="mt-3 rounded-2xl bg-paper px-3.5 py-2.5 text-[11.5px] leading-relaxed text-ink-soft">
          <span className="font-bold text-ink">{t('我的最佳')}</span>：{t('耗时榜第 {p0} 名', { p0: data.me.timeRank })}（
          {formatLeaderboardTime(data.me.bestTimeMs)}） · {t('步数榜第 {p0} 名', { p0: data.me.movesRank })}（
          {t('{p0} 步', { p0: data.me.bestMoves })}）
        </div>
      )}
    </div>
  )
}

export function DualLeaderboardColumns({ data, limit = 15 }: { data: LeaderboardData; limit?: number }) {
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <section className="rounded-2xl border border-line bg-white p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-ink">
          <Clock size={16} className="text-brand-blue" /> {t('耗时榜 · 用时越短越靠前')}
          <span className="ml-auto text-[11px] font-medium text-muted">{t('共 {p0} 人', { p0: data.total })}</span>
        </h3>
        <LeaderboardList items={data.time.slice(0, limit)} kind="time" />
      </section>
      <section className="rounded-2xl border border-line bg-white p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-ink">
          <Footprints size={16} className="text-brand-green" /> {t('步数榜 · 步数越少越靠前')}
          <span className="ml-auto text-[11px] font-medium text-muted">{t('共 {p0} 人', { p0: data.total })}</span>
        </h3>
        <LeaderboardList items={data.moves.slice(0, limit)} kind="moves" />
      </section>
    </div>
  )
}
