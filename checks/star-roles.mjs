// A six-player room fits every optional role exactly once. Exercise the same
// controls on phones in both languages, without fixing a particular deal.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = new URL(process.env.BASE || 'http://localhost:3000').origin
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const pages = [],
  errors = []
const abilities = ['navigator', 'envoy', 'jammer', 'corsair']
const tap = (p, action, value) =>
  p
    .locator('[data-a="' + action + '"]' + (value ? '[data-v="' + value + '"]' : ''))
    .first()
    .tap()
const choose = async (p, action, value) => {
  await tap(p, action, value)
  await tap(p, 'confirm')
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
    await p.waitForTimeout(450)
    await p.screenshot({ path: process.env.SNAPSHOTS + '/star-' + key + '.png', fullPage: true })
  }
}
async function enter(i, url) {
  const width = [320, 390, 375, 430, 360, 414][i]
  const ctx = await browser.newContext({
    viewport: { width, height: width === 320 ? 568 : 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: i % 2 ? 'no-preference' : 'reduce',
  })
  const p = await ctx.newPage()
  pages.push(p)
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(18000)
  if (i % 2 === 0)
    await p.addInitScript(() => {
      localStorage.lang = 'vi'
    })
  await p.goto(url)
  await p.waitForFunction(() => socket.connected)
  await p.fill('#nick', ['Bảo', 'Ivy', 'Nguyễn Hà', 'Kai', 'Quỳnh', 'Victor'][i])
  await tap(p, i ? 'join' : 'create')
  await p.waitForFunction(() => S?.phase === 'lobby')
  return p
}
const all = (fn) => Promise.all(pages.map(fn))
const phase = (name) => all((p) => p.waitForFunction((phase) => S?.phase === phase, name))
const roleMap = new Map()
const byRole = (key) => roleMap.get(key).p
async function propose(host, members) {
  await phase('discuss')
  const captain = await host.evaluate(() => S.captain)
  const p = [...roleMap.values()].find((seat) => seat.id === captain).p
  for (const role of members) await tap(p, 'pickCrew', roleMap.get(role).id)
  await tap(p, 'propose')
  await phase('ballot')
}
async function voteWith(role, key, yesCount) {
  const actor = byRole(role)
  for (const p of pages) assert.equal(await p.locator('[data-v="' + key + '"]').count(), 0)
  await tap(actor, 'reveal')
  await check(actor, key)
  await choose(actor, 'ballot', key)
  await actor.waitForFunction(() => me.voted)
  assert.equal(await actor.locator('.sfPrivate.opened').count(), 0)
  await Promise.all(
    pages.filter((p) => p !== actor).map((p, i) => choose(p, 'ballot', i < yesCount ? 'yes' : 'no')),
  )
}
try {
  const host = await enter(0, base + '/starfall-crew')
  for (const key of abilities) {
    await tap(host, 'toggle', key)
    await host.waitForFunction((key) => S.options[key], key)
  }
  await tap(host, 'saveDefaults')
  await host.waitForFunction(() => JSON.parse(localStorage['starfall-crew.gameDefaults.v1']).corsair)
  await check(host, 'specials-vi')
  await Promise.all([1, 2, 3, 4].map((i) => enter(i, host.url())))
  await host.waitForFunction(() => S.players.length === 5)
  assert.ok(await host.locator('[data-a=start]').isDisabled())
  const guest = await enter(5, host.url())
  await host.waitForFunction(() => S.players.length === 6)
  assert.ok(await guest.locator('[data-a=toggle][data-v=envoy]').isDisabled())
  await tap(host, 'start')
  await phase('reveal')
  await all(async (p) => {
    const [role, id] = await p.evaluate(() => [S.secret.role, S.me])
    roleMap.set(role, { p, id })
    await tap(p, 'ready')
  })
  assert.equal(roleMap.size, 6)
  await propose(host, ['navigator', 'jammer'])
  await voteWith('jammer', 'jam', 4)
  await phase('recap')
  assert.equal(await host.evaluate(() => S.history.at(-1).shift), -1)
  await check(host, 'shift')
  await tap(host, 'advance')
  await propose(host, ['navigator', 'jammer'])
  await voteWith('envoy', 'boost', 2)
  await phase('mission')
  assert.equal(await host.evaluate(() => S.history.at(-1).shift), 1)
  const nav = byRole('navigator')
  // Simulate a second browser tab on the same phone opening the same private
  // card. A submitted action must close both copies, including a stale prompt.
  const secondTab = await nav.context().newPage()
  secondTab.on('pageerror', (e) => errors.push(e.message))
  await secondTab.goto(nav.url())
  await secondTab.waitForFunction(() => S?.phase === 'mission' && S.secret?.role === 'navigator')
  await tap(secondTab, 'reveal')
  await tap(secondTab, 'mission', 'fly')
  await secondTab.locator('[data-a=confirm]').waitFor()
  await tap(nav, 'reveal')
  await check(nav, 'scan')
  await choose(nav, 'mission', 'scan')
  await nav.waitForFunction(() => S.secret.card === 'scan')
  await secondTab.waitForFunction(() => S.secret.card === 'scan')
  assert.equal(await secondTab.locator('.sfPrivate.opened, dialog[open]').count(), 0)
  await secondTab.close()
  assert.equal(await nav.evaluate(() => S.secret.reading), null)
  await tap(byRole('jammer'), 'reveal')
  await choose(byRole('jammer'), 'mission', 'fly')
  await phase('recap')
  await nav.reload()
  await nav.waitForFunction(() => S?.phase === 'recap')
  assert.equal(await nav.locator('.sfReading').count(), 0)
  await tap(nav, 'reveal')
  await nav.locator('.sfReading').waitFor()
  await check(nav, 'reading')
  await all(async (p) => {
    const reading = await p.evaluate(() => S.secret.reading)
    if (p === nav) assert.deepEqual(reading, { round: 1, count: 1 })
    else assert.equal(reading, undefined)
  })
  await tap(host, 'advance')
  await propose(host, ['corsair', 'engineer', 'envoy'])
  await all((p) => choose(p, 'ballot', 'yes'))
  await phase('mission')
  const corsair = byRole('corsair')
  await tap(corsair, 'reveal')
  await check(corsair, 'ambush')
  await choose(corsair, 'mission', 'ambush')
  for (const [key, action] of [
    ['engineer', 'rescue'],
    ['envoy', 'fly'],
  ]) {
    const p = byRole(key)
    await tap(p, 'reveal')
    await choose(p, 'mission', action)
  }
  await phase('recap')
  const result = await host.evaluate(() => S.history.at(-1))
  assert.equal(result.success, false)
  assert.equal(result.hits, 2)
  assert.equal(result.rescued, true)
  assert.deepEqual(errors, [])
  console.log(
    'Starfall Crew passed all four optional powers, ballot modifiers, saved settings, private scan recovery and a double hit against rescue.',
  )
} finally {
  await all((p) =>
    p
      .evaluate(() => S && socket.connected && socket.timeout(2000).emitWithAck('do', 'leave', null))
      .catch(() => {}),
  )
  await browser.close()
}
