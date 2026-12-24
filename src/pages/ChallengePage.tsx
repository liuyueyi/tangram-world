import { t } from '../i18n'
import { useMemo } from 'react'
import { Link, useSearchParams } from '../i18n/router'
import { ArrowLeft, Images } from 'lucide-react'
import { GameScreen } from '../components/game/GameScreen'
import { useAppStore } from '../store/useAppStore'
import { centerSharedPieces, decodeWork, encodeWork } from '../utils/share'
export function ChallengePage() {
  const [params] = useSearchParams()
  const encoded = params.get('work') ?? ''
  const works = useAppStore((s) => s.works)
  const decoded = useMemo(() => (encoded ? decodeWork(encoded) : null), [encoded])

  // 如果这条挑战链接正好对应本地的某件作品，就使用本地记录（保留作者身份与挑战次数）
  const work = useMemo(() => {
    if (!decoded) return null
    const local = works.find((w) => w.source === 'user' && encodeWork(w) === encoded)
    // 本地作品保留作者身份与挑战次数，但坐标统一居中到画布目标区
    return local ? { ...local, pieces: centerSharedPieces(local.pieces) } : decoded
  }, [decoded, encoded, works])
  if (!work) {
    return (
      <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
        <span className="flex h-20 w-20 items-center justify-center rounded-full bg-paper-deep text-ink-soft">
          <Images size={32} />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold text-ink">{t('这个挑战链接似乎不完整')}</h1>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
          {t('链接里的作品数据可能被截断了。你可以回到作品图鉴，挑选一个喜欢的图形直接发起挑战。')}{' '}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to="/gallery" className="btn btn-primary">
            {t('去作品图鉴')}{' '}
          </Link>
          <Link to="/create" className="btn btn-outline">
            {t('自己创作一个')}{' '}
          </Link>
        </div>
      </div>
    )
  }
  return (
    <div>
      <div className="container-page pt-4">
        <Link to="/gallery" className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
          <ArrowLeft size={14} /> {t('返回作品图鉴')}{' '}
        </Link>
      </div>
      <GameScreen
        key={work.id}
        mode="challenge"
        work={work}
        crumbs={[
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
    </div>
  )
}
