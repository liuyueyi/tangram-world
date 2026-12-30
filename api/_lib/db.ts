import fs from 'node:fs'
import path from 'node:path'
import postgres from 'postgres'

/**
 * 数据库适配：
 * - 配置 POSTGRES_URL（Vercel 项目开通 Postgres 后自动注入）时，连接真实的 Vercel Postgres（Neon）。
 * - 本地开发未配置时，使用内嵌 PostgreSQL（PGlite，数据持久化在 .data/pglite），执行完全相同的 SQL。
 * 生产代码通过动态变量路径加载 PGlite，避免被打进 Vercel Serverless 包。
 */

export type DbMode = 'vercel-postgres' | 'local-pglite'

interface SqlRunner {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>
}

const connectionString = process.env.POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL || ''
const useVercelPg = Boolean(connectionString && !connectionString.startsWith('pglite://'))

export const dbMode: DbMode = useVercelPg ? 'vercel-postgres' : 'local-pglite'

let runnerPromise: Promise<SqlRunner> | null = null

async function createRunner(): Promise<SqlRunner> {
  if (useVercelPg) {
    const client = postgres(connectionString, {
      max: 4,
      prepare: false,
      idle_timeout: 20,
      connect_timeout: 10,
      ssl: connectionString.includes('sslmode=require') || connectionString.includes('neon.tech') ? 'require' : undefined,
    })
    return {
      async query<T>(text: string, params: unknown[] = []) {
        const rows = await client.unsafe(text, params as never[])
        return rows as unknown as T[]
      },
    }
  }

  const dataDir = process.env.PGLITE_DATA_DIR || path.resolve(process.cwd(), '.data/pglite')
  fs.mkdirSync(dataDir, { recursive: true })
  // 通过原生 import 加载，避免 Vite/Vercel 打包器将其打进生产 bundle
  const nativeImport = new Function('specifier', 'return import(specifier)') as (specifier: string) => Promise<unknown>
  const mod = (await nativeImport('@electric-sql/pglite')) as {
    PGlite: new (dir?: string) => {
      query: (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }>
      exec: (text: string) => Promise<unknown>
      syncToFs?: () => Promise<void>
    }
  }
  const db = new mod.PGlite(dataDir)
  return {
    async query<T>(text: string, params: unknown[] = []) {
      const res = await db.query(text, params)
      // PGlite 默认 1 秒才把内存中的修改落盘；写操作后立即同步，避免「保存后刷新」读到旧数据
      if (/^\s*(insert|update|delete|create|alter|begin|commit)\b/i.test(text)) {
        await db.syncToFs?.().catch(() => {})
      }
      return res.rows as T[]
    },
  }
}

function getRunner(): Promise<SqlRunner> {
  if (!runnerPromise) {
    runnerPromise = createRunner()
      .then(async (runner) => {
        for (const statement of SCHEMA_STATEMENTS) {
          await runner.query(statement)
        }
        return runner
      })
      .catch((err) => {
        runnerPromise = null
        throw err
      })
  }
  return runnerPromise
}

export async function queryRows<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const runner = await getRunner()
  return runner.query<T>(text, params)
}

/** 供测试脚本直接重置（仅测试使用） */
export async function runRawScript(sqlText: string): Promise<void> {
  const runner = await getRunner()
  await runner.query(sqlText)
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE,
    nickname TEXT NOT NULL,
    avatar_color TEXT NOT NULL DEFAULT '#5B8DEF',
    google_sub TEXT UNIQUE,
    github_id TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE TABLE IF NOT EXISTS verification_codes (
    id BIGSERIAL PRIMARY KEY,
    email TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_codes_email ON verification_codes(email, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS leaderboard_entries (
    level_id TEXT NOT NULL,
    player_key TEXT NOT NULL,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    player_name TEXT NOT NULL,
    avatar_color TEXT NOT NULL DEFAULT '#5B8DEF',
    is_guest BOOLEAN NOT NULL DEFAULT false,
    best_time_ms INT NOT NULL,
    best_time_moves INT NOT NULL,
    best_moves INT NOT NULL,
    best_moves_time_ms INT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (level_id, player_key)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_lb_level_time ON leaderboard_entries(level_id, best_time_ms ASC, best_time_moves ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_lb_level_moves ON leaderboard_entries(level_id, best_moves ASC, best_moves_time_ms ASC)`,
  `CREATE TABLE IF NOT EXISTS score_submissions (
    id BIGSERIAL PRIMARY KEY,
    player_key TEXT NOT NULL,
    level_id TEXT NOT NULL,
    ip TEXT,
    accepted BOOLEAN NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_submissions_key_time ON score_submissions(player_key, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS shared_works (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payload TEXT NOT NULL,
    payload_hash TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT '创意图形',
    description TEXT,
    difficulty INT NOT NULL DEFAULT 3,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    player_key TEXT NOT NULL,
    is_guest BOOLEAN NOT NULL DEFAULT false,
    avatar_color TEXT NOT NULL DEFAULT '#5B8DEF',
    plays INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_shared_works_created ON shared_works(created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_shared_works_plays ON shared_works(plays DESC, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_shared_works_player ON shared_works(player_key, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS level_overrides (
    key TEXT PRIMARY KEY,
    overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS shared_work_plays (
    work_id UUID NOT NULL REFERENCES shared_works(id) ON DELETE CASCADE,
    player_key TEXT NOT NULL,
    played_on DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (work_id, player_key, played_on)
  )`,
]
