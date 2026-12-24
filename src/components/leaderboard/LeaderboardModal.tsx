import { useEffect, useState } from 'react'
import { ArrowRight, Loader2, Trophy } from 'lucide-react'
import { t } from '../../i18n'
import type { TangramLevel } from '../../engine/types'
import { fetchLeaderboard, type LeaderboardData } from '../../lib/leaderboardApi'
import { Modal } from '../Modal'
import { Silhouette } from '../Silhouette'
import { Link } from '../../i18n/router'
import { LeaderboardTabs } from './LeaderboardView'

interface LeaderboardModalProps {
  open: boolean
  onClose: () => void
  level: TangramLevel
}

export function LeaderboardModal({ open, onClose, level }: LeaderboardModalProps) {
  const [data, setData] = useState<LeaderboardData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [kind, setKind] = useState<'time' | 'moves'>('time')

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    setError(null)
    fetchLeaderboard(level.id)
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
  }, [open, level.id])

  return (
    <Modal open={open} onClose={onClose} className="max-w-lg">
      <div className="flex items-center gap-3.5 pr-6">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-paper-deep">
          <Silhouette pieces={level.solution} padding={5} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
            <Trophy size={12} className="text-[#D9A81E]" /> {t('本关排行榜')}
          </div>
          <h3 className="mt-0.5 truncate text-[20px] font-extrabold text-ink">{level.title}</h3>
        </div>
      </div>

      <div className="mt-5">
        {loading && (
          <div className="flex items-center justify-center py-12 text-muted">
            <Loader2 size={20} className="animate-spin" />
          </div>
        )}
        {error && !loading && (
          <div className="rounded-2xl bg-paper px-4 py-5 text-center text-[13px] leading-relaxed text-ink-soft">
            {error}
            <p className="mt-1 text-xs text-muted">{t('请确认当前环境已连接数据库服务。')}</p>
          </div>
        )}
        {data && !loading && <LeaderboardTabs data={data} kind={kind} onChangeKind={setKind} limit={15} />}
      </div>

      <div className="mt-4 flex justify-end border-t border-line pt-3">
        <Link
          to={`/leaderboard?level=${level.id}`}
          onClick={onClose}
          className="inline-flex items-center gap-1 text-[13px] font-bold text-brand-blue hover:underline"
        >
          {t('查看完整排行榜与更多关卡')} <ArrowRight size={14} />
        </Link>
      </div>
    </Modal>
  )
}
