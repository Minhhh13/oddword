// Guide taps should never start a game, change a room or interrupt a friend's screen.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { games } from '../catalog.js'

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const base = new URL(process.env.BASE || 'http://localhost:3000').origin
const pages = [],
  errors = []

async function phone(width, height, vi = false) {
  const p = await browser.newPage({
    viewport: { width, height },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })
  if (vi)
    await p.addInitScript(() => {
      localStorage.lang = 'vi'
    })
  p.on('pageerror', (error) => errors.push(error.message))
  pages.push(p)
  return p
}

const action = (p, key, value) =>
  p.locator('[data-a="' + key + '"]' + (value == null ? '' : '[data-v="' + value + '"]'))
const tap = (p, key, v) => action(p, key, v).first().tap()
const closed = (p) => p.locator('dialog[open]').waitFor({ state: 'hidden' })
const party = (p) =>
  p.evaluate(() => ({
    url: location.href,
    mode: gameMode(),
    phase: S.phase,
    number: S.game,
    me: S.me,
    host: S.host,
    seats: S.players.map(({ id, name }) => ({ id, name })),
  }))

async function guides(p, peer) {
  const url = p.url()
  const vi = (await p.getAttribute('html', 'lang')) === 'vi'
  const original = peer && (await Promise.all([party(p), party(peer)]))
  const seen = new Set()
  const buttons = p.locator('.pgShelf [data-a="gameGuide"]')
  await buttons.first().waitFor()
  assert.equal(await buttons.count(), 5)
  for (const [id, game] of Object.entries(games)) {
    const info = action(p, 'gameGuide', id)
    assert.ok((await info.getAttribute('aria-label')).includes(game.name))
    await info.tap()
    const dialog = p.locator('dialog[open]')
    const steps = dialog.locator('.guideSteps .step p')
    await steps.first().waitFor()
    assert.equal((await dialog.locator('h2:visible').first().innerText()).trim(), game.name)
    assert.ok(
      (await dialog.locator('.guideFacts').innerText()).includes(
        game.min + '–20 ' + (vi ? 'người' : 'players'),
      ),
    )
    assert.equal(await steps.count(), 3)
    const text = (await steps.allInnerTexts()).join(' ')
    assert.ok(!seen.has(text), id + ' repeated another game’s rules')
    seen.add(text)
    for (const step of await steps.all()) {
      await step.scrollIntoViewIfNeeded()
      const readable = await step.evaluate((el) => {
        const box = el.getBoundingClientRect()
        const front = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
        return (
          el.contains(front) &&
          el.innerText.trim().length > 20 &&
          el.clientWidth >= 120 &&
          el.scrollWidth <= el.clientWidth + 1 &&
          el.scrollHeight <= el.clientHeight + 1
        )
      })
      assert.ok(readable, id + ' guide text is covered, clipped or too narrow')
    }
    if (peer) {
      assert.equal(await peer.locator('dialog[open]').count(), 0)
      assert.equal(await dialog.locator('[data-a=pickGame],a[href]').count(), 0)
      await dialog.locator('[data-a=close]').last().tap()
    } else {
      assert.equal(await dialog.locator('a[href="/' + id + '"]').count(), 1)
      await p.tap('#close')
    }
    await closed(p)
    assert.equal(p.url(), url)
    if (peer) assert.deepEqual(await Promise.all([party(p), party(peer)]), original)
  }
}

async function bots(host, guest) {
  const count = async (n) => {
    await closed(host)
    await Promise.all(
      [host, guest].map((p) =>
        p.waitForFunction(
          (n) => S.players.length === n + 2 && S.players.filter((q) => q.bot && q.online).length === n,
          n,
        ),
      ),
    )
  }
  const picker = async (n, max) => {
    assert.equal(await host.inputValue('#botCount'), String(n))
    assert.equal(await host.locator('#botCount option').count(), max)
    assert.equal(await action(host, 'stepBot', -1).isDisabled(), n === 1)
    assert.equal(await action(host, 'stepBot', 1).isDisabled(), n === max)
    assert.equal(
      (await action(host, 'botCount').innerText()).trim(),
      'Add ' + n + (n === 1 ? ' bot' : ' bots'),
    )
  }
  assert.equal(await action(guest, 'bots').count(), 0)
  await tap(host, 'bots')
  await picker(1, 18)
  await tap(host, 'stepBot', 1)
  await picker(2, 18)
  await tap(host, 'stepBot', -1)
  await picker(1, 18)
  await host.selectOption('#botCount', '18')
  await picker(18, 18)
  await tap(host, 'stepBot', -1)
  await picker(17, 18)
  await host.selectOption('#botCount', '2')
  await picker(2, 18)
  await tap(host, 'botCount')
  await count(2)
  await tap(host, 'bots')
  await tap(host, 'addBots', 1)
  await count(3)
  await tap(host, 'bots')
  await host.selectOption('#botCount', '14')
  await picker(14, 15)
  await tap(host, 'botCount')
  await count(17)
  await tap(host, 'bots')
  assert.equal(await host.locator('#botCount').count(), 0)
  await tap(host, 'addBots', 1)
  await count(18)
  await tap(host, 'bots')
  assert.equal(await host.locator('#botCount,[data-a=addBots]').count(), 0)
  await tap(host, 'clearBots')
  await tap(host, 'confirm')
  await count(0)
}

try {
  const host = await phone(390, 844),
    guest = await phone(320, 568, true)
  await host.goto(base)
  await guides(host)
  await host.tap('#create')
  await host.fill('#nickname', 'Kai')
  await host.tap('dialog button[type=submit]')
  await host.waitForSelector('#partyHub')
  await guest.goto(host.url())
  await guest.fill('#nick', 'Linh')
  await tap(guest, 'join')
  await guest.waitForSelector('#partyHub')
  await host.waitForFunction(() => S.players.length === 2)
  const initial = await party(host)
  assert.equal(initial.mode, 'hub')
  assert.equal(initial.phase, 'lobby')
  assert.equal(await guest.locator('[data-a=pickGame]:disabled').count(), 5)
  await guides(host, guest)
  await guides(guest, host)
  await bots(host, guest)
  assert.deepEqual(await party(host), initial)

  // Sideways phones used to squeeze all three rules into one narrow grid cell.
  const sideways = await phone(568, 320, true)
  await sideways.goto(base)
  await guides(sideways)
  assert.deepEqual(errors, [])
  console.log(
    'All five public and in-room guides, private viewing, bot controls, capacity and removal passed.',
  )
} finally {
  await Promise.allSettled(
    pages.map((p) =>
      p.evaluate(
        () =>
          typeof S !== 'undefined' &&
          S &&
          socket.connected &&
          socket.timeout(4000).emitWithAck('do', 'leave', null),
      ),
    ),
  )
  await browser.close()
}
