import { t } from '../i18n'
import { useEffect, useMemo } from 'react'
import { Link, useSearchParams } from '../i18n/router'
import { ArrowLeft, Images } from 'lucide-react'
import { GameScreen } from '../components/game/GameScreen'
import { useAppStore } from '../store/useAppStore'
import { centerSharedPieces, decodeWork, encodeWork } from '../utils/share'
import { trackCommunityPlay } from '../lib/worksApi'
import { dateKey } from '../utils/format'

const WORK_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function ChallengePage() {
  const [params] = useSearchParams()
  const encoded = params.get('work') ?? ''
  const wid = params.get('wid') ?? ''
  const fromExplore = params.get('from') === 'explore' || WORK_ID_PATTERN.test(wid)
  const works = useAppStore((s) => s.works)
  const decoded = useMemo(() => (encoded ? decodeWork(encoded) : null), [encoded])

  // 来自剪影广场的挑战：进入时上报一次挑战次数（服务端按玩家每天去重）
  useEffect(() => {
    if (!WORK_ID_PATTERN.test(wid)) return
    const key = `tangram-community-played-${wid}-${dateKey()}`
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch {
      // sessionStorage 不可用时直接上报，由服务端去重
    }
    trackCommunityPlay(wid).catch(() => {
      // 统计失败不影响挑战体验
    })
  }, [wid])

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
        <Link
          to={fromExplore ? '/explore' : '/gallery'}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink"
        >
          <ArrowLeft size={14} /> {fromExplore ? t('返回剪影广场') : t('返回作品图鉴')}{' '}
        </Link>
      </div>
      <GameScreen
        key={work.id}
        mode="challenge"
        work={work}
        backTo={fromExplore ? '/explore' : undefined}
        crumbs={[
          {
            name: t('首页'),
            to: '/',
          },
          fromExplore
            ? {
                name: t('剪影广场'),
                to: '/explore',
              }
            : {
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
