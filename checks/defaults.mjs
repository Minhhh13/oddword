import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = process.env.BASE || 'http://localhost:3000'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const errors = []
const pages = []
const action = (page, name) => page.locator('[data-a="' + name + '"]').first()
const options = (page) => page.evaluate(() => S.options)
const lobby = (page) => page.waitForFunction(() => S?.phase === 'lobby')

async function open(url, context) {
  context ??= await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  pages.push(page)
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => errors.push(e))
  await page.goto(url)
  if (!url.endsWith('/pass.html')) await page.waitForFunction(() => socket.connected)
  return page
}

try {
  const host = await open(base + '/oddword')
  await host.fill('#nick', 'Lan')
  await action(host, 'create').click()
  await lobby(host)
  const original = await options(host)
  await host.selectOption('[data-set=timer]', '40')
  await host.waitForFunction(() => S.options.timer === 40)
  await host.selectOption('[data-set=spies]', '2')
  await host.waitForFunction(() => S.options.spies === 2)
  await action(host, 'cats').click()
  await action(host, 'cat').click()
  await action(host, 'apply').click()
  await host.waitForFunction(() => S.options.cats.length === 1)
  await host.locator('[data-v=blank]').click()
  await host.waitForFunction(() => S.options.blank)
  const saved = await options(host)
  await action(host, 'saveDefaults').click()
  await action(host, 'clearDefaults').waitFor()

  await action(host, 'leave').click()
  await action(host, 'confirm').click()
  await host.fill('#nick', 'Lan')
  await action(host, 'create').click()
  await lobby(host)
  assert.deepEqual(await options(host), saved)

  const guest = await open(host.url())
  await guest.fill('#nick', 'Huy')
  await action(guest, 'join').click()
  await lobby(guest)
  assert.deepEqual(await options(guest), saved)
  assert.equal(await guest.locator('[data-a=saveDefaults],[data-a=clearDefaults]').count(), 0)

  await host.selectOption('[data-set=timer]', '20')
  await guest.waitForFunction(() => S.options.timer === 20)
  await host.reload()
  await lobby(host)
  assert.deepEqual(await options(host), { ...saved, timer: 20 })

  const local = await open(base + '/pass.html', host.context())
  await lobby(local)
  assert.deepEqual(await options(local), saved)
  await action(local, 'clearDefaults').click()
  await action(local, 'saveDefaults').waitFor()
  assert.deepEqual(await options(local), saved)
  await local.reload()
  await lobby(local)
  assert.deepEqual(await options(local), original)
  assert.deepEqual(errors, [])
  console.log('Saved settings verified across new rooms, reconnects, guest views and pass-and-play')
} finally {
  await Promise.allSettled(
    pages.map((page) =>
      page.evaluate(() => S && socket?.connected && socket.timeout(2500).emitWithAck('do', 'leave', null)),
    ),
  )
  await browser.close()
}
