import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const base = process.env.BASE || 'http://localhost:3000'
const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const errors = []
const click = (p, a) =>
  p
    .locator('[data-a="' + a + '"]')
    .first()
    .click({ timeout: 3500 })
const snap = async (p, n) => {
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'overflow at ' + n,
  )
  if (!process.env.SNAPSHOTS) return
  await p.waitForTimeout(120)
  await p.screenshot({ path: process.env.SNAPSHOTS + '/' + n + '.png', fullPage: true })
}
const players = []
try {
  for (const [i, width] of [1366, 390, 360, 430].entries()) {
    const p = await b.newPage({ viewport: { width, height: 840 } })
    players.push(p)
    p.on('pageerror', (e) => {
      errors.push(e)
      console.error(e)
    })
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text())
    })
    p.setDefaultTimeout(4000)
    await p.goto(i ? players[0].url() : base + '/oddword')
    await p.waitForFunction(() => socket.connected)
    if (i === 1) {
      await click(p, 'language')
      await p.locator('[data-a=lang][data-v="1"]').click()
      await snap(p, 'vi')
    }
    await click(p, 'avatars')
    await p
      .locator('[data-a=avatar]')
      .nth(i + 1)
      .click()
    await p.fill('#nick', ['Lan', 'Minh', 'Duy', 'Lee'][i])
    await click(p, i ? 'join' : 'create')
    await p.waitForSelector('.invite')
    if (!i) {
      await click(p, 'invite')
      await p.waitForFunction(() => document.querySelector('.qr').naturalWidth > 0)
      await click(p, 'close')
      await click(p, 'cats')
      await p.fill('#search', 'Viet')
      await snap(p, 'cats')
      await click(p, 'cat')
      await click(p, 'apply')
      await p.waitForFunction(() => S.options.cats.length)
      await p.locator('[data-v=detective]').click()
      await p.waitForFunction(() => S.options.detective)
    }
  }
  const [host, guest] = players
  await snap(host, 'lobby')
  await host.setViewportSize({ width: 390, height: 844 })
  await snap(host, 'hostphone')
  await host.locator('.revealOptions summary').click()
  await snap(host, 'roleoptions')
  await host.locator('.revealOptions summary').click()
  await host.setViewportSize({ width: 1366, height: 840 })
  await snap(guest, 'mobile')
  await click(host, 'chat')
  await host.fill('#msg', '<a> hey!')
  await host.press('#msg', 'Enter')
  await click(host, 'close')
  await click(guest, 'chat')
  await guest.getByText('<a> hey!').waitFor()
  await click(guest, 'close')
  await click(host, 'start')
  for (const [i, p] of players.entries()) {
    await click(p, 'reveal')
    if (i === 0) await snap(p, 'dealt')
    if (i === 1) await snap(p, 'dealtvi')
    await click(p, 'ready')
  }
  for (let i = 0; i < 4; i++) {
    await host.waitForFunction((n) => S.phase === 'clues' && S.clues.length === n, i)
    const turn = await host.evaluate(() => S.players.findIndex((p) => p.id === S.turn))
    const p = players[turn]
    await p.fill('#clue', 'Hint ' + i)
    await p.press('#clue', 'Enter')
  }
  await host.waitForFunction(() => S.phase === 'discuss')
  await snap(host, 'discussion')
  await click(host, 'advance')
  await host.waitForFunction(() => S.phase === 'vote')
  await snap(host, 'vote')
  for (const p of players) {
    await p.waitForSelector('.voteGrid .avatar')
    const avatar = await p.locator('.voteGrid .avatar').first().boundingBox()
    // A moving icon's transformed box can have subpixel rounding differences in Chromium.
    assert.ok(Math.abs(avatar.width - avatar.height) < 0.001, 'voting avatars should be square')
  }
  const hands = await Promise.all(players.map((p) => p.evaluate(() => S.secret.word[0])))
  const odd = hands.findIndex((w) => hands.filter((v) => v === w).length === 1)
  for (const [i, p] of players.entries()) {
    const id = await p.evaluate((n) => S.players[n].id, i === odd ? (i + 1) % 4 : odd)
    await p.locator('[data-a=vote][data-v="' + id + '"]').click()
    await click(p, 'confirm')
  }
  await host.waitForFunction(() => S.phase === 'end')
  assert.equal(await host.evaluate(() => S.winner), 'civil')
  await snap(host, 'end')
  await guest.waitForSelector('.phase-end')
  assert.equal(await guest.locator('[data-a=revealRoles]').count(), 0)
  assert.equal(await host.locator('.award').count(), 0)
  await click(host, 'revealRoles')
  for (const p of players) {
    await p.waitForSelector('.award.spy')
    assert.equal(await p.locator('.award').count(), 4)
    assert.equal(await p.locator('.gain').count(), 3)
  }
  await snap(guest, 'guestroles')
  await snap(host, 'hostroles')
  await click(host, 'again')
  await guest.waitForSelector('.invite')
  await guest.reload()
  await guest.waitForSelector('.invite')
  assert.equal(await guest.evaluate(() => S.players.length), 4)
  for (const p of players) {
    await click(p, 'leave')
    await click(p, 'confirm')
    await p.waitForSelector('#nick')
  }
  assert.deepEqual(errors, [])
  console.log('Browser game passed')
} finally {
  await b.close()
}
