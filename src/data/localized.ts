/**
 * 多语言关卡数据：在 generated 数据外层加 getter，按当前语言返回标题、描述与提示。
 * 组件与 SEO 生成器统一从这里导入，切换语言时文字会自动更新。
 */
import {
  CHAPTERS as RAW_CHAPTERS,
  LEVELS as RAW_LEVELS,
  LEVELS_BY_CHAPTER as RAW_LEVELS_BY_CHAPTER,
  getChapterById as rawGetChapterById,
} from './levels.generated'
import type { Chapter, TangramLevel } from '../engine/types'
import { localizeChapter, localizeLevelDescription, localizeLevelHint, localizeLevelTitle } from '../i18n/content'
import { applyOverride, getOverride, subscribeOverrides, type LevelOverride } from './levelOverrides'
import { useSyncExternalStore } from 'react'

const chapterCache = new Map<string, Chapter>()
const levelCache = new Map<string, TangramLevel>()
/** 覆盖变化时递增，用于让 React 重新读取 LEVELS / LEVELS_BY_CHAPTER */
let version = 0
if (typeof window !== 'undefined') {
  subscribeOverrides(() => {
    version += 1
  })
}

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

function wrapLevel(raw: TangramLevel, ov?: LevelOverride): TangramLevel {
  const cacheKey = `${raw.id}|${ov ? JSON.stringify(ov) : ''}`
  const cached = levelCache.get(cacheKey)
  if (cached) return cached
  const merged = applyOverride(raw, ov)
  const wrapped: TangramLevel = {
    ...merged,
    get title() {
      return localizeLevelTitle(merged.title)
    },
    get description() {
      return localizeLevelDescription(merged.description)
    },
    get regionHint() {
      return localizeLevelHint(merged.regionHint)
    },
  }
  levelCache.set(cacheKey, wrapped)
  return wrapped
}

export const CHAPTERS: Chapter[] = RAW_CHAPTERS.map(wrapChapter)

/** 覆盖变化时整体重建（数组引用随之变化，组件按引用做 memo 依赖即可刷新）。 */
interface LevelSnapshot {
  levels: TangramLevel[]
  byChapter: Record<string, TangramLevel[]>
  byId: Map<string, TangramLevel>
}
let snapshot: LevelSnapshot = makeSnapshot()
function makeSnapshot(): LevelSnapshot {
  const levels = RAW_LEVELS.map(wrapRaw)
  const byChapter: Record<string, TangramLevel[]> = Object.fromEntries(
    RAW_CHAPTERS.map((chapter) => [chapter.id, (RAW_LEVELS_BY_CHAPTER[chapter.id] ?? []).map(wrapRaw)]),
  )
  const byId = new Map(levels.map((l) => [l.id, l]))
  return { levels, byChapter, byId }
}
if (typeof window !== 'undefined') {
  subscribeOverrides(() => {
    version += 1
    snapshot = makeSnapshot()
  })
}

/** 当前生效的全部关卡（合并了静态 / 服务端 / 本地覆盖）。覆盖变化后引用会更新。 */
export const LEVELS: TangramLevel[] = new Proxy([] as TangramLevel[], {
  get(_target, prop) {
    const arr = snapshot.levels
    const value = Reflect.get(arr, prop, arr)
    return typeof value === 'function' ? value.bind(arr) : value
  },
  ownKeys() {
    return Reflect.ownKeys(snapshot.levels)
  },
  getOwnPropertyDescriptor(_target, prop) {
    return Reflect.getOwnPropertyDescriptor(snapshot.levels, prop)
  },
  has(_target, prop) {
    return prop in snapshot.levels
  },
})

/** 当前生效的分章关卡表；覆盖变化后每个章节数组都会换成新引用。 */
export const LEVELS_BY_CHAPTER: Record<string, TangramLevel[]> = new Proxy({} as Record<string, TangramLevel[]>, {
  get(_target, prop) {
    return Reflect.get(snapshot.byChapter, prop)
  },
  ownKeys() {
    return Reflect.ownKeys(snapshot.byChapter)
  },
  getOwnPropertyDescriptor(_target, prop) {
    return Reflect.getOwnPropertyDescriptor(snapshot.byChapter, prop)
  },
  has(_target, prop) {
    return prop in snapshot.byChapter
  },
})

function wrapRaw(raw: TangramLevel): TangramLevel {
  return wrapLevel(raw, getOverride(raw.id))
}

/** 读取某关的「当前生效版本」（已合并静态 / 服务端 / 本地覆盖）。 */
export function getLevelById(id: string | undefined): TangramLevel | undefined {
  if (!id) return undefined
  return snapshot.byId.get(id)
}

/** 合并覆盖后的某章关卡列表（按章节 id 取当前快照）。 */
export function getLevelsByChapterId(chapterId: string | undefined): TangramLevel[] {
  return (RAW_LEVELS_BY_CHAPTER[chapterId ?? ''] ?? []).map(wrapRaw)
}

/** 订阅关卡覆盖变化，返回当前版本号；在渲染函数中调用后读到的 LEVELS 等即为最新。 */
export function useLevelsVersion(): number {
  return useSyncExternalStore(subscribeOverrides, () => version, () => version)
}

export function getChapterById(id: string | undefined): Chapter | undefined {
  const raw = rawGetChapterById(id)
  return raw ? wrapChapter(raw) : undefined
}
