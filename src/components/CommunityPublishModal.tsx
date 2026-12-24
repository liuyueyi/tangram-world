import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, ArrowRight, CheckCircle2, Globe2, Loader2, LogIn } from 'lucide-react'
import { Modal } from './Modal'
import { Silhouette } from './Silhouette'
import { useNavigate } from '../i18n/router'
import { encodeWork } from '../utils/share'
import { publishCommunityWork, type CommunityWork } from '../lib/worksApi'
import { ApiError } from '../lib/backend'
import { useAuthStore } from '../store/useAuthStore'
import { useAppStore } from '../store/useAppStore'
import { categoryStyle } from '../data/styles'
import { categoryLabel } from '../i18n/content'
import { difficultyLabel } from '../utils/format'
import type { PosterWork } from '../utils/sharePoster'
import { t } from '../i18n'

interface CommunityPublishModalProps {
  open: boolean
  onClose: () => void
  work: PosterWork | null
}

export function CommunityPublishModal({ open, onClose, work }: CommunityPublishModalProps) {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const openLoginModal = useAuthStore((s) => s.openLoginModal)
  const settingsNickname = useAppStore((s) => s.settings.nickname)
  const [nickname, setNickname] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ work: CommunityWork; duplicate: boolean } | null>(null)

  useEffect(() => {
    if (!open) return
    setNickname((work?.author || settingsNickname || '').trim())
    setBusy(false)
    setError(null)
    setResult(null)
  }, [open, work, settingsNickname])

  // 登录用户统一用账号昵称，游客用输入的署名，并写进 payload，保证挑战页显示的作者一致
  const effectiveAuthor = user ? user.nickname : nickname.trim() || work?.author || t('一位七巧玩家')
  const payload = useMemo(() => {
    if (!open || !work) return ''
    try {
      return encodeWork({ ...work, author: effectiveAuthor })
    } catch {
      return ''
    }
  }, [open, work, effectiveAuthor])

  const style = work ? categoryStyle(work.category) : null

  const handlePublish = async () => {
    if (busy || !work) return
    if (!payload) {
      setError(t('作品数据不完整，请回到创作工坊重新发布'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await publishCommunityWork({
        payload,
        nickname: user ? undefined : effectiveAuthor,
      })
      setResult({ work: res.work, duplicate: res.duplicate })
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null
      if (apiErr && (apiErr.code === 'BACKEND_UNAVAILABLE' || apiErr.code === 'NETWORK_ERROR')) {
        setError(t('当前环境无法连接在线剪影广场（需要部署在支持服务端的平台）。你仍可以复制挑战链接分享给朋友。'))
      } else {
        setError(err instanceof Error ? err.message : t('发布失败，请稍后重试'))
      }
    } finally {
      setBusy(false)
    }
  }

  const goExplore = () => {
    onClose()
    navigate('/explore')
  }

  return (
    <Modal open={open && !!work} onClose={onClose} className="max-w-md">
      {work && style && (
        <div>
          <div className="flex items-center gap-2.5 pr-8">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-purple/12 text-brand-purple">
              <Globe2 size={18} />
            </span>
            <div>
              <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-ink">{t('发布到剪影广场')}</h2>
              <p className="text-[12px] font-medium text-muted">{t('让所有玩家都来挑战你的剪影')}</p>
            </div>
          </div>

          {result ? (
            <div className="mt-5 text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-green/15 text-[#2E7D52]">
                <CheckCircle2 size={28} />
              </span>
              <h3 className="mt-3 text-[18px] font-extrabold text-ink">
                {result.duplicate ? t('这个剪影已经在广场里了') : t('已发布到剪影广场')}
              </h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">
                {result.duplicate
                  ? t('相同的剪影只会展示一次，其他玩家已经可以在广场里挑战它。')
                  : t('「{p0}」已出现在剪影广场，其他玩家看到的是黑色剪影，可以直接开始挑战。', { p0: result.work.title })}
              </p>
              <div className="mt-5 flex flex-col gap-2.5">
                <button type="button" className="btn btn-primary w-full" onClick={goExplore}>
                  <Globe2 size={15} /> {t('去剪影广场看看')} <ArrowRight size={15} />
                </button>
                <button type="button" className="btn btn-outline w-full" onClick={onClose}>
                  {t('留在这里')}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-4 flex items-center gap-4 rounded-2xl bg-paper p-3">
                <div
                  className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[18px] p-2.5"
                  style={{ backgroundColor: style.tint }}
                >
                  <Silhouette pieces={work.pieces} mode="silhouette" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-extrabold text-ink">{work.title}</div>
                  <div className="mt-1 text-[12px] font-medium text-muted">
                    {categoryLabel(work.category)} · {t('难度 ·')} {difficultyLabel(work.difficulty ?? 3)}
                  </div>
                  <div className="mt-1 text-[12px] font-semibold text-ink-soft">
                    {t('作者：{p0}', { p0: effectiveAuthor })}
                  </div>
                </div>
              </div>

              <p className="mt-3 text-[12.5px] leading-relaxed text-ink-soft">
                {t('发布后会出现在「剪影广场」，其他玩家看到的是黑色剪影，不剧透配色，可以直接用七块板挑战还原。')}{' '}
              </p>

              {user ? (
                <div className="mt-3 rounded-2xl bg-brand-blue/8 px-3.5 py-2.5 text-[12.5px] font-semibold text-ink-soft">
                  {t('将以账号昵称「{p0}」发布，成绩与作品归属你的账号。', { p0: user.nickname })}
                </div>
              ) : (
                <div className="mt-3">
                  <label htmlFor="community-publish-nickname" className="mb-1.5 block text-[12px] font-bold text-ink-soft">
                    {t('署名昵称')}
                  </label>
                  <input
                    id="community-publish-nickname"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value.slice(0, 14))}
                    maxLength={14}
                    placeholder={t('输入署名（最多 14 个字）')}
                    className="field h-10 text-[13px]"
                  />
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
                    {t('游客可直接发布（会标注「游客」）。')}{' '}
                    <button
                      type="button"
                      onClick={() => openLoginModal()}
                      className="inline-flex items-center gap-1 font-semibold text-brand-blue hover:underline"
                    >
                      <LogIn size={11} /> {t('登录账号')}
                    </button>{' '}
                    {t('后将以账号昵称发布并归属到账号。')}
                  </p>
                </div>
              )}

              {error && (
                <div className="mt-3 flex items-start gap-2 rounded-2xl bg-[#FDECEC] px-3.5 py-2.5 text-left text-[12.5px] font-medium text-[#C0392B]">
                  <AlertCircle size={15} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="mt-5 flex gap-2.5">
                <button type="button" className="btn btn-outline flex-1" onClick={onClose} disabled={busy}>
                  {t('取消')}
                </button>
                <button type="button" className="btn btn-primary flex-1" onClick={() => void handlePublish()} disabled={busy}>
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <Globe2 size={15} />}
                  {busy ? t('发布中…') : t('确认发布')}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  )
}
