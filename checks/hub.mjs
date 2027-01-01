// A real connected party from first invitation through the next game.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const base = new URL(process.env.BASE || 'http://localhost:3000').origin
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const pages = [],
  errors = []
const tap = (page, a, v) =>
  page
    .locator('[data-a="' + a + '"]' + (v ? '[data-v="' + v + '"]' : ''))
    .first()
    .tap()
async function phone(width, height, vi = false) {
  const p = await browser.newPage({
    viewport: { width, height },
    isMobile: width < 700,
    hasTouch: true,
    reducedMotion: vi ? 'reduce' : 'no-preference',
  })
  p.setDefaultTimeout(30000)
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  if (vi)
    await p.addInitScript(() => {
      localStorage.lang = 'vi'
    })
  pages.push(p)
  return p
}
async function screenshot(p, name, oneScreen = false) {
  await p.evaluate(() => document.fonts.ready)
  assert.deepEqual(
    await p.evaluate((oneScreen) => {
      const issues = []
      if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('sideways overflow')
      if (oneScreen && document.documentElement.scrollHeight > innerHeight + 1)
        issues.push('vertical overflow')
      for (const element of document.querySelectorAll(
        '.modalTitle,.confirmBody,.pgBar,.gameLink,.pgLogo,.hubIcon,.board,.voteGrid,.pickClue',
      )) {
        if (element.clientWidth + 1 < element.scrollWidth) issues.push(element.className)
      }
      return issues
    }, oneScreen),
    [],
    name,
  )
  if (process.env.SNAPSHOTS) {
    await p.waitForTimeout(425)
    await p.screenshot({ path: process.env.SNAPSHOTS + '/hub-' + name + '.png' })
  }
}
async function everyone(mode, stage) {
  await Promise.all(
    pages.map((p) =>
      p.waitForFunction(([m, s]) => S && gameMode() === m && S.phase === s, [mode, stage]),
    ),
  )
  assert.deepEqual(errors, [])
}
try {
  const host = await phone(390, 844)
  await host.goto(base)
  await host.tap('#create')
  await host.fill('#nickname', 'Lan')
  await host.tap('dialog button[type=submit]')
  await host.waitForSelector('#partyHub')
  const url = host.url()
  const code = await host.evaluate(() => S.code)
  assert.equal(url, base + '/?room=' + code)
  for (const [i, name] of ['Hoàng Thiên Trường', 'Bảo', 'Ngọc'].entries()) {
    const guest = await phone(i === 0 ? 320 : 393, i === 0 ? 568 : 852, i === 0)
    await guest.goto(url)
    if (!i) {
      await screenshot(guest, 'invite')
      assert.equal(
        await guest.locator('#code').evaluate((e) => getComputedStyle(e).color),
        'rgb(194, 250, 98)',
      )
    }
    await guest.fill('#nick', name)
    await tap(guest, 'join')
    await guest.locator('#partyHub').waitFor()
  }
  const [, friend] = pages
  await host.waitForFunction(() => S.players.length === 4)
  await everyone('hub', 'lobby')
  const seats = await Promise.all(pages.map((p) => p.evaluate(() => S.me)))
  await screenshot(friend, 'guest-vi', true)
  assert.equal(await friend.locator('[data-a=pickGame]:disabled').count(), 5)
  for (const [width, height] of [
    [1350, 900],
    [1024, 768],
    [320, 568],
    [375, 667],
    [390, 844],
  ]) {
    await host.setViewportSize({ width, height })
    await screenshot(host, 'room-' + width, true)
  }
  await tap(host, 'partyPlayers')
  assert.equal(await host.locator('#roster .person').count(), 4)
  await screenshot(host, 'friends')
  await tap(host, 'close')
  await tap(friend, 'chat')
  await friend.fill('#msg', 'Ready to play')
  await friend.press('#msg', 'Enter')
  await host.waitForFunction(() => chat.length === 1)
  await tap(host, 'pickGame', 'oddword')
  await everyone('oddword', 'lobby')
  assert.equal(await friend.locator('dialog[open]').count(), 0)
  assert.equal(await host.evaluate(() => chat[0].text), 'Ready to play')
  await tap(host, 'start')
  await everyone('oddword', 'reveal')
  await tap(host, 'reveal')
  await host.waitForSelector('.secret.opened')
  await tap(host, 'advance', 'reveal')
  await everyone('oddword', 'clues')
  for (let i = 0; i < 4; i++) {
    await host.waitForFunction((n) => S.clues.length === n, i)
    const p = pages[seats.indexOf(await host.evaluate(() => S.turn))]
    await tap(p, 'reveal')
    if (i === 0) {
      await p.fill('#clue', 'A tricky clue')
      await tap(p, 'sendClue')
    } else await tap(p, 'voice')
    await p.waitForFunction((n) => S.clues.length === n + 1, i)
    assert.equal(await p.locator('.secret.opened').count(), 0)
    if (i === 1) await screenshot(host, 'handoff')
  }
  await everyone('oddword', 'discuss')
  await tap(host, 'advance', 'discuss')
  await everyone('oddword', 'vote')
  await tap(host, 'vote', seats[1])
  await screenshot(host, 'confirmation')
  assert.equal(await host.locator('dialog .choicePreview .avatar').count(), 1)
  await host.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    delete document.hidden
  })
  assert.equal(await host.locator('dialog[open]').count(), 0)
  assert.equal(await host.evaluate(() => me.voted), false)
  const words = await Promise.all(pages.map((p) => p.evaluate(() => S.secret.word[0])))
  const spy = words.findIndex((w) => words.filter((x) => x === w).length === 1)
  for (const [i, p] of pages.entries()) {
    await tap(p, 'vote', seats[i === spy ? (i + 1) % 4 : spy])
    if (p === friend) {
      await screenshot(p, 'confirm-vi')
      assert.equal(
        await p
          .locator('.focusRing')
          .evaluate(
            (e) =>
              e.getAnimations({ subtree: true }).filter((a) => a.effect.getTiming().duration > 5).length,
          ),
        0,
      )
    }
    await tap(p, 'confirm')
    if (i === 0) {
      await host.waitForFunction(() => me.voted)
      assert.equal(await host.locator('.phase-vote>.note').innerText(), 'Vote locked in')
    }
  }
  await everyone('oddword', 'end')
  await screenshot(host, 'totals')
  assert.equal(await host.locator('.voteBars .voteBar').count(), 2)
  await tap(host, 'revealRoles')
  await host.waitForSelector('.award.spy')
  const scores = await host.evaluate(() => S.players.map((p) => p.score))
  await tap(host, 'partyHub')
  await everyone('hub', 'lobby')
  await friend.reload()
  await friend.waitForSelector('#partyHub')
  await tap(host, 'pickGame', 'werewolf')
  await everyone('werewolf', 'lobby')
  for (const [i, p] of pages.entries()) {
    assert.equal(p.url(), url)
    assert.deepEqual(await p.evaluate(() => [S.me, S.players.map((q) => q.score)]), [seats[i], scores])
  }
  await host.tap('header a.hubLink')
  await everyone('hub', 'lobby')
  await tap(host, 'pickGame', 'starfall-crew')
  await everyone('starfall-crew', 'lobby')
  assert.deepEqual(errors, [])
  console.log('Shared hub, mobile layouts, private picks, return to hub, scores and second game passed')
} finally {
  await Promise.allSettled(
    pages.map((p) =>
      p.evaluate(() => S && socket.connected && socket.timeout(4000).emitWithAck('do', 'leave', null)),
    ),
  )
  await browser.close()
}
