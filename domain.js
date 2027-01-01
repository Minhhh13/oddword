import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

export const primary = 'https://partygames.us.com'
const legacy = 'oddword-party.onrender.com'

// Only forward visitors once the custom hostname serves this very instance over HTTPS.
// A parked domain, an expired certificate or a DNS outage leaves the old URL usable.
export function domainRoutes(app, request = fetch) {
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
  app.get(['/', '/index.html', '/pass.html'], async (req, res, next) => {
    if (req.hostname !== legacy && req.hostname !== 'www.partygames.us.com') return next()
    res.set('Cache-Control', 'no-store')
    if (!ready || Date.now() - checkedAt > 60000) {
      checkedAt = Date.now()
      ready = verify()
    }
    if (!(await ready)) {
      // Keep social previews on the working site until the new hostname is live.
      if (req.hostname === legacy && req.path !== '/pass.html') return res.send(legacyPage)
      return next()
    }
    const path = req.path === '/pass.html' ? '/pass.html' : '/'
    const code = req.query.room
    const room = typeof code === 'string' && /^[A-HJ-NP-Z2-9]{5}$/i.test(code) ? '?room=' + code : ''
    res.redirect(302, primary + path + room)
  })
}
