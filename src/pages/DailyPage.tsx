import { t } from '../i18n'
import { GameScreen } from '../components/game/GameScreen'
import { getDailyLevel } from '../data/presets'
import { dateKey } from '../utils/format'
export function DailyPage() {
  const today = dateKey()
  const level = getDailyLevel(today)
  return (
    <GameScreen
      key={`daily-${today}`}
      mode="daily"
      level={level}
      dailyDate={today}
      crumbs={[
        {
          name: t('首页'),
          to: '/',
        },
        {
          name: t('每日挑战'),
        },
      ]}
    />
  )
}
