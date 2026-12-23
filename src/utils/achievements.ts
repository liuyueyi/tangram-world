import type { DailyRecord, LevelProgress, WorkRecord } from '../engine/types'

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

export function computeAchievements(
  progress: Record<string, LevelProgress>,
  works: WorkRecord[],
  dailyRecords: Record<string, DailyRecord>,
): Achievement[] {
  const completed = Object.values(progress).filter((p) => p.completed)
  const completedCount = completed.length
  const animalDone = Object.entries(progress).filter(([id, p]) => id.startsWith('ani-') && p.completed).length
  const userWorks = works.filter((w) => w.source === 'user').length
  const dailyDone = Object.values(dailyRecords).filter((d) => d.completed).length

  return [
    {
      id: 'first',
      title: '初次拼装',
      description: '完成第一道谜题',
      icon: 'sparkles',
      color: '#5B8DEF',
      tint: '#EAF0FD',
      unlocked: completedCount >= 1,
      progress: Math.min(1, completedCount),
      target: 1,
      unit: '题',
    },
    {
      id: 'explorer',
      title: '几何探索者',
      description: '完成 20 道题',
      icon: 'compass',
      color: '#5DBB80',
      tint: '#E8F5EC',
      unlocked: completedCount >= 20,
      progress: Math.min(20, completedCount),
      target: 20,
      unit: '题',
    },
    {
      id: 'animal',
      title: '动物专家',
      description: '完成「动物世界」全部 20 关',
      icon: 'bird',
      color: '#EF8A4E',
      tint: '#FDF0E8',
      unlocked: animalDone >= 20,
      progress: Math.min(20, animalDone),
      target: 20,
      unit: '关',
    },
    {
      id: 'creator',
      title: '创意大师',
      description: '发布 10 个作品',
      icon: 'palette',
      color: '#EF8FB4',
      tint: '#FDEDF3',
      unlocked: userWorks >= 10,
      progress: Math.min(10, userWorks),
      target: 10,
      unit: '个',
    },
    {
      id: 'daily',
      title: '挑战达人',
      description: '完成 7 次每日挑战',
      icon: 'calendar',
      color: '#B18CE8',
      tint: '#F2ECFC',
      unlocked: dailyDone >= 7,
      progress: Math.min(7, dailyDone),
      target: 7,
      unit: '次',
    },
    {
      id: 'collector',
      title: '七巧收藏家',
      description: '收集 50 个图形',
      icon: 'library',
      color: '#F4CF4B',
      tint: '#FCF6DF',
      unlocked: completedCount >= 50,
      progress: Math.min(50, completedCount),
      target: 50,
      unit: '个',
    },
  ]
}
