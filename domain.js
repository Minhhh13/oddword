import { readFileSync } from 'node:fs'
import { games } from './catalog.js'
import { mixes } from './mixes.js'
import { randomUUID } from 'node:crypto'

export const primary = 'https://partygames.us.com'
const legacy = 'oddword-party.onrender.com'
const www = 'www.' + new URL(primary).hostname

export function domainRoutes(app, request = fetch, roomMode = () => null) {
  const paths = Object.keys(games).map((mode) => '/' + mode)
  const gamePage = readFileSync(new URL('./public/index.html', import.meta.url), 'utf8')
  app.get('/games.js', (_req, res) =>
    res
      .type('js')
      .send(
        'window.partyGames = ' +
          JSON.stringify(games) +
          ';window.partyMixes = ' +
          JSON.stringify(mixes) +
          ';',
      ),
  )
  function serveGame(req, res) {
    const code = req.query.room
    const mode =
      (typeof code === 'string' && roomMode(code.toUpperCase())) || req.path.slice(1).toLowerCase()
    if (mode === 'hub' || (!code && req.path === '/' && req.query.create === '1')) {
      return res.set('Cache-Control', 'no-store').send(
        gamePage
          .replace('<html lang="en">', '<html lang="en" data-mode="hub">')
          .replaceAll('#16092f', '#101014')
          .replaceAll('Oddword • Find the spy', 'Party Games')
          .replaceAll('Oddword', 'Party Games')
          .replaceAll('/mark.svg', '/party/logo.svg')
          .replaceAll('/oddword.jpg', '/party/hero.webp')
          .replaceAll(primary + '/oddword', primary + '/')
          .replace('/lilita.woff2', '/party/jakarta-latin.woff2'),
      )
    }
    if (!Object.hasOwn(games, mode) || mode === 'oddword')
      return res.sendFile('index.html', { root: 'public' })
    const { name, hook, color, displayFont } = games[mode]
    const art = '/party/' + mode + '.webp'
    res.set('Cache-Control', 'no-store').send(
      gamePage
        .replace('<html lang="en">', '<html lang="en" data-mode="' + mode + '">')
        .replace('#16092f', color)
        .replace('/lilita.woff2', '/type/' + displayFont + '.woff2')
        .replaceAll('Oddword • Find the spy', name + ' • Party Games')
        .replace('Three masked Oddword spies above the city skyline', name + ' cover art')
        .replaceAll('Oddword', name)
        .replaceAll(
          'Give a clue. Blend in. Find the spy. Play with 3–20 friends in English or Vietnamese.',
          hook[0],
        )
        .replace(
          'Play the secret word party game with friends in English and Vietnamese. Give a clue, bluff and vote out the spy.',
          hook[0],
        )
        .replace('content="1200"', 'content="1024"')
        .replace('content="630"', mode === 'starfall-crew' ? 'content="512"' : 'content="510"')
        .replace('type="image/svg+xml"', 'type="image/png"')
        .replaceAll('/oddword.jpg', art)
        .replaceAll(primary + '/oddword', primary + '/' + mode)
        // Keep the small PNG for the browser tab and use the poster on high-density screens.
        .replace('href="/mark.svg"', 'href="/worlds/' + mode + '.png"')
        .replace('src="/mark.svg"', 'src="' + art + '"'),
    )
  }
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
  app.get(['/', '/index.html', ...paths, '/pass.html'], async (req, res, next) => {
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
    const path = req.path === '/pass.html' ? '/pass.html' : paths.includes(req.path) ? req.path : '/'
    const code = req.query.room
    const room = typeof code === 'string' && /^[A-HJ-NP-Z2-9]{5}$/i.test(code) ? '?room=' + code : ''
    res.redirect(302, primary + path + room)
  })

  // Existing room links and QR codes open the game without a trip through the portal.
  app.get(['/', '/index.html'], (req, res) => {
    const invited = typeof req.query.room === 'string' && req.query.room.length > 0
    if (invited || req.query.create === '1') return serveGame(req, res)
    res.sendFile('portal.html', { root: 'public' })
  })
  app.get(paths, (req, res) => {
    if (req.path.endsWith('/'))
      return res.redirect(308, req.path.slice(0, -1) + req.originalUrl.slice(req.path.length))
    serveGame(req, res)
  })
}
