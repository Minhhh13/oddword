import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
try {
  for (const source of [
    'https://offline.invalid/pass.html',
    (process.env.BASE || 'http://localhost:3000') + '/pass.html',
  ]) {
    const p = await b.newPage({ viewport: { width: 375, height: 840 } })
    const errors = []
    p.on('pageerror', (e) => {
      errors.push(e)
      console.error(e)
    })
    p.on('console', (msg) => {
      if (msg.type() === 'error') console.log(msg.text().slice(0, 200))
    })
    p.setDefaultTimeout(3000)
    const click = (a) =>
      p
        .locator('[data-a="' + a + '"]')
        .first()
        .click()
    if (source.includes('offline.invalid')) {
      await p.route('**/*', (route) =>
        route.request().url() === source ? route.fulfill({ path: 'public/pass.html' }) : route.abort(),
      )
    }
    await p.goto(source)
    await p.waitForSelector('#localName')
    await click('cats')
    await click('cat')
    await click('apply')
    for (const n of ['Anh', 'Bao', 'Xuan', 'Hanh']) {
      await p.fill('#localName', n)
      await p.press('#localName', 'Enter')
    }
    await p.locator('[data-v=detective]').click()
    await click('start')
    for (let i = 0; i < 4; i++) {
      await click('localShow')
      await click('ready')
    }
    for (let i = 0; i < 4; i++) await click('voice')
    for (let i = 0; i < 4; i++) {
      await click('localShow')
      if (await p.locator('[data-a=scan]').count()) {
        await click('scan')
        await click('confirm')
      }
      await click('nextCheck')
    }
    await click('localDiscuss')
    const spy = await p.evaluate(() => table.players.find((p) => p.role === 'spy').id)
    for (let i = 0; i < 4; i++) {
      await click('localShow')
      const vote = p.locator('[data-a=vote][data-v="' + spy + '"]')
      if (await vote.count()) await vote.click()
      else await click('vote')
      await click('confirm')
    }
    assert.equal(await p.evaluate(() => S.winner), 'civil')
    await click('again')
    await p.waitForSelector('#localName')
    assert.deepEqual(errors, [])
    console.log('Offline game passed for ' + source)
    await p.close()
  }
} finally {
  await b.close()
}
