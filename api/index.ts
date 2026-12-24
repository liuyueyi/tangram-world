import { handleApi } from './_lib/router.ts'

/**
 * Vercel Serverless Function 入口（Node Runtime）
 *
 * 配合 vercel.json 的 rewrite：
 *   { "source": "/api/:path*", "destination": "/api?__path=:path*" }
 * 所有 /api/* 请求都会进入本函数，原始子路径通过 __path 参数传递，
 * 避免方括号 catch-all 文件名兼容性问题以及 rewrite 后 req.url 被改写的问题。
 */
export const config = {
  maxDuration: 15,
}

interface VercelLikeRequest {
  method?: string
  url?: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

interface VercelLikeResponse {
  statusCode: number
  setHeader(name: string, value: string | number | readonly string[]): void
  end(chunk?: string): void
}

function firstHeader(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function resolveOriginalUrl(req: VercelLikeRequest): string {
  const rawUrl = req.url || '/api'
  const parsed = new URL(rawUrl, 'http://localhost')
  const captured = parsed.searchParams.get('__path')
  if (captured !== null) {
    parsed.searchParams.delete('__path')
    const cleanSub = captured.replace(/^\/+/, '').replace(/^api(?:\/|$)/, '')
    parsed.pathname = `/api${cleanSub ? `/${cleanSub}` : ''}`
    parsed.search = parsed.searchParams.toString() ? `?${parsed.searchParams.toString()}` : ''
    return parsed.pathname + parsed.search
  }
  // 兜底：兼容直接访问 /api 或 rewrite 后未带 __path 的情况
  const matchedPath = firstHeader(req.headers['x-matched-path'])
  if (matchedPath && matchedPath.startsWith('/api')) return matchedPath
  return rawUrl
}

async function readRawBody(req: VercelLikeRequest): Promise<string> {
  const stream = req as unknown as AsyncIterable<Buffer | string>
  if (!stream || typeof stream[Symbol.asyncIterator] !== 'function') return ''
  let raw = ''
  for await (const chunk of stream) {
    raw += chunk
    if (raw.length > 200_000) break
  }
  return raw
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  try {
    const method = req.method || 'GET'
    let body: unknown = req.body
    if (body === undefined || body === null || body === '') {
      const contentLength = Number(req.headers['content-length'] || 0)
      if (method !== 'GET' && method !== 'HEAD' && (contentLength > 0 || req.headers['transfer-encoding'])) {
        const raw = await readRawBody(req)
        if (raw) {
          try {
            body = JSON.parse(raw)
          } catch {
            body = {}
          }
        }
      }
    } else if (typeof body === 'string') {
      try {
        body = JSON.parse(body)
      } catch {
        // 保留原样
      }
    }

    const result = await handleApi({
      method,
      url: resolveOriginalUrl(req),
      headers: req.headers || {},
      body,
    })

    res.statusCode = result.status
    if (result.headers) {
      for (const [key, value] of Object.entries(result.headers)) {
        res.setHeader(key, value)
      }
    }
    if (result.body === undefined || result.body === null || result.body === '') {
      res.end()
      return
    }
    res.end(typeof result.body === 'string' ? result.body : JSON.stringify(result.body))
  } catch (err) {
    console.error('[api] fatal handler error:', err)
    res.statusCode = 500
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: '服务器开小差了，请稍后重试', code: 'INTERNAL_ERROR' }))
  }
}
