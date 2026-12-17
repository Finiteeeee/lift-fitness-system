import { createServer, request as httpRequest } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { resolve, sep, extname } from 'node:path'
import { pathToFileURL } from 'node:url'

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
}

// Only the separate interview backend and the compiled coach UI are exposed.
export function createInterviewGateway({ backend, staticRoot }) {
  const root = resolve(staticRoot)
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (!req.url.startsWith('/') || req.url.startsWith('//')) {
      res.writeHead(400).end()
      return
    }
    const pathname = new URL(req.url, 'http://localhost').pathname
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      if (!['GET', 'POST', 'OPTIONS'].includes(req.method)) {
        res.writeHead(405).end()
        return
      }
      const headers = { ...req.headers }
      // Browser UI and API share one HTTPS origin; foreign browser origins stay blocked.
      if (headers.origin) {
        let same = false
        try {
          same = new URL(headers.origin).host === headers.host
        } catch {}
        if (!same) {
          res.writeHead(403).end()
          return
        }
        delete headers.origin
      }
      delete headers.cookie
      headers.host = new URL(backend).host
      const upstream = httpRequest(
        new URL(req.url, backend),
        { method: req.method, headers },
        (reply) => {
          const responseHeaders = { ...reply.headers, 'cache-control': 'no-store' }
          const contentType = responseHeaders['content-type'] || ''
          // The backend sends UTF-8 JSON bytes. Explicit encoding also prevents mobile
          // browsers from guessing a legacy Chinese encoding when opening the API directly.
          if (/^application\/json(?:;|$)/i.test(contentType) && !/charset=/i.test(contentType))
            responseHeaders['content-type'] = contentType + '; charset=utf-8'
          res.writeHead(reply.statusCode, responseHeaders)
          reply.pipe(res)
        }
      )
      upstream.setTimeout(20000, () => upstream.destroy())
      upstream.on('error', () => {
        if (!res.headersSent)
          res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({ code: 502, msg: '演示后端暂不可用，请检查电脑上的启动窗口' }))
      })
      req.on('aborted', () => upstream.destroy())
      req.pipe(upstream)
      return
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end()
      return
    }
    try {
      const decoded = decodeURIComponent(pathname)
      if (
        decoded.includes('..') ||
        decoded.includes('\\') ||
        decoded.split('/').some((part) => part.startsWith('.'))
      ) {
        res.writeHead(404).end()
        return
      }
      const file = resolve(root, '.' + (decoded === '/' ? '/index.html' : decoded))
      if (!file.startsWith(root + sep)) {
        res.writeHead(404).end()
        return
      }
      if (!(await stat(file)).isFile()) throw Error('not a file')
      res.writeHead(200, {
        'Content-Type': types[extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      })
      res.end(req.method === 'HEAD' ? undefined : await readFile(file))
    } catch {
      res.writeHead(404).end()
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  createInterviewGateway({ backend: 'http://127.0.0.1:8082', staticRoot: 'coach-web/dist' }).listen(
    5184,
    '127.0.0.1',
    () => console.log('Interview gateway ready on 127.0.0.1:5184')
  )
}
