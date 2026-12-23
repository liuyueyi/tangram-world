import type { DailyRecord, LevelProgress, WorkRecord } from '../engine/types'
import { achievementText } from '../i18n/content'

export interface Achievement {
  id: string
  title: string
  description: string
  icon: 'sparkles' | 'compass' | 'bird' | 'palette' | 'calendar' | 'library'
  color: string
  tint: string
  unlocked: boolean
  progress: number
  target: number
  unit: string
}

function localizedAchievement(base: Omit<Achievement, 'title' | 'description' | 'unit'>, title: string, description: string, unit: string): Achievement {
  return {
    ...base,
    get title() {
      return achievementText(base.id, 'title', title)
    },
    get description() {
      return achievementText(base.id, 'description', description)
    },
    get unit() {
      return achievementText(base.id, 'unit', unit)
    },
  }
}

export function computeAchievements(progress: Record<string, LevelProgress>, works: WorkRecord[], dailyRecords: Record<string, DailyRecord>): Achievement[] {
  const completed = Object.values(progress).filter((p) => p.completed)
  const completedCount = completed.length
  const animalDone = Object.entries(progress).filter(([id, p]) => id.startsWith('ani-') && p.completed).length
  const userWorks = works.filter((w) => w.source === 'user').length
  const dailyDone = Object.values(dailyRecords).filter((d) => d.completed).length

  return [
    localizedAchievement(
      { id: 'first', icon: 'sparkles', color: '#5B8DEF', tint: '#EAF0FD', unlocked: completedCount >= 1, progress: Math.min(1, completedCount), target: 1 },
      '初次拼装',
      '完成第一道谜题',
      '题',
    ),
    localizedAchievement(
      {
        id: 'explorer',
        icon: 'compass',
        color: '#5DBB80',
        tint: '#E8F5EC',
        unlocked: completedCount >= 20,
        progress: Math.min(20, completedCount),
        target: 20,
      },
      '几何探索者',
      '完成 20 道题',
      '题',
    ),
    localizedAchievement(
      { id: 'animal', icon: 'bird', color: '#EF8A4E', tint: '#FDF0E8', unlocked: animalDone >= 20, progress: Math.min(20, animalDone), target: 20 },
      '动物专家',
      '完成「动物世界」全部 20 关',
      '关',
    ),
    localizedAchievement(
      { id: 'creator', icon: 'palette', color: '#EF8FB4', tint: '#FDEDF3', unlocked: userWorks >= 10, progress: Math.min(10, userWorks), target: 10 },
      '创意大师',
      '发布 10 个作品',
      '个',
    ),
    localizedAchievement(
      { id: 'daily', icon: 'calendar', color: '#B18CE8', tint: '#F2ECFC', unlocked: dailyDone >= 7, progress: Math.min(7, dailyDone), target: 7 },
      '挑战达人',
      '完成 7 次每日挑战',
      '次',
    ),
    localizedAchievement(
      {
        id: 'collector',
        icon: 'library',
        color: '#F4CF4B',
        tint: '#FCF6DF',
        unlocked: completedCount >= 50,
        progress: Math.min(50, completedCount),
        target: 50,
      },
      '七巧收藏家',
      '收集 50 个图形',
      '个',
    ),
  ]
}
