import { handleApi } from './_lib/router.ts'

/**
 * Vercel Serverless Function 入口（Node Runtime）
 * catch-all 匹配 /api/*，交给统一的 handleApi 分发。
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
    url: req.url || '/api',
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
}
