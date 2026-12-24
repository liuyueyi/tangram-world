import { useState } from 'react'
import { Check, Loader2, Send, Trophy } from 'lucide-react'
import { t } from '../../i18n'
import { formatLeaderboardTime, submitLeaderboardScore, type LeaderboardSubmitResponse } from '../../lib/leaderboardApi'
import type { PiecePlacement } from '../../engine/types'
import { useAuthStore } from '../../store/useAuthStore'
import { useAppStore } from '../../store/useAppStore'
import { LeaderboardTabs } from './LeaderboardView'

interface ScoreSubmitCardProps {
  levelId: string
  timeSeconds: number
  moves: number
  pieces: PiecePlacement[]
}

export function ScoreSubmitCard({ levelId, timeSeconds, moves, pieces }: ScoreSubmitCardProps) {
  const user = useAuthStore((s) => s.user)
  const backendAvailable = useAuthStore((s) => s.backendAvailable)
  const openLoginModal = useAuthStore((s) => s.openLoginModal)
  const localNickname = useAppStore((s) => s.settings.nickname)
  const updateSettings = useAppStore((s) => s.updateSettings)

  const [nickname, setNickname] = useState(localNickname)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<LeaderboardSubmitResponse | null>(null)
  const [kind, setKind] = useState<'time' | 'moves'>('time')

  const timeMs = Math.max(1, Math.round(timeSeconds * 1000))

  const handleSubmit = async () => {
    setBusy(true)
    setError(null)
    try {
      if (!user && nickname.trim()) updateSettings({ nickname: nickname.trim() })
      const res = await submitLeaderboardScore({
        levelId,
        timeMs,
        moves,
        pieces: pieces.map((p) => ({ id: p.id, x: p.x, y: p.y, rotation: p.rotation, flipped: p.flipped })),
        nickname: nickname.trim() || undefined,
      })
      setResult(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('提交失败，请稍后重试'))
    } finally {
      setBusy(false)
    }
  }

  if (!backendAvailable) return null

  return (
    <div className="mt-3 rounded-[18px] border border-line bg-paper/80 p-2.5 text-left">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-ink">
          <Trophy size={14} style={{ color: '#D9A81E' }} />
          {t('本关排行榜')}
        </div>
        <span className="text-[11.5px] font-semibold text-ink-soft">
          {t('本次')}：{formatLeaderboardTime(timeMs)} · {t('{p0} 步', { p0: moves })}
        </span>
      </div>

      {!result ? (
        <div className="mt-2 space-y-2">
          {user ? (
            <p className="text-[12px] leading-relaxed text-ink-soft">
              {t('将以账号昵称「{p0}」提交成绩（已校验拼块解法，同名次只保留你的最好成绩）', { p0: user.nickname })}
            </p>
          ) : (
            <div>
              <div className="flex items-center gap-2">
                <input
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value.slice(0, 14))}
                  placeholder={t('输入上榜昵称')}
                  maxLength={14}
                  className="field h-9 flex-1 text-[13px]"
                  aria-label={t('上榜昵称')}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSubmit()}
                  className="btn btn-primary h-9 shrink-0 px-3.5 text-[12.5px]"
                >
                  {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={13} />}
                  {t('上榜')}
                </button>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                {t('游客可直接上榜（会标注「游客」）。')}{' '}
                <button type="button" onClick={() => openLoginModal()} className="font-semibold text-brand-blue hover:underline">
                  {t('登录账号')}
                </button>{' '}
                {t('后成绩自动合并到账号名下。')}
              </p>
            </div>
          )}

          {user && (
            <button type="button" disabled={busy} onClick={() => void handleSubmit()} className="btn btn-primary h-9 w-full text-[12.5px]">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={13} />}
              {t('提交成绩上榜')}
            </button>
          )}

          {error && <p className="text-[11.5px] font-medium text-[#C0392B]">{error}</p>}
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl bg-brand-green/12 px-2.5 py-1.5 text-[11.5px] font-bold text-[#2E7D52]">
            <Check size={14} />
            <span>{t('成绩已上榜')}</span>
            <span className="font-semibold text-ink-soft">
              · {t('耗时榜第 {p0} 名', { p0: result.me?.timeRank ?? '-' })} · {t('步数榜第 {p0} 名', { p0: result.me?.movesRank ?? '-' })}
            </span>
          </div>
          <LeaderboardTabs data={result} kind={kind} onChangeKind={setKind} limit={3} compact hideMyBest />
        </div>
      )}
    </div>
  )
}
