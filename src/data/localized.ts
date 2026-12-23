/**
 * 多语言关卡数据：在 generated 数据外层加 getter，按当前语言返回标题、描述与提示。
 * 组件与 SEO 生成器统一从这里导入，切换语言时文字会自动更新。
 */
import {
  CHAPTERS as RAW_CHAPTERS,
  LEVELS as RAW_LEVELS,
  LEVELS_BY_CHAPTER as RAW_LEVELS_BY_CHAPTER,
  getChapterById as rawGetChapterById,
  getLevelById as rawGetLevelById,
} from './levels.generated'
import type { Chapter, TangramLevel } from '../engine/types'
import { localizeChapter, localizeLevelDescription, localizeLevelHint, localizeLevelTitle } from '../i18n/content'

const chapterCache = new Map<string, Chapter>()
const levelCache = new Map<string, TangramLevel>()

function wrapChapter(raw: Chapter): Chapter {
  const cached = chapterCache.get(raw.id)
  if (cached) return cached
  const wrapped: Chapter = {
    ...raw,
    get title() {
      return localizeChapter(raw, 'title')
    },
    get subtitle() {
      return localizeChapter(raw, 'subtitle')
    },
    get theme() {
      return localizeChapter(raw, 'theme')
    },
    get description() {
      return localizeChapter(raw, 'description')
    },
  }
  chapterCache.set(raw.id, wrapped)
  return wrapped
}

function wrapLevel(raw: TangramLevel): TangramLevel {
  const cached = levelCache.get(raw.id)
  if (cached) return cached
  const wrapped: TangramLevel = {
    ...raw,
    get title() {
      return localizeLevelTitle(raw.title)
    },
    get description() {
      return localizeLevelDescription(raw.description)
    },
    get regionHint() {
      return localizeLevelHint(raw.regionHint)
    },
  }
  levelCache.set(raw.id, wrapped)
  return wrapped
}

export const CHAPTERS: Chapter[] = RAW_CHAPTERS.map(wrapChapter)
export const LEVELS: TangramLevel[] = RAW_LEVELS.map(wrapLevel)
export const LEVELS_BY_CHAPTER: Record<string, TangramLevel[]> = Object.fromEntries(
  RAW_CHAPTERS.map((chapter) => [chapter.id, (RAW_LEVELS_BY_CHAPTER[chapter.id] ?? []).map(wrapLevel)]),
)

export function getLevelById(id: string | undefined): TangramLevel | undefined {
  const raw = rawGetLevelById(id)
  return raw ? wrapLevel(raw) : undefined
}

export function getChapterById(id: string | undefined): Chapter | undefined {
  const raw = rawGetChapterById(id)
  return raw ? wrapChapter(raw) : undefined
}
