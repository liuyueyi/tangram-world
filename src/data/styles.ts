export interface CategoryStyle {
  color: string
  tint: string
}

export const CATEGORY_STYLES: Record<string, CategoryStyle> = {
  动物王国: { color: '#5DBB80', tint: '#E8F5EC' },
  人物百态: { color: '#EF8FB4', tint: '#FDEDF3' },
  交通世界: { color: '#EF8A4E', tint: '#FDF0E8' },
  建筑天地: { color: '#E0B42F', tint: '#FCF6DF' },
  自然万象: { color: '#5B8DEF', tint: '#EAF0FD' },
  创意图形: { color: '#B18CE8', tint: '#F2ECFC' },
  // 关卡短分类（与章节配色一致），用于关卡分享海报与挑战页
  几何: { color: '#5B8DEF', tint: '#EAF0FD' },
  动物: { color: '#5DBB80', tint: '#E8F5EC' },
  人物: { color: '#EF8FB4', tint: '#FDEDF3' },
  交通: { color: '#EF8A4E', tint: '#FDF0E8' },
  建筑: { color: '#E0B42F', tint: '#FCF6DF' },
  字母器皿: { color: '#4EB8C6', tint: '#E7F6F8' },
  创意: { color: '#B18CE8', tint: '#F2ECFC' },
}

export function categoryStyle(category: string): CategoryStyle {
  return CATEGORY_STYLES[category] ?? { color: '#8A8F9C', tint: '#F3F1EA' }
}

export const CHAPTER_STYLES: Record<string, CategoryStyle> = {
  geometry: { color: '#5B8DEF', tint: '#EAF0FD' },
  animals: { color: '#5DBB80', tint: '#E8F5EC' },
  people: { color: '#EF8FB4', tint: '#FDEDF3' },
  transport: { color: '#EF8A4E', tint: '#FDF0E8' },
  architecture: { color: '#E0B42F', tint: '#FCF6DF' },
  symbols: { color: '#4EB8C6', tint: '#E7F6F8' },
  creative: { color: '#B18CE8', tint: '#F2ECFC' },
}

export const CHART_COLORS = ['#5B8DEF', '#5DBB80', '#EF8A4E', '#F4CF4B', '#B18CE8', '#EF8FB4']
