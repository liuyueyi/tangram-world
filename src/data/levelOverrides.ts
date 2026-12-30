/**
 * 关卡信息覆盖（编辑）层。
 *
 * 三级来源（优先级从低到高）：
 * 1. 仓库内 `src/data/level-overrides.json`（构建期静态覆盖，随站点一起发布）；
 * 2. 服务端关卡编辑接口 `GET /api/levels/overrides`（编辑页保存后所有访客立即生效）；
 * 3. 浏览器 `localStorage`（离线 / 静态托管时的本地修改）。
 *
 * `src/data/localized.ts` 通过订阅在合并结果变化时刷新，关卡详情、章节与关卡列表、
 * 首页预览、游戏画布与剪影都会立即使用新的参考解。
 */
import { useSyncExternalStore } from 'react'
import staticOverrides from './level-overrides.json'
import { t } from '../i18n'
import type { PieceId, PiecePlacement, PieceType, TangramLevel } from '../engine/types'
import { PIECE_COLORS } from '../engine/pieces'

const PIECE_IDS: PieceId[] = ['L1', 'L2', 'M1', 'S1', 'S2', 'Q1', 'P1']
const PIECE_TYPES: PieceType[] = ['large_triangle', 'medium_triangle', 'small_triangle', 'square', 'parallelogram']

export interface LevelOverride {
  title?: string
  description?: string
  difficulty?: 1 | 2 | 3 | 4 | 5
  solution?: PiecePlacement[]
}

export type OverrideMap = Record<string, LevelOverride>

export const OVERRIDE_STORAGE_KEY = 'tangram-world-level-overrides-v1'

/** 覆盖来源标记：仓库静态 / 服务端实时 / 当前浏览器 */
export type OverrideSource = 'static' | 'remote' | 'local'

const listeners = new Set<() => void>()

function sanitizeSolution(input: unknown): PiecePlacement[] | undefined {
  if (!Array.isArray(input) || input.length !== 7) return undefined
  const out: PiecePlacement[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') return undefined
    const p = item as Record<string, unknown>
    const x = Number(p.x)
    const y = Number(p.y)
    const rotation = Number(p.rotation)
    if (typeof p.id !== 'string' || !PIECE_IDS.includes(p.id as PieceId)) return undefined
    if (typeof p.type !== 'string' || !PIECE_TYPES.includes(p.type as PieceType)) return undefined
    if (![x, y, rotation].every(Number.isFinite)) return undefined
    const defaultColor = PIECE_COLORS[p.id as PieceId]
    out.push({
      id: p.id as PieceId,
      type: p.type as PieceType,
      x,
      y,
      rotation: ((rotation % 360) + 360) % 360,
      flipped: Boolean(p.flipped),
      color: typeof p.color === 'string' && p.color ? p.color : defaultColor,
    })
  }
  return new Set(out.map((p) => p.id)).size === 7 ? out : undefined
}

function sanitizeEntry(raw: unknown): LevelOverride | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const ov: LevelOverride = {}
  if (typeof r.title === 'string' && r.title.trim()) ov.title = r.title.trim()
  if (typeof r.description === 'string' && r.description.trim()) ov.description = r.description.trim()
  const d = Number(r.difficulty)
  if (Number.isInteger(d) && d >= 1 && d <= 5) ov.difficulty = d as 1 | 2 | 3 | 4 | 5
  const sol = sanitizeSolution(r.solution)
  if (sol) ov.solution = sol
  return Object.keys(ov).length ? ov : null
}

/** 把任意输入清洗为合法的覆盖表（导出/导入/接口响应共用）。 */
export function sanitizeOverrides(input: unknown): OverrideMap {
  const out: OverrideMap = {}
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out
  for (const [id, raw] of Object.entries(input as Record<string, unknown>)) {
    const ov = sanitizeEntry(raw)
    if (ov) out[id] = ov
  }
  return out
}

function mergeMaps(base: OverrideMap, patch: OverrideMap): OverrideMap {
  const out: OverrideMap = { ...base }
  for (const [id, ov] of Object.entries(patch)) out[id] = { ...(base[id] ?? {}), ...ov }
  return out
}

function readLocal(): OverrideMap {
  if (typeof window === 'undefined') return {}
  try {
    return sanitizeOverrides(JSON.parse(window.localStorage.getItem(OVERRIDE_STORAGE_KEY) || '{}'))
  } catch {
    return {}
  }
}

const staticMap: OverrideMap = sanitizeOverrides(staticOverrides)
let remoteSnapshot: OverrideMap = {}
let localSnapshot: OverrideMap = readLocal()
let baseSnapshot: OverrideMap = mergeMaps(staticMap, remoteSnapshot)
let snapshot: OverrideMap = mergeMaps(baseSnapshot, localSnapshot)

function emit() {
  listeners.forEach((fn) => fn())
}

function recompute() {
  baseSnapshot = mergeMaps(staticMap, remoteSnapshot)
  snapshot = mergeMaps(baseSnapshot, localSnapshot)
  emit()
}

function persistLocal() {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(OVERRIDE_STORAGE_KEY, JSON.stringify(localSnapshot))
    } catch {
      /* 存储不可用时仅保留内存态 */
    }
  }
  recompute()
}

export function subscribeOverrides(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** 当前生效的全部覆盖（静态 + 服务端 + 本地）。 */
export function getOverrides(): OverrideMap {
  return snapshot
}

export function getOverride(id: string): LevelOverride | undefined {
  return snapshot[id]
}

/** 当前浏览器里的本地修改（不含静态与服务端）。 */
export function getLocalOverrides(): OverrideMap {
  return localSnapshot
}

/** 最近一次从服务端读到的覆盖（不含静态与本地）。 */
export function getRemoteOverrides(): OverrideMap {
  return remoteSnapshot
}

/** 某关的覆盖来源；无覆盖返回 null。 */
export function getOverrideSource(id: string): OverrideSource | null {
  const local = localSnapshot[id]
  if (local) {
    // 本地残留与已发布版本完全一致时，视为已发布（不再提示待同步）
    const remote = remoteSnapshot[id]
    if (!remote || JSON.stringify(remote) !== JSON.stringify(local)) return 'local'
  }
  if (remoteSnapshot[id]) return 'remote'
  if (staticMap[id]) return 'static'
  return null
}

/** React 订阅版：编辑页与需要实时响应的组件使用。 */
export function useOverrides(): OverrideMap {
  return useSyncExternalStore(subscribeOverrides, getOverrides, getOverrides)
}

/** 保存（或删除）单关的浏览器本地覆盖；传 null 表示清除本地覆盖。 */
export function saveOverride(id: string, override: LevelOverride | null) {
  if (override && Object.keys(override).length) localSnapshot = { ...localSnapshot, [id]: override }
  else {
    const next = { ...localSnapshot }
    delete next[id]
    localSnapshot = next
  }
  persistLocal()
}

/** 用服务端返回的覆盖表替换「服务端实时」一层（静态与本地仍分别叠加）。 */
export function applyRemoteOverrides(remote: unknown) {
  remoteSnapshot = sanitizeOverrides(remote)
  // 服务端已生效的修改不必再重复存在本地，避免恢复默认后又被旧缓存顶回来
  let changedLocal = false
  const nextLocal: OverrideMap = {}
  for (const [id, ov] of Object.entries(localSnapshot)) {
    const remoteOv = remoteSnapshot[id]
    if (remoteOv && JSON.stringify(remoteOv) === JSON.stringify(ov)) {
      changedLocal = true
      continue
    }
    // 旧缓存可能没写 color 等默认字段，补齐后再比较一次
    if (remoteOv && JSON.stringify(remoteOv) === JSON.stringify(sanitizeOverrides({ [id]: ov })[id])) {
      changedLocal = true
      continue
    }
    nextLocal[id] = ov
  }
  if (changedLocal) {
    localSnapshot = nextLocal
    try {
      window.localStorage.setItem(OVERRIDE_STORAGE_KEY, JSON.stringify(localSnapshot))
    } catch {
      /* ignore */
    }
  }
  recompute()
}

/** 同步到服务端的结果 */
export interface RemoteSyncResult {
  ok: boolean
  overrides?: OverrideMap
  /** 服务端拒绝（401 未登录 / 403 无权限） */
  denied?: boolean
  /** 服务端不可用（静态托管 404 / 非 JSON / 网络错误） */
  unavailable?: boolean
  error?: string
}

/**
 * 同步到服务端：`overrides` 为完整的本地覆盖表（空对象表示没有本地修改）。
 * 带上最近一次已知的服务端状态，服务端据此判断哪些是本次新改、哪些是恢复默认。
 */
export async function syncOverridesToServer(overrides: OverrideMap, base: OverrideMap = remoteSnapshot): Promise<RemoteSyncResult> {
  try {
    const res = await fetch(`${import.meta.env?.BASE_URL || '/'}api/levels/overrides`.replace(/\/{2,}/g, '/'), {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ overrides, base }),
    })
    const contentType = res.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        unavailable: res.status === 404,
        error: res.status === 404 ? t('服务端未部署（静态托管）') : t('服务端接口异常（HTTP {p0}）', { p0: res.status }),
      }
    }
    const data = (await res.json().catch(() => ({}))) as { overrides?: unknown; error?: string }
    if (!res.ok) {
      return {
        ok: false,
        denied: res.status === 401 || res.status === 403,
        error: data.error || t('服务端返回错误（HTTP {p0}）', { p0: res.status }),
      }
    }
    const next = sanitizeOverrides(data.overrides ?? {})
    applyRemoteOverrides(next)
    return { ok: true, overrides: next }
  } catch (e) {
    return { ok: false, unavailable: true, error: (e as Error).message || t('网络连接失败') }
  }
}

/** 从服务端拉取已发布到所有访客的覆盖（应用启动时调用）。 */
export async function loadRemoteOverrides(): Promise<void> {
  if (typeof window === 'undefined') return
  try {
    const res = await fetch(`${import.meta.env?.BASE_URL || '/'}api/levels/overrides`.replace(/\/{2,}/g, '/'), {
      credentials: 'include',
      cache: 'no-store',
    })
    const contentType = res.headers.get('content-type') || ''
    if (!res.ok || !contentType.includes('application/json')) return
    const data = (await res.json().catch(() => null)) as { overrides?: unknown } | null
    if (data && data.overrides && typeof data.overrides === 'object') {
      applyRemoteOverrides(data.overrides)
    }
  } catch {
    /* 离线或静态托管：继续使用静态覆盖 */
  }
}

export function clearAllOverrides() {
  localSnapshot = {}
  persistLocal()
}

/** 导出当前生效的全部覆盖（可直接覆盖仓库内的 level-overrides.json）。 */
export function exportOverridesText(): string {
  return `${JSON.stringify(snapshot, null, 2)}\n`
}

/** 编辑页导出：只包含有本地修改的关卡（与服务端同步 / 写回仓库用）。 */
export function exportLocalOverridesText(): string {
  return `${JSON.stringify(localSnapshot, null, 2)}\n`
}

export function importOverrides(text: string): { ok: boolean; count: number; error?: string } {
  try {
    const parsed = JSON.parse(text) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, count: 0, error: 'JSON 顶层必须是「关卡 id → 覆盖内容」的对象' }
    }
    const map = sanitizeOverrides(parsed)
    const count = Object.keys(map).length
    if (!count) return { ok: false, count: 0, error: '没有识别到可用的覆盖字段（title / description / difficulty / solution）' }
    localSnapshot = map
    persistLocal()
    return { ok: true, count }
  } catch (e) {
    return { ok: false, count: 0, error: (e as Error).message }
  }
}

/** 把覆盖内容合并进关卡对象（不修改原对象）。 */
export function applyOverride(level: TangramLevel, ov?: LevelOverride): TangramLevel {
  if (!ov) return level
  return {
    ...level,
    title: ov.title ?? level.title,
    description: ov.description ?? level.description,
    difficulty: ov.difficulty ?? level.difficulty,
    solution: ov.solution ?? level.solution,
  }
}

const PIECE_KEYS: (keyof PiecePlacement)[] = ['id', 'type', 'x', 'y', 'rotation', 'flipped']

/** 比较两份参考解是否一致（坐标按 1e-4 容差）。 */
export function sameSolution(a: PiecePlacement[], b: PiecePlacement[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    for (const key of PIECE_KEYS) {
      const va = a[i][key]
      const vb = b[i][key]
      if (typeof va === 'number' && typeof vb === 'number') {
        if (Math.abs(va - vb) > 1e-4) return false
      } else if (va !== vb) return false
    }
  }
  return true
}

export interface LevelDraft {
  title: string
  description: string
  difficulty: 1 | 2 | 3 | 4 | 5
  solution: PiecePlacement[]
}

/** 从草稿中提取与原关卡不同的字段，全部相同则返回 null。 */
export function diffDraft(level: TangramLevel, draft: LevelDraft): LevelOverride | null {
  const ov: LevelOverride = {}
  const title = draft.title.trim()
  const description = draft.description.trim()
  if (title && title !== level.title) ov.title = title
  if (description && description !== level.description) ov.description = description
  if (draft.difficulty !== level.difficulty) ov.difficulty = draft.difficulty
  if (!sameSolution(draft.solution, level.solution)) {
    ov.solution = draft.solution.map((p) => ({
      id: p.id,
      type: p.type,
      x: Math.round(p.x * 10000) / 10000,
      y: Math.round(p.y * 10000) / 10000,
      rotation: ((p.rotation % 360) + 360) % 360,
      flipped: Boolean(p.flipped),
      color: p.color,
    }))
  }
  return Object.keys(ov).length ? ov : null
}
