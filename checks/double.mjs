import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = new URL(process.env.BASE || 'http://localhost:3000').origin
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const errors = []
const pages = []
async function open(width, url) {
  const page = await browser.newPage({
    viewport: { width, height: width === 320 ? 568 : 844 },
    isMobile: width < 600,
    hasTouch: width < 600,
    reducedMotion: width === 320 ? 'reduce' : 'no-preference',
  })
  pages.push(page)
  page.setDefaultTimeout(18000)
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(url)
  await page.waitForFunction(() => socket.connected)
  return page
}
const click = (p, name) =>
  p
    .locator('[data-a="' + name + '"]')
    .first()
    .click()
const phase = (p, value) => p.waitForFunction((v) => S?.phase === v, value)
async function inspect(page, step) {
  assert.ok(
    await page.evaluate(async () => {
      await document.fonts.ready
      const modal = document.querySelector('.modal')
      return (
        document.documentElement.scrollWidth <= innerWidth + 1 &&
        (!modal || modal.scrollWidth <= modal.clientWidth + 1)
      )
    }),
    'Overflow at ' + step,
  )
  if (process.env.SNAPSHOTS) {
    await page.waitForTimeout(300)
    await page.screenshot({ path: process.env.SNAPSHOTS + '/dt-' + step + '.png', fullPage: true })
  }
}

try {
  const host = await open(390, base + '/double-trouble')
  await inspect(host, 'entry')
  await click(host, 'rules')
  await host.locator('.dtRules').waitFor()
  await click(host, 'close')
  await host.fill('#nick', 'Hà')
  await click(host, 'create')
  await phase(host, 'lobby')
  assert.equal(await host.evaluate(() => S.mode), 'double-trouble')
  assert.ok(await host.locator('[data-a=start]').isDisabled())
  await host.selectOption('[data-set=rounds]', '4')
  await host.waitForFunction(() => S.options.rounds === 4)
  await click(host, 'saveDefaults')
  await host.locator('[data-a=clearDefaults]').waitFor()
  const guests = await Promise.all(
    [320, 375, 430, 1200].map(async (width, i) => {
      const p = await open(width, host.url())
      assert.equal(await p.getAttribute('html', 'data-mode'), 'double-trouble')
      if (!i) {
        await click(p, 'language')
        await p.click('[data-a=lang][data-v="1"]')
      }
      await p.fill('#nick', ['Linh', 'Milo', 'Luna', '<Kim>'][i])
      await click(p, 'join')
      await phase(p, 'lobby')
      return p
    }),
  )
  await host.waitForFunction(() => S.players.length === 5)
  await inspect(host, 'lobby')
  await inspect(guests[0], 'lobby-vi')
  await click(host, 'start')
  const hands = await Promise.all(
    pages.map(async (p) => {
      await phase(p, 'reveal')
      const hand = await p.evaluate(() => ({ id: S.me, word: S.secret.word, role: S.secret.role }))
      assert.equal(await p.locator('.secret h2').count(), 0, 'Cards are hidden on deal')
      assert.ok(await p.evaluate(() => S.players.every((q) => !('role' in q))))
      if (p === host) await inspect(host, 'card')
      await click(p, 'reveal')
      await p.locator('.secret h2').waitFor()
      assert.ok((await p.innerText('.secret h2')).includes(hand.word[0]))
      if (p === guests[0]) await inspect(p, 'card-vi')
      await click(p, 'ready')
      return { p, ...hand }
    }),
  )
  const spies = hands.filter((h) => h.role === 'spy')
  assert.equal(spies.length, 2)
  assert.deepEqual(spies[0].word, spies[1].word)
  for (let i = 0; i < hands.length; i++) {
    await host.waitForFunction((n) => S.phase === 'clues' && S.clues.length === n, i)
    const id = await host.evaluate(() => S.turn)
    await click(hands.find((h) => h.id === id).p, 'voice')
  }
  await Promise.all(pages.map((p) => phase(p, 'discuss')))
  await inspect(host, 'discuss')
  // Both undercover players identify each other. Every civilian makes a decoy pick.
  await Promise.all(
    hands.map(async ({ p, id }) => {
      const target = spies.find((q) => q.id !== id).id
      await click(p, 'signalPicker')
      if (p === host) await inspect(p, 'picker')
      if (p === guests[0]) await inspect(p, 'picker-vi')
      await p.click('[data-a=signal][data-v="' + target + '"]')
      await p.waitForFunction((v) => S.secret.signal === v, target)
      assert.ok(await p.evaluate(() => S.players.every((q) => !('signal' in q))))
    }),
  )
  const oldSignal = await guests[0].evaluate(() => S.secret.signal)
  await guests[0].reload()
  await phase(guests[0], 'discuss')
  assert.equal(await guests[0].evaluate(() => S.secret.signal), oldSignal)
  await Promise.all(pages.map((p) => click(p, 'ready')))
  await phase(host, 'vote')
  await inspect(host, 'vote')
  await Promise.all(
    pages.map(async (p) => {
      await click(p, 'abstain')
      await click(p, 'confirm')
    }),
  )
  await phase(host, 'end')
  assert.equal(await host.evaluate(() => S.winner), 'spy')
  assert.equal(await host.evaluate(() => S.reason), 'linked')
  assert.equal(await host.locator('.dtLog,.award').count(), 0)
  await inspect(host, 'linked')
  await click(host, 'revealRoles')
  await host.locator('.dtLog summary').click()
  assert.equal(await host.locator('.award.spy').count(), 2)
  assert.equal(await host.locator('.gain').count(), 2)
  await inspect(host, 'signals')
  await click(host, 'again')
  await Promise.all(pages.map((p) => phase(p, 'lobby')))
  assert.ok(await host.evaluate(() => S.players.length === 5 && !S.transmissions && !S.secret))
  assert.deepEqual(errors, [])
  console.log(
    'Double Trouble passed for five browsers, including a hidden deal, private signals, reconnect, voting, reveals and rematch.',
  )
} finally {
  await Promise.allSettled(
    pages.map((p) =>
      p.evaluate(() => S && socket?.connected && socket.timeout(2500).emitWithAck('do', 'leave', null)),
    ),
  )
  await browser.close()
}
