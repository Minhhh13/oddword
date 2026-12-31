import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 840 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(error))
  page.setDefaultTimeout(4000)
  const click = (action, value) =>
    page
      .locator(`[data-a="${action}"]${value ? `[data-v="${value}"]` : ''}`)
      .first()
      .click()
  const choose = async (action, value) => {
    await click(action, value)
    await click('confirm')
  }

  await page.goto((process.env.BASE || 'http://localhost:3000') + '/pass.html')
  const names = ['Anh', 'Bao', 'Xuan', 'Hanh', 'Minh']
  const roles = ['guardian', 'saboteur', 'oracle', 'gambler']
  for (const name of names) {
    await page.fill('#localName', name)
    await page.press('#localName', 'Enter')
  }
  for (const role of roles) await click('toggle', role)
  await click('start')
  const players = await page.evaluate(() =>
    Object.fromEntries(table.players.map(({ role, id, name }) => [role, { id, name }])),
  )
  assert.deepEqual(Object.keys(players).sort(), [...roles, 'civil'].sort())
  for (let i = 0; i < names.length; i++) {
    await click('localShow')
    const { id, role, ally } = await page.evaluate(() => ({ id: me.id, ...S.secret }))
    if (id === players.oracle.id) {
      assert.equal(role, 'oracle')
      const allyName = ally?.name ?? ally
      assert.ok([players.guardian, players.gambler, players.civil].some((p) => p.name === allyName))
      assert.ok((await page.locator('.secret').innerText()).includes(allyName))
    } else assert.ok(!ally)
    await click('ready')
  }

  const round = async (actions, target, shieldStatus) => {
    const count = await page.evaluate(() => table.alive.length)
    for (let i = 0; i < count; i++) await click('voice')
    for (let i = 0; i < count; i++) {
      await click('localShow')
      const role = await page.evaluate(() => S.secret.role)
      if (shieldStatus && role === 'gambler') {
        assert.equal(await page.locator('.roleStatus').innerText(), shieldStatus)
        assert.equal(await page.locator('[data-a=predict]').count(), 0)
      }
      if (actions[role]) await choose(...actions[role])
      await click('nextCheck')
    }
    await click('quirk', 'bluff')
    await page.waitForSelector('.quirkPop[data-kind=bluff]')
    assert.equal(await page.locator('.quirkPop b').count(), 0)
    await click('localDiscuss')
    assert.equal(await page.locator('.quirkTray').count(), 0)
    for (let i = 0; i < count; i++) {
      await click('localShow')
      const voter = await page.evaluate(() => me.id)
      if (voter === target.id) await choose('abstain')
      else await choose('vote', target.id)
    }
  }
  await round(
    { guardian: ['protect', players.civil.id], saboteur: ['sabotage', players.oracle.id] },
    players.civil,
  )
  assert.equal(await page.evaluate(() => S.phase), 'recap')
  const first = await page.evaluate(() => S.history.at(-1))
  assert.equal(first.savedName, players.civil.name)
  assert.equal(first.sabotaged, true)
  assert.equal(first.totals.find((v) => v.name === players.civil.name).count, 3)
  assert.ok(await page.evaluate(() => S.players.every((p) => p.alive)))

  await click('advance')
  await round({ gambler: ['predict', players.civil.id] }, players.civil)
  assert.equal(await page.evaluate(() => S.phase), 'recap')
  assert.equal(await page.locator('.prediction').count(), 0)
  await click('advance')
  await round({}, players.gambler, 'Shield ready')
  assert.equal(await page.evaluate(() => S.history.at(-1).savedName), players.gambler.name)
  assert.equal(await page.evaluate(() => table.alive.length), 4)
  await click('advance')
  await round({}, players.saboteur, 'Shield used')
  assert.equal(await page.evaluate(() => S.winner), 'civil')
  assert.equal(await page.evaluate(() => S.history.at(-1).name), players.saboteur.name)
  assert.equal(await page.locator('.award').count(), 0)
  await click('revealRoles')
  for (const role of roles) assert.equal(await page.locator('.award.' + role).count(), 1)
  assert.equal(await page.evaluate(() => S.players.find((p) => p.role === 'gambler').points), 1)
  assert.deepEqual(errors, [])
  console.log('Four-role pass & play game passed')
} finally {
  await browser.close()
}
