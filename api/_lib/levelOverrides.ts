/**
 * 关卡覆盖（编辑）的服务端存储与同步逻辑。
 *
 * - 生产（Vercel + Postgres）：存放在 `level_overrides` 表（key = 'published'），所有访客的 `GET /api/levels/overrides` 共享；
 * - 本地开发（PGlite）：保存后由 `scripts/vite-api-plugin.ts` 写回 `src/data/level-overrides.json`，
 *   对静态托管（GitHub Pages）与 `npm run build` 的预渲染生效。
 */
import fs from 'node:fs'
import path from 'node:path'
import { queryRows } from './db.ts'

const STORE_KEY = 'published'
const REPO_OVERRIDES_FILE = path.resolve(process.cwd(), 'src/data/level-overrides.json')

export interface LevelOverrideEntry {
  title?: string
  description?: string
  difficulty?: 1 | 2 | 3 | 4 | 5
  solution?: Array<{
    id: string
    type: string
    x: number
    y: number
    rotation: number
    flipped: boolean
    color?: string
  }>
}

export type LevelOverrideMap = Record<string, LevelOverrideEntry>

export function sanitizeOverrides(input: unknown): LevelOverrideMap {
  const out: LevelOverrideMap = {}
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out
  for (const [id, raw] of Object.entries(input as Record<string, unknown>)) {
    if (!/^[a-z0-9][a-z0-9-]{1,40}$/i.test(id)) continue
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const r = raw as Record<string, unknown>
    const ov: LevelOverrideEntry = {}
    if (typeof r.title === 'string' && r.title.trim()) ov.title = r.title.trim().slice(0, 120)
    if (typeof r.description === 'string' && r.description.trim()) ov.description = r.description.trim().slice(0, 2000)
    const d = Number(r.difficulty)
    if (Number.isInteger(d) && d >= 1 && d <= 5) ov.difficulty = d as 1 | 2 | 3 | 4 | 5
    if (Array.isArray(r.solution) && r.solution.length === 7) {
      const solution: NonNullable<LevelOverrideEntry['solution']> = []
      let ok = true
      for (const item of r.solution) {
        if (!item || typeof item !== 'object') {
          ok = false
          break
        }
        const p = item as Record<string, unknown>
        const x = Number(p.x)
        const y = Number(p.y)
        const rotation = Number(p.rotation)
        if (typeof p.id !== 'string' || typeof p.type !== 'string' || ![x, y, rotation].every(Number.isFinite)) {
          ok = false
          break
        }
        solution.push({
          id: p.id,
          type: p.type,
          x,
          y,
          rotation: ((rotation % 360) + 360) % 360,
          flipped: Boolean(p.flipped),
          color: typeof p.color === 'string' && p.color ? p.color : undefined,
        })
      }
      if (ok && new Set(solution.map((p) => p.id)).size === 7) ov.solution = solution
    }
    if (Object.keys(ov).length) out[id] = ov
  }
  return out
}

function readJsonFile(file: string): LevelOverrideMap {
  try {
    return sanitizeOverrides(JSON.parse(fs.readFileSync(file, 'utf8')))
  } catch {
    return {}
  }
}

function writeJsonFile(file: string, map: LevelOverrideMap) {
  const tmp = `${file}.tmp-${process.pid}`
  fs.writeFileSync(tmp, `${JSON.stringify(map, null, 2)}\n`, 'utf8')
  fs.renameSync(tmp, file)
}

/** 当前所有访客看到的覆盖：数据库里没有记录时回退到仓库内的 level-overrides.json。 */
export async function getPublishedOverrides(): Promise<LevelOverrideMap> {
  try {
    const rows = await queryRows<{ overrides: unknown }>('SELECT overrides FROM level_overrides WHERE key = $1 LIMIT 1', [STORE_KEY])
    if (rows.length) return sanitizeOverrides(rows[0].overrides)
  } catch {
    /* 数据库不可用时回退静态文件 */
  }
  return readJsonFile(REPO_OVERRIDES_FILE)
}

/**
 * 合并保存：`overrides` 是编辑器当前的本地覆盖表（空对象 = 没有本地修改，表示恢复默认），
 * `base` 是编辑器最近一次已知的服务端状态，用于区分「本次新改 / 恢复默认」与「别人刚改的」。
 * 返回合并后的完整覆盖表，以及本次实际写入的关卡 id 列表。
 */
export async function savePublishedOverrides(
  input: unknown,
  baseInput: unknown,
  userId: string | null = null,
): Promise<{ overrides: LevelOverrideMap; changed: string[] }> {
  const draft = sanitizeOverrides(input)
  const base = sanitizeOverrides(baseInput)
  const current = await getPublishedOverrides()
  const next: LevelOverrideMap = { ...current }
  const knownIds = new Set([...Object.keys(base), ...Object.keys(draft)])
  const changed: string[] = []
  for (const id of knownIds) {
    const draftJson = JSON.stringify(draft[id] ?? null)
    const baseJson = JSON.stringify(base[id] ?? null)
    // 编辑器未改动该关：保留服务端当前版本（可能是别人刚发布的修改）
    if (draftJson === baseJson) continue
    if (JSON.stringify(next[id] ?? null) === draftJson) continue
    if (draft[id]) next[id] = draft[id]
    else delete next[id]
    changed.push(id)
  }
  if (changed.length) {
    await queryRows(
      `INSERT INTO level_overrides (key, overrides, updated_at, updated_by) VALUES ($1, $2::jsonb, now(), $3::uuid)
       ON CONFLICT (key) DO UPDATE SET overrides = EXCLUDED.overrides, updated_at = now(), updated_by = EXCLUDED.updated_by`,
      [STORE_KEY, JSON.stringify(next), userId],
    )
    if (process.env.TANGRAM_SYNC_OVERRIDE_FILE === '1') {
      try {
        writeJsonFile(REPO_OVERRIDES_FILE, next)
      } catch (err) {
        console.error('[level-overrides] write file failed:', err)
      }
    }
  }
  return { overrides: next, changed }
}
