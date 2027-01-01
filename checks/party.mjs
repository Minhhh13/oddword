import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = process.env.BASE || 'http://localhost:3000'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const players = []
const errors = []
const click = (page, action) =>
  page
    .locator('[data-a="' + action + '"]')
    .first()
    .click()
const phase = (page, expected) => page.waitForFunction((name) => S?.phase === name, expected)

async function open(url, context) {
  context ??= await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror', (error) => errors.push(error))
  await page.goto(url)
  await page.waitForFunction(() => socket.connected)
  return page
}

async function spokenRound(round) {
  const host = players[0]
  for (let i = 0; i < players.length; i++) {
    await host.waitForFunction(
      ({ round, i }) =>
        S.phase === 'clues' &&
        S.round === round &&
        S.clues.filter((c) => c.round === round).length === i,
      { round, i },
    )
    const speaker = await host.evaluate(() => S.players.findIndex((p) => p.id === S.turn))
    await click(players[speaker], 'voice')
  }
  await phase(host, 'discuss')
  assert.ok(await host.evaluate(() => S.clues.every((c) => c.kind === 'voice')))
}

try {
  for (const name of ['Lan', 'Minh', 'Duy']) {
    const page = await open(players[0]?.url() || base + '/oddword')
    await page.fill('#nick', name)
    await click(page, players.length ? 'join' : 'create')
    await phase(page, 'lobby')
    players.push(page)
  }
  const [host, guest] = players
  await click(guest, 'themes')
  await guest.locator('[data-a=theme][data-v=lagoon]').click()
  await guest.waitForSelector('html[data-theme=lagoon]')
  assert.equal(await host.locator('html').getAttribute('data-theme'), 'midnight')

  const photo = await host.locator('#roster .avatar').first().screenshot()
  await click(host, 'profile')
  await host.fill('#profileName', 'Hà My')
  await host.setInputFiles('#photoFile', { name: 'avatar.png', mimeType: 'image/png', buffer: photo })
  await host.waitForSelector('#previewFace img.photo')
  await click(host, 'saveProfile')
  await guest.waitForFunction(() => document.querySelector('#roster img.photo')?.naturalWidth > 0)
  await guest.locator('#roster').getByText('Hà My', { exact: false }).first().waitFor()

  const twin = await open(guest.url(), guest.context())
  await phase(twin, 'lobby')
  assert.equal(await twin.evaluate(() => S.me), await guest.evaluate(() => S.me))
  assert.equal(await twin.locator('html').getAttribute('data-theme'), 'lagoon')
  await twin.waitForSelector('#roster img.photo')

  await click(host, 'cats')
  await click(host, 'cat')
  await click(host, 'apply')
  await guest.waitForFunction(() => S.options.cats.length === 1)
  const hide = host.locator('[data-v=hideCategories]')
  if (!(await hide.isVisible())) await hide.locator('xpath=ancestor::details/summary').click()
  await hide.click()
  await host.waitForFunction(() => S.options.hideCategories && S.options.cats.length === 1)
  for (const page of [guest, twin]) {
    await page.waitForFunction(() => socket.connected && S?.options.hideCategories)
    assert.deepEqual(await page.evaluate(() => S.options.cats), [])
    assert.equal(await page.evaluate(() => S.players.length), 3)
  }
  await twin.close()
  await click(host, 'start')
  await phase(guest, 'reveal')
  assert.equal(await guest.evaluate(() => S.cat), undefined)
  await click(host, 'advance')
  await spokenRound(1)
  assert.equal(await host.locator('[data-a=quirk]').count(), 6)
  await guest.emulateMedia({ reducedMotion: 'reduce' })
  // Rotating or moving the browser must preserve one usable set of host controls.
  for (const [width, height] of [
    [1280, 720],
    [568, 320],
    [390, 844],
  ]) {
    await host.setViewportSize({ width, height })
    await host.locator((width > 790 ? '.hostDesk' : '.board') + ' [data-a=skipVote]').waitFor()
    assert.equal(await host.locator('[data-a=skipVote]').count(), 1)
    assert.ok(
      await host.evaluate(() => {
        const nav = document.querySelector('header nav').getBoundingClientRect()
        const bar = document.querySelector('.roomBar').getBoundingClientRect()
        return (
          (nav.right <= bar.left || nav.bottom <= bar.top) &&
          document.documentElement.scrollHeight <= innerHeight + 1
        )
      }),
      'The toolbars fit at ' + width,
    )
  }
  const reactions = host.locator('.reactionTray summary')
  await reactions.click()
  await host.keyboard.press('Escape')
  assert.equal(await host.locator('.quirks').isVisible(), false)
  await reactions.click()
  await host.locator('[data-a=quirk][data-v=eyes]').click()
  assert.equal(await host.locator('.quirks').isVisible(), false)
  await guest.waitForSelector('.quirkPop[data-kind=eyes]')
  assert.equal(await guest.locator('.quirkPop b').innerText(), 'Hà My')
  assert.equal(
    await guest.locator('.quirkPop').evaluate((el) => el.getAnimations({ subtree: true }).length),
    0,
  )
  assert.equal(await guest.evaluate(() => chat.length), 0)
  await host.waitForSelector('.seatFace[data-kind=eyes]')
  await host.waitForSelector('.portrait[data-kind=eyes]', { state: 'attached' })
  await click(host, 'skipVote')
  await click(host, 'confirm')
  await phase(host, 'recap')
  assert.equal(await host.evaluate(() => S.history.at(-1).skipped), true)
  await click(host, 'advance')
  await spokenRound(2)
  await click(host, 'advance')
  for (const page of players) {
    await phase(page, 'vote')
    assert.ok(await page.getByRole('button', { name: /vote to skip/i }).isVisible())
    await click(page, page === host ? 'vote' : 'abstain')
    await click(page, 'confirm')
  }
  for (const page of players) {
    await phase(page, 'recap')
    const recap = await page.evaluate(() => S.history.at(-1))
    assert.equal(recap.abstained, 2)
    assert.equal(recap.skipped, true)
    assert.equal(recap.totals[0].count, 1)
    assert.match(await page.locator('.summary').innerText(), /skip[^0-9]*2/i)
    assert.ok(await page.evaluate(() => S.players.every((p) => p.alive && p.online)))
  }
  assert.deepEqual(errors, [])
  console.log(
    'Party checks passed for profiles, themes, shared tabs, hidden categories, spoken clues, host skips and counted skip ballots',
  )
} finally {
  await Promise.allSettled(
    players.map((page) =>
      page.evaluate(
        () => S && socket.connected && socket.timeout(2500).emitWithAck('do', 'leave', null),
      ),
    ),
  )
  await browser.close()
}
