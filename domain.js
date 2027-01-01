import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

export const primary = 'https://partygames.us.com'
const legacy = 'oddword-party.onrender.com'
const www = 'www.' + new URL(primary).hostname

export function domainRoutes(app, request = fetch) {
  // Use a fixed destination even if a path starts with // or contains a URL.
  // Express GET routes also cover HEAD requests.
  app.get(/.*/, (req, res, next) => {
    if (req.hostname?.toLowerCase() !== www) return next()
    const path = req.originalUrl.startsWith('/') ? req.originalUrl : '/'
    res.redirect(308, primary + path)
  })

  const instance = randomUUID()
  const legacyPage = readFileSync(new URL('./public/index.html', import.meta.url), 'utf8').replaceAll(
    primary,
    'https://' + legacy,
  )
  app.get('/healthz', (_req, res) =>
    res.set({ 'Cache-Control': 'no-store', 'X-Oddword-Instance': instance }).send('ok'),
  )
  let checkedAt = 0
  let ready
  // Only forward legacy visitors once the custom hostname serves this instance over HTTPS.
  // A parked domain, an expired certificate or a DNS outage leaves the old URL usable.
  async function verify() {
    try {
      const response = await request(primary + '/healthz', {
        method: 'HEAD',
        signal: AbortSignal.timeout(2500),
        redirect: 'error',
      })
      return response.ok && response.headers.get('x-oddword-instance') === instance
    } catch {
      return false
    }
  }
  app.get(['/', '/index.html', '/oddword', '/pass.html'], async (req, res, next) => {
    if (req.hostname !== legacy) return next()
    res.set('Cache-Control', 'no-store')
    if (!ready || Date.now() - checkedAt > 60000) {
      checkedAt = Date.now()
      ready = verify()
    }
    if (!(await ready)) {
      // Keep social previews on the working site until the new hostname is live.
      if (req.path !== '/pass.html') return res.send(legacyPage)
      return next()
    }
    const path =
      req.path === '/pass.html' ? '/pass.html' : req.path.startsWith('/oddword') ? '/oddword' : '/'
    const code = req.query.room
    const room = typeof code === 'string' && /^[A-HJ-NP-Z2-9]{5}$/i.test(code) ? '?room=' + code : ''
    res.redirect(302, primary + path + room)
  })

  // Existing room links and QR codes open the game without a trip through the portal.
  app.get(['/', '/index.html'], (req, res) => {
    const invited = typeof req.query.room === 'string' && req.query.room.length > 0
    res.sendFile(invited ? 'index.html' : 'portal.html', { root: 'public' })
  })
  app.get('/oddword', (req, res) => {
    if (req.path.endsWith('/'))
      return res.redirect(308, '/oddword' + req.originalUrl.slice(req.path.length))
    res.sendFile('index.html', { root: 'public' })
  })
}
