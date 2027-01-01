import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = new URL(process.env.BASE || 'http://localhost:3000').origin
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const pages = []
const errors = []
async function open(width, height, reducedMotion = 'no-preference') {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: width < 600,
    hasTouch: width < 600,
    reducedMotion,
  })
  pages.push(page)
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(base + '/')
  await page.locator('#rail button').first().waitFor()
  assert.equal(await page.locator('#rail button').count(), 8)
  assert.equal(await page.locator('#play').getAttribute('href'), '/oddword')
  assert.ok(await page.locator('.art').evaluate((img) => img.complete && img.naturalWidth > 0))
  await layout(page)
  return page
}

async function layout(page) {
  const problems = await page.evaluate(async () => {
    await document.fonts.ready
    const out = []
    const sheet = document.querySelector('dialog[open]')
    for (const el of [document.documentElement, sheet].filter(Boolean)) {
      if (el.scrollWidth > el.clientWidth + 1) out.push(el.tagName + ' overflows')
    }
    for (const el of document.querySelectorAll(
      sheet ? 'dialog[open] button' : 'nav button, .actions > *',
    )) {
      const r = el.getBoundingClientRect()
      if (r.width && (r.left < -1 || r.right > innerWidth + 1)) out.push(el.id || el.textContent)
    }
    return out
  })
  assert.deepEqual(problems, [], 'Overflow at ' + page.viewportSize().width + 'px')
}

async function language(page, lang) {
  await page.click('#language')
  await page.click('[data-locale=' + lang + ']')
  await page.locator('html[lang=' + lang + ']').waitFor()
  assert.equal(
    (await page.innerText('#play')).trim().toLowerCase(),
    lang === 'vi' ? 'chơi ngay' : 'play now',
  )
  await layout(page)
}

async function sheet(page, trigger) {
  await trigger.click()
  await page.locator('dialog[open] #sheetTitle').waitFor()
  assert.ok((await page.textContent('#sheetTitle')).trim())
  await layout(page)
}
async function close(page) {
  await page.click('#close')
  await page.locator('dialog[open]').waitFor({ state: 'hidden' })
}

try {
  const desktop = await open(1350, 900)
  const rail = desktop.locator('#rail')
  // Complete the smooth scroll before changing direction.
  for (const action of ['#next', '#prev']) {
    const before = await rail.evaluate((el) => el.scrollLeft)
    await rail.evaluate((el) => {
      el.dataset.settled = 'false'
      el.addEventListener(
        'scrollend',
        () => {
          el.dataset.settled = 'true'
        },
        { once: true },
      )
    })
    await desktop.click(action)
    await desktop.locator('#rail[data-settled=true]').waitFor()
    const after = await rail.evaluate((el) => el.scrollLeft)
    assert.ok(action === '#next' ? after > before : after < before, action + ' did not move rail')
  }
  for (const preview of await desktop.locator('#rail button').all()) {
    await sheet(desktop, preview)
    await close(desktop)
  }
  await language(desktop, 'vi')
  await language(desktop, 'en')

  const host = await open(390, 844)
  await language(host, 'vi')
  await sheet(host, host.locator('#rules'))
  await host.locator('dialog a[href="/pass.html"]').waitFor()
  await close(host)
  await sheet(host, host.locator('#profile'))
  await host.fill('#nickname', 'Hà Minh')
  await host.click('[data-avatar="5"]')
  await host.click('dialog form button[type=submit]')
  await host.locator('dialog[open]').waitFor({ state: 'hidden' })
  await host.click('#play')
  await host.waitForURL(base + '/oddword')
  await host.locator('html[lang=vi] #nick').waitFor()
  assert.equal(await host.inputValue('#nick'), 'Hà Minh')
  await host.waitForFunction(() => socket.connected)
  await host.click('[data-a=create]')
  await host.waitForFunction(() => S?.phase === 'lobby')
  assert.equal(await host.evaluate(() => S.players[0].avatar), 5)
  const code = new URL(host.url()).searchParams.get('room')
  assert.match(code, /^[A-HJ-NP-Z2-9]{5}$/)

  // Join only the temporary room created by this run, in an independent browser profile.
  const guest = await open(320, 568, 'reduce')
  await language(guest, 'vi')
  await sheet(guest, guest.locator('#rail button').first())
  await close(guest)
  await language(guest, 'en')
  await sheet(guest, guest.locator('#join'))
  await guest.fill('#roomCode', code)
  await guest.click('dialog form button[type=submit]')
  await guest.waitForURL(base + '/?room=' + code)
  await guest.locator('html[lang=en] #nick').waitFor()
  assert.equal(await guest.inputValue('#code'), code)
  assert.equal(await guest.inputValue('#nick'), '')
  await guest.waitForFunction(() => socket.connected)
  await guest.fill('#nick', 'Lan')
  await guest.click('[data-a=join]')
  await guest.waitForFunction(() => S?.phase === 'lobby')
  await host.waitForFunction(() => S.players.length === 2)
  assert.deepEqual(errors, [])
  console.log(
    'Portal passed at 320, 390 and 1350px including previews, rules, profiles, languages and a live room invitation',
  )
} finally {
  await Promise.allSettled(
    pages.map((p) =>
      p.evaluate(
        () =>
          typeof S !== 'undefined' &&
          S &&
          socket?.connected &&
          socket.timeout(2500).emitWithAck('do', 'leave', null),
      ),
    ),
  )
  await browser.close()
}
