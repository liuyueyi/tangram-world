import { t } from '../i18n'
import { Link, useParams } from '../i18n/router'
import { ArrowLeft } from 'lucide-react'
import { GameScreen } from '../components/game/GameScreen'
import { CHAPTERS, getChapterById, getLevelById } from '../data/localized'
import { PlayPage } from './PlayPage'
export function GamePage() {
  const { levelId } = useParams()
  // 章节拥有独立可索引路径：/play/geometry、/play/animals …
  if (levelId && CHAPTERS.some((c) => c.id === levelId)) {
    return <PlayPage chapterId={levelId} />
  }
  const level = getLevelById(levelId)
  if (!level) {
    return (
      <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
        <p className="text-6xl">🧩</p>
        <h1 className="mt-5 text-2xl font-extrabold text-ink">{t('没有找到这一关')}</h1>
        <p className="mt-2 text-sm text-muted">{t('关卡可能已经搬家，回到关卡列表重新选择吧。')}</p>
        <Link to="/play" className="btn btn-primary mt-6">
          <ArrowLeft size={16} /> {t('返回关卡列表')}{' '}
        </Link>
      </div>
    )
  }
  const chapter = getChapterById(level.chapterId)
  const chapterTitle = chapter?.title ?? t('七巧闯关')
  return (
    <GameScreen
      key={level.id}
      mode="campaign"
      level={level}
      crumbs={[
        {
          name: t('首页'),
          to: '/',
        },
        {
          name: t('玩七巧板'),
          to: '/play',
        },
        {
          name: chapterTitle,
          to: `/play/${level.chapterId}`,
        },
        {
          name: level.title,
        },
      ]}
    />
  )
}
