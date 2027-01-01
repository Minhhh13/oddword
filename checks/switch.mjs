import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const base = new URL(process.env.BASE || 'http://localhost:3000').origin
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const errors = []
const party = []
const click = (p, a, v) =>
  p
    .locator('[data-a="' + a + '"]' + (v ? '[data-v="' + v + '"]' : ''))
    .first()
    .tap()
async function phone(name, width, path) {
  const p = await browser.newPage({
    viewport: { width, height: width === 320 ? 568 : 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: width === 320 ? 'reduce' : 'no-preference',
  })
  p.setDefaultTimeout(25000)
  p.on('pageerror', (err) => errors.push(err.message))
  if (width === 320)
    await p.addInitScript(() => {
      localStorage.lang = 'vi'
    })
  await p.goto(base + path)
  await p.fill('#nick', name)
  await click(p, party.length ? 'join' : 'create')
  await p.waitForFunction(() => S?.phase === 'lobby')
  party.push(p)
  return p
}
async function snap(p, name) {
  await p.evaluate(() => document.fonts.ready)
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
    false,
    name,
  )
  if (process.env.SNAPSHOTS) {
    await p.waitForTimeout(350)
    await p.screenshot({
      path: process.env.SNAPSHOTS + '/switch-' + name + '.png',
      fullPage: !name.startsWith('menu'),
    })
  }
}
try {
  const host = await phone('Kiwi', 320, '/oddword')
  const code = await host.evaluate(() => S.code)
  const url = '/?room=' + code
  const friend = await phone('Ngọc', 390, url)
  await click(host, 'profile')
  await host.tap('[data-collection="2"]')
  await click(host, 'avatar', '39')
  await snap(host, 'menu-party')
  await click(host, 'saveProfile')
  await friend.waitForFunction(() => S.players[0].avatar === 39)
  await click(friend, 'profile')
  await friend.tap('[data-collection="1"]')
  await click(friend, 'avatar', '24')
  await snap(friend, 'menu-legends')
  await click(friend, 'saveProfile')
  await host.waitForFunction(() => S.players[1].avatar === 24)
  await click(friend, 'chat')
  await friend.fill('#msg', 'See you at the next game')
  await friend.press('#msg', 'Enter')
  await host.waitForFunction(() => chat.length === 1)
  const id = await friend.evaluate(() => S.me)
  for (const mode of ['werewolf', 'starfall-crew', 'midnight-manor', 'double-trouble', 'oddword']) {
    await click(host, 'switcher')
    await snap(host, 'menu-' + mode)
    if (mode === 'starfall-crew') {
      await friend.goto(base + '/')
      await friend.tap('#profile')
      await friend.locator('[data-avatar="24"][aria-pressed=true]').waitFor()
      await friend.tap('[data-collection="2"]')
      await friend.tap('[data-avatar="47"]')
      await friend.fill('#nickname', 'Hana')
      await snap(friend, 'menu-portal')
      await friend.tap('button[type=submit]')
    }
    await click(host, 'switchGame', mode)
    await host.waitForFunction((m) => S?.phase === 'lobby' && gameMode() === m, mode)
    if (mode === 'starfall-crew') {
      await friend.reload()
      await friend.locator('#resume:visible').waitFor()
      assert.match(await friend.locator('#resume').innerText(), /Starfall Crew/)
      await friend.tap('#resume')
      await friend.waitForURL(base + url)
      await friend.locator('html[data-phase=lobby]').waitFor()
    }
    await friend.waitForFunction((m) => S?.phase === 'lobby' && gameMode() === m, mode)
    if (mode === 'starfall-crew') {
      assert.equal(await friend.evaluate(() => localStorage.avatar), '47')
      assert.equal(await friend.evaluate(() => localStorage.nickname), 'Hana')
    }
    assert.deepEqual(await friend.evaluate(() => S.players.map((p) => p.avatar)), [39, 24])
    assert.equal(await friend.locator('[data-a=switcher]').count(), 0)
    assert.equal(await friend.locator('dialog[open]').count(), 0)
    assert.equal(await friend.evaluate(() => S.me), id)
    for (const p of party) {
      assert.equal(p.url(), base + url)
      assert.equal(await p.evaluate(() => S.players.length), party.length)
      assert.equal(await p.evaluate(() => JSON.parse(sessionStorage.oddword).mode), mode)
      assert.equal(await p.evaluate(() => chat.at(-1)?.text), 'See you at the next game')
      await snap(p, mode + '-' + p.viewportSize().width)
    }
    if (mode === 'werewolf') {
      // A phone may submit the code before the initial handshake completes.
      let unblock
      const handshake = new Promise((resolve) => {
        unblock = resolve
      })
      await friend.route(
        '**/socket.io/?**',
        async (route) => {
          await handshake
          await route.continue()
        },
        { times: 1 },
      )
      await friend.goto(base + '/double-trouble')
      await friend.fill('#code', code)
      await click(friend, 'join')
      const connected = await friend.evaluate(() => socket.connected)
      unblock()
      assert.equal(connected, false)
      await friend.waitForFunction(() => S?.mode === 'werewolf' && S.players.length === 2)
      await friend.reload()
      await friend.waitForFunction(() => S?.mode === 'werewolf')
      assert.equal(await friend.evaluate(() => S.me), id)
    }
  }
  await phone('Taro', 375, url)
  await host.waitForFunction(() => S.players.length === 3)
  await click(host, 'start')
  for (const p of party) {
    await p.waitForFunction(() => S.phase === 'reveal')
    assert.ok(await p.evaluate(() => S.secret.word))
    assert.equal(await p.locator('[data-a=switcher]').count(), 0)
  }
  await snap(host, 'oddword-deal')
  await click(friend, 'reveal')
  await snap(friend, 'oddword-private')
  await click(host, 'advance', 'reveal')
  for (const p of party) await p.waitForFunction(() => S.phase === 'clues')
  await snap(friend, 'oddword-table')
  assert.deepEqual(errors, [])
  console.log(
    'One room, all five games, EN and VI, QR links, live switches, chat, saved seat, reconnect, late join, new deal passed.',
  )
} finally {
  for (const p of party.reverse())
    await p.evaluate(() => socket.timeout(5000).emitWithAck('do', 'leave', null)).catch(() => {})
  await browser.close()
}
