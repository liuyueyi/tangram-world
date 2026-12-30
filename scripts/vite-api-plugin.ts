import type { Connect, Plugin } from 'vite'
import type { IncomingMessage, ServerResponse } from 'node:http'

/**
 * 本地开发中间件：在 `npm run dev` 下挂载 /api/*，直接调用 api/_lib/router.ts。
 * 若配置了 POSTGRES_URL 则连 Vercel Postgres，否则使用内嵌 PGlite（.data/pglite）。
 */
export function localApiPlugin(): Plugin {
  return {
    name: 'tangram-local-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req: Connect.IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
        const url = req.url || ''
        if (!url.startsWith('/api/')) {
          next()
          return
        }
        try {
          // 本地开发写入的关卡覆盖同步到仓库文件，让静态托管与 npm run build 的预渲染直接生效
          process.env.TANGRAM_SYNC_OVERRIDE_FILE = '1'
          const nodeReq = req as IncomingMessage
          const rawBody: string = await new Promise((resolve, reject) => {
            let data = ''
            nodeReq.on('data', (chunk: Buffer) => {
              data += chunk.toString('utf8')
              if (data.length > 200_000) data = data.slice(0, 200_000)
            })
            nodeReq.on('end', () => resolve(data))
            nodeReq.on('error', reject)
          })
          let body: unknown
          if (rawBody) {
            try {
              body = JSON.parse(rawBody)
            } catch {
              body = rawBody
            }
          }

          const mod = (await server.ssrLoadModule('/api/_lib/router.ts')) as {
            handleApi: (req: { method: string; url: string; headers: Record<string, string | string[] | undefined>; body?: unknown }) => Promise<{
              status: number
              headers?: Record<string, string | string[]>
              body?: unknown
            }>
          }

          const result = await mod.handleApi({
            method: req.method || 'GET',
            url,
            headers: { ...req.headers },
            body,
          })
          res.statusCode = result.status
          if (result.headers) {
            for (const [k, v] of Object.entries(result.headers)) {
              res.setHeader(k, v)
            }
          }
          if (result.body === undefined || result.body === null || result.body === '') {
            res.end()
          } else {
            res.end(typeof result.body === 'string' ? result.body : JSON.stringify(result.body))
          }
        } catch (err) {
          console.error('[local-api] error:', err)
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'API 内部错误' }))
        }
      })
    },
  }
}
