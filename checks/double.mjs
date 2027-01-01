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
  // Six roles need six seats. An enabled Warden saves the Jammer while the
  // Tracker counts spy signals and the Jammer stops a successful backup.
  const keys = ['relay', 'scout', 'analyst', 'jammer', 'tracker', 'warden']
  for (const key of keys) {
    await host.locator('.dtEquip[data-v="' + key + '"]').click()
    await guests[0].waitForFunction((key) => S.options[key], key)
  }
  await inspect(host, 'role-settings')
  await inspect(guests[0], 'role-settings-vi')
  await click(guests[0], 'dtGuide')
  await inspect(guests[0], 'role-guide')
  await click(guests[0], 'close')
  await click(host, 'saveDefaults')
  assert.ok(await host.locator('[data-a=start]').isDisabled())
  const extra = await open(375, host.url())
  await extra.fill('#nick', 'Nguyễn Khánh Ngọc')
  await click(extra, 'join')
  await phase(extra, 'lobby')
  await host.waitForFunction(() => S.players.length === 6)
  await click(host, 'start')
  const roles = {}
  await Promise.all(
    pages.map(async (p) => {
      await phase(p, 'reveal')
      const key = await p.evaluate(() => S.secret.special || 'civil')
      roles[key] = { p, id: await p.evaluate(() => S.me) }
      assert.equal(await p.locator('.dtGadget').count(), 0)
      if (key !== 'civil') {
        await click(p, 'reveal')
        await p.locator('.dtGadget').waitFor()
        if (p === guests[0] || key === 'relay') await inspect(p, 'role-card-' + key)
      }
      await click(p, 'ready')
    }),
  )
  const clues = async () => {
    for (let i = 0; i < pages.length; i++) {
      await host.waitForFunction(
        (n) => S.phase === 'clues' && S.clues.filter((c) => c.round === S.round).length === n,
        i,
      )
      await host.evaluate(() => doAction('advance', S.phase))
    }
    await Promise.all(pages.map((p) => phase(p, 'discuss')))
  }
  await clues()
  const signal = async (key, target) => {
    const { p } = roles[key],
      id = roles[target].id
    await click(p, 'signalPicker')
    await p.click('[data-a=signal][data-v="' + id + '"]')
    await p.waitForFunction((id) => S.secret.signal === id, id)
  }
  await signal('relay', 'warden')
  const targets = {
    relay: ['scout'],
    jammer: ['relay'],
    analyst: ['scout', 'warden'],
    scout: [],
    tracker: ['relay'],
    warden: ['jammer'],
  }
  await Promise.all(
    keys.map(async (key) => {
      const { p } = roles[key]
      await click(p, 'signalPicker')
      await click(p, 'dtOpenPower')
      for (const target of targets[key]) {
        assert.ok(await p.locator('[data-a=dtUsePower]').isDisabled())
        await p.click('[data-a=dtChoose][data-v="' + roles[target].id + '"]')
      }
      await inspect(p, 'power-' + key)
      await click(p, 'dtUsePower')
      await p.locator('.dtPicker .dtGadget.used').waitFor()
      await inspect(p, 'decoded-' + key)
      assert.ok(await p.evaluate(() => S.players.every((q) => !q.ability && !q.role && !q.special)))
      await click(p, 'close')
    }),
  )
  assert.equal(await roles.analyst.p.evaluate(() => S.secret.ability.same), false)
  assert.equal(await roles.tracker.p.evaluate(() => S.secret.ability.arrivals), undefined)
  assert.equal(await roles.warden.p.evaluate(() => S.secret.ability.saved), undefined)
  await signal('scout', 'relay')
  await host.evaluate(() => doAction('advance', S.phase))
  await Promise.all(
    pages.map(async (p) => {
      await phase(p, 'vote')
      await p.evaluate(
        (id) => (id === S.me ? doAction('abstain') : doAction('vote', id)),
        roles.jammer.id,
      )
      await phase(p, 'recap')
    }),
  )
  assert.equal(await roles.tracker.p.evaluate(() => S.secret.ability.arrivals), 1)
  assert.equal(await roles.warden.p.evaluate(() => S.secret.ability.saved), true)
  await click(roles.tracker.p, 'dtReceipt')
  assert.equal(await roles.tracker.p.locator('.dtPings .on').count(), 1)
  await inspect(roles.tracker.p, 'tracked')
  await click(roles.tracker.p, 'close')
  await click(roles.relay.p, 'dtReceipt')
  await inspect(roles.relay.p, 'jammed')
  assert.equal(await roles.relay.p.evaluate(() => S.secret.echo.blocked), true)
  await click(roles.relay.p, 'close')
  await host.evaluate(() => doAction('advance', S.phase))
  await clues()
  await signal('relay', 'scout')
  await signal('scout', 'relay')
  await host.evaluate(() => doAction('skipVote', S.phase))
  await phase(host, 'end')
  assert.equal(await host.evaluate(() => S.winner), 'spy')
  await click(roles.warden.p, 'dtReceipt')
  await inspect(roles.warden.p, 'protected')
  await click(roles.warden.p, 'close')
  await click(host, 'revealRoles')
  await host.locator('.dtLog summary').click()
  await host.click('[data-a=dtReplay][data-v="1"]')
  assert.equal(await host.locator('.dtRoute').count(), 3)
  for (const key of keys) assert.equal(await host.locator('.award.' + key).count(), 1)
  await inspect(host, 'role-replay')
  assert.deepEqual(errors, [])
  console.log(
    'Double Trouble passed for six browsers, including a hidden deal, private signals, reconnect, voting, reveals and all six specialists.',
  )
} finally {
  await Promise.allSettled(
    pages.map((p) =>
      p.evaluate(() => S && socket?.connected && socket.timeout(2500).emitWithAck('do', 'leave', null)),
    ),
  )
  await browser.close()
}
