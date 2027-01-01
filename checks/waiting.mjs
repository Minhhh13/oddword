import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = process.env.BASE || 'http://localhost:3000'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const players = []
const errors = []
const action = (page, name) => page.locator('[data-a="' + name + '"]')
const click = (page, name) => action(page, name).click()
const phase = (name) => Promise.all(players.map((p) => p.waitForFunction((x) => S?.phase === x, name)))

async function play(page) {
  const puzzle = page.locator('[data-keep="word-puzzle"]')
  if ((await puzzle.count()) && !(await puzzle.evaluate((el) => el.open)))
    await puzzle.locator('summary').click()
  const choices = action(page, 'spot')
  await choices.first().waitFor()
  assert.equal(await choices.count(), 5)
  const odd = page.locator('[data-a=spot].oddOne')
  assert.equal(await odd.count(), 1)
  const streak = () => Number(document.querySelector('.streak').textContent.trim())
  const before = await page.evaluate(streak)
  await odd.click()
  await page.waitForFunction(
    (next) => Number(document.querySelector('.streak').textContent.trim()) === next,
    before + 1,
  )
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  if (await puzzle.count()) await puzzle.locator('summary').click()
}

try {
  for (const [i, name] of ['Huy', 'Lan', 'Trí'].entries()) {
    const page = await browser.newPage({ viewport: { width: [320, 390, 412][i], height: 844 } })
    players.push(page)
    page.setDefaultTimeout(10000)
    page.on('pageerror', (e) => errors.push(e))
    await page.goto(i ? players[0].url() : base + '/oddword')
    await page.waitForFunction(() => socket.connected)
    await page.fill('#nick', name)
    await click(page, i ? 'join' : 'create')
    await page.waitForFunction(() => S?.phase === 'lobby')
  }

  const [host, guest, third] = players
  await click(host, 'start')
  await phase('reveal')
  await click(guest, 'ready')
  await play(guest)
  await click(host, 'ready')
  await click(third, 'ready')

  for (let i = 0; i < players.length; i++) {
    await Promise.all(
      players.map((p) => p.waitForFunction((n) => S.phase === 'clues' && S.clues.length === n, i)),
    )
    const current = await host.evaluate(() => S.players.findIndex((p) => p.id === S.turn))
    const speaker = players[current]
    assert.equal(await speaker.locator('[data-a=spot], [data-a=quirk], [data-a=moreQuirks]').count(), 0)
    const listener = players[(current + 1) % players.length]
    await play(listener)
    if (i === 0) {
      assert.equal(await action(listener, 'quirk').count(), 6)
      await click(listener, 'moreQuirks')
      assert.equal(await action(listener, 'quirk').count(), 6)
      await listener.locator('[data-a=quirk][data-v=popcorn]').click()
      await Promise.all(players.map((p) => p.waitForSelector('.quirkPop[data-kind=popcorn]')))
    }
    await click(speaker, 'voice')
  }

  await phase('discuss')
  await click(host, 'advance')
  await phase('vote')
  for (const player of players) {
    await click(player, 'abstain')
    await click(player, 'confirm')
    if (player === host) await play(player)
  }
  await phase('recap')
  for (const page of players) {
    assert.ok(
      await page.evaluate(
        () =>
          !chat.length &&
          S.players.every((p) => !p.score && p.alive) &&
          S.history.at(-1).abstained === 3,
      ),
    )
  }
  assert.deepEqual(errors, [])
  console.log('Waiting games, speaker handoff, reaction paging and unaffected scoring passed')
} finally {
  await Promise.allSettled(
    players.map((p) =>
      p.evaluate(() => S && socket.connected && socket.timeout(2500).emitWithAck('do', 'leave', null)),
    ),
  )
  await browser.close()
}
