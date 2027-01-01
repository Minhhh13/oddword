import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mixes } from '../mixes.js'

const base = process.env.BASE || 'http://localhost:3000'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const pages = []
const errors = []
async function phone(w, h, vi) {
  const page = await browser.newPage({
    viewport: { width: w, height: h },
    isMobile: true,
    hasTouch: true,
    reducedMotion: vi ? 'reduce' : 'no-preference',
  })
  if (vi) await page.addInitScript(() => (localStorage.lang = 'vi'))
  page.on('pageerror', (e) => errors.push(e.message))
  pages.push(page)
  return page
}
const tap = (page, action, value) =>
  page.tap('[data-a="' + action + '"]' + (value == null ? '' : '[data-v="' + value + '"]'))
const waitMode = (mode) =>
  Promise.all(
    pages.map((p) => p.waitForFunction((m) => S && gameMode() === m && S.phase === 'lobby', mode)),
  )
async function checkLayout(p) {
  await p.evaluate(() => document.fonts.ready)
  assert.deepEqual(
    await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          'html,.settings,.defaultControls,.roleOption,.modal,.mixCard,.mixSummary,.modalTitle',
        ),
      ]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.className || el.tagName),
    ),
    [],
  )
}
try {
  const host = await phone(320, 568, true)
  await host.goto(base + '/midnight-manor')
  await host.fill('#nick', 'Thảo')
  await tap(host, 'create')
  await waitMode('midnight-manor')
  const friend = await phone(390, 844, false)
  await friend.goto(host.url())
  await friend.fill('#nick', 'Ted')
  await tap(friend, 'join')
  await waitMode('midnight-manor')
  // Both clicks run before the server can acknowledge either.
  assert.deepEqual(
    await host.evaluate(() => {
      for (const v of ['extra', 'guard'])
        document.querySelector('[data-a=toggle][data-v=' + v + ']').click()
      return [S.options.extra, S.options.guard]
    }),
    [true, false],
  )
  await friend.waitForFunction(() => S.options.extra && !S.options.guard)
  const codes = await host.evaluate(() => [S.me, S.code])
  const selected = {}
  for (const [mode, matrix] of Object.entries(mixes)) {
    if (mode !== 'midnight-manor') {
      await host.tap('.hubLink')
      await waitMode('hub')
      await tap(host, 'pickGame', mode)
      await waitMode(mode)
    }
    assert.equal(await friend.locator('.mixButton').count(), 0)
    const before = await host.evaluate(() => S.options)
    await tap(host, 'mixes')
    await checkLayout(host)
    const names = await host.locator('.mixCard .mixSummary strong').allTextContents()
    assert.deepEqual(
      names,
      matrix.map((m) => m.name[1]),
    )
    assert.doesNotMatch(await host.locator('.mixSheet').innerText(), /undefined|Khán giả|Spectator/)
    const i = mode === 'werewolf' ? 1 : 3
    await tap(host, 'applyMix', i)
    await friend.waitForFunction(
      (opts) => Object.entries(opts).every(([k, v]) => S.options[k] === v),
      matrix[i].options,
    )
    await host.waitForFunction(() => edits.size === 0)
    selected[mode] = { ...before, ...matrix[i].options }
    assert.deepEqual(await host.evaluate(() => S.options), selected[mode])
    await tap(host, 'saveDefaults')
    assert.deepEqual(await host.evaluate(() => readGameDefaults()), selected[mode])
    await checkLayout(host)
    await checkLayout(friend)
    await tap(host, 'mixes')
    assert.equal(await host.locator('.mixCard[aria-pressed=true]').getAttribute('data-v'), String(i))
    await tap(host, 'close')
  }
  await host.tap('.hubLink')
  await waitMode('hub')
  await tap(host, 'pickGame', 'oddword')
  await waitMode('oddword')
  assert.equal(await host.locator('.mixButton').count(), 0)
  await host.tap('.hubLink')
  await waitMode('hub')
  await tap(host, 'pickGame', 'midnight-manor')
  await waitMode('midnight-manor')
  await host.reload()
  await waitMode('midnight-manor')
  assert.deepEqual(await host.evaluate(() => [S.me, S.code]), codes)
  assert.deepEqual(await host.evaluate(() => S.options), selected['midnight-manor'])
  await tap(host, 'mixes')
  await tap(host, 'applyMix', 0)
  await friend.waitForFunction(() => !S.options.forger && S.options.guard)
  assert.deepEqual(errors, [])
  console.log(
    'Role mixes, rapid edits, spectator-safe labels, saved presets, return from Oddword and phone layouts passed.',
  )
} finally {
  await Promise.allSettled(
    pages.map((p) =>
      p.evaluate(() => S && socket.connected && socket.timeout(4000).emitWithAck('do', 'leave', null)),
    ),
  )
  await browser.close()
}
