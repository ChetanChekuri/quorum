// Serves a production build the way Cloudflare's asset rules do, so Bombadil fuzzes what players get.
// Usage: node bombadil/serve.ts <wiki|web> <port>
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { isAppPath } from '../apps/web/src/shell-routes.ts'

const [site = 'wiki', port = '4173'] = process.argv.slice(2)
const root = new URL(
  site === 'wiki' ? '../apps/wiki/dist/site/' : '../apps/web/dist/',
  import.meta.url,
).pathname

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.webmanifest': 'application/manifest+json',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
}

const isFile = (path: string) =>
  stat(path).then(
    (entry) => entry.isFile(),
    () => false,
  )

/** The file an asset request resolves to: the path, then `.html`, then `/index.html`. */
const resolve = async (pathname: string): Promise<string | undefined> => {
  const path = normalize(join(root, decodeURIComponent(pathname)))
  if (!path.startsWith(root)) return undefined
  for (const candidate of [path, `${path}.html`, join(path, 'index.html')])
    if (await isFile(candidate)) return candidate
  return undefined
}

createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost')
  const pathname = url.pathname
  if (site === 'wiki' && pathname.length > 1 && pathname.endsWith('/')) {
    response.writeHead(307, { location: pathname.slice(0, -1) + url.search }).end()
    return
  }
  const shell = site === 'web' && (pathname === '/' || isAppPath(pathname))
  const file = shell ? join(root, 'index.html') : await resolve(pathname)
  if (file === undefined) {
    const notFound = join(root, '404.html')
    response.writeHead(404, { 'content-type': types['.html'] })
    response.end((await isFile(notFound)) ? await readFile(notFound) : 'Not found')
    return
  }
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' })
  response.end(await readFile(file))
}).listen(Number(port), '127.0.0.1')
