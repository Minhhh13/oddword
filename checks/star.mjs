import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const base = new URL(process.env.BASE || 'http://localhost:3000').origin
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const pages = []
const errors = []
const players = new Map()
async function page(width) {
  const p = await browser.newPage({
    viewport: { width, height: width === 320 ? 568 : 844 },
    isMobile: width < 600,
    hasTouch: width < 600,
    reducedMotion: width === 320 ? 'reduce' : 'no-preference',
  })
  pages.push(p)
  p.setDefaultTimeout(22000)
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  return p
}
async function check(p, key) {
  assert.ok(
    await p.evaluate(async () => {
      await document.fonts.ready
      return document.documentElement.scrollWidth <= innerWidth + 1
    }),
    key,
  )
  if (process.env.SNAPSHOTS) {
    await p.waitForTimeout(250)
    await p.screenshot({ path: process.env.SNAPSHOTS + '/star-' + key + '.png', fullPage: true })
  }
}
const click = (p, a, v) =>
  p
    .locator('[data-a="' + a + '"]' + (v ? '[data-v="' + v + '"]' : ''))
    .first()
    .click()
const stage = (p, phase) =>
  p.waitForFunction(
    (x) => window.location.search.includes('room=') && typeof S !== 'undefined' && S?.phase === x,
    phase,
  )
async function ballot(p, action, v) {
  await click(p, action, v)
  await click(p, 'confirm')
}
try {
  const host = await page(390)
  await host.goto(base)
  assert.equal(await host.locator('#playable a').count(), 4)
  await host.click('#create')
  await host.fill('#nickname', 'Lena')
  await host.click('dialog button[type=submit]')
  await host.waitForURL(/room=/)
  await host.locator('#partyHub [data-a="pickGame"][data-v="starfall-crew"]').first().click()
  await host.waitForFunction(() => S?.mode === 'starfall-crew')
  await stage(host, 'lobby')
  assert.equal(await host.evaluate(() => S.mode), 'starfall-crew')
  await check(host, 'lobby')
  await click(host, 'invite')
  await host.locator('img.qr').waitFor()
  assert.equal(await host.locator('.qr').evaluate((i) => i.decode().then(() => !!i.naturalWidth)), true)
  await click(host, 'close')
  const invite = host.url()
  await Promise.all(
    [320, 375, 430, 1260].map(async (w, i) => {
      const p = await page(w)
      await p.goto(invite)
      assert.equal(await p.getAttribute('html', 'data-mode'), 'starfall-crew')
      await p.waitForFunction(() => socket.connected)
      if (i === 0) {
        await click(p, 'language')
        await click(p, 'lang', '1')
        await check(p, 'entry-vi')
      }
      await p.fill('#nick', ['Minh', 'Kiki', 'Oscar', 'Noor'][i])
      await click(p, 'join')
      await stage(p, 'lobby')
    }),
  )
  await host.waitForFunction(() => S.players.length === 5)
  await click(host, 'start')
  await Promise.all(
    pages.map(async (p) => {
      await stage(p, 'reveal')
      const me = await p.evaluate(() => S.me)
      players.set(me, p)
      await click(p, 'reveal')
      await p.locator('.sfPrivate.opened').waitFor()
      await click(p, 'ready')
    }),
  )
  const commander = await host.evaluate(() => S.me)
  for (let i = 0; i < 3; i++) {
    await stage(host, 'discuss')
    const { captain, route, round } = await host.evaluate(() => S)
    const helm = players.get(captain)
    await stage(helm, 'discuss')
    const team = [commander, ...[...players.keys()].filter((id) => id !== commander)].slice(
      0,
      route[round - 1],
    )
    for (const id of team) await click(helm, 'pickCrew', id)
    if (!i) await check(helm, 'captain')
    await click(helm, 'propose')
    await stage(host, 'ballot')
    if (!i) await check(host, 'ballot')
    await Promise.all(
      pages.map(async (p) => {
        await stage(p, 'ballot')
        await ballot(p, 'ballot', 'yes')
      }),
    )
    await stage(host, 'mission')
    assert.equal(await host.locator('.sfPrivate.opened').count(), 0)
    if (!i) {
      await host.reload()
      await stage(host, 'mission')
      assert.equal(await host.evaluate(() => S.me), commander)
    }
    await Promise.all(
      team.map(async (id) => {
        const p = players.get(id)
        await stage(p, 'mission')
        await click(p, 'reveal')
        if (!i && p === host) await check(p, 'mission')
        await ballot(p, 'mission', 'fly')
      }),
    )
    if (i < 2) {
      await stage(host, 'recap')
      if (!i) await check(host, 'recap')
      await click(host, 'advance')
    }
  }
  await stage(host, 'end')
  assert.equal(await host.evaluate(() => S.winner), 'crew')
  assert.equal(await host.evaluate(() => S.players.some((p) => p.role)), false)
  await click(host, 'revealRoles')
  await host.waitForFunction(() => S.players.every((p) => p.role))
  await check(host, 'end')
  await click(host, 'again')
  await stage(host, 'lobby')
  assert.deepEqual(errors, [])
  console.log(
    'Starfall Crew passed portal to lobby, QR, 5 separate profiles, role cards, 3 missions, host refresh, results, and reset.',
  )
} finally {
  await Promise.allSettled(
    pages.map((p) =>
      p.evaluate(
        () =>
          typeof S !== 'undefined' &&
          S &&
          socket?.connected &&
          socket.timeout(2500).emitWithAck('do', 'leave', null),
      ),
    ),
  )
  await browser.close()
}
