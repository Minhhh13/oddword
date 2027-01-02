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
  await page.locator('#playable a').first().waitFor()
  assert.equal(await page.locator('#playable a').count(), 4)
  assert.equal(await page.locator('#rail button').count(), 7)
  assert.equal(await page.locator('#play').getAttribute('href'), '/oddword')
  assert.ok(await page.locator('.art').evaluate((img) => img.complete && img.naturalWidth > 0))
  await layout(page)
  return page
}

async function layout(page) {
  const create = page.locator('header #create')
  assert.ok(await create.isVisible(), 'Create room must be visible in the header')
  const lang = await page.locator('html').getAttribute('lang')
  assert.equal(
    (await create.innerText()).trim().replace(/\s+/g, ' ').toLowerCase(),
    lang === 'vi' ? 'tạo phòng' : 'create a room',
  )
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
    if (!sheet) {
      if (document.documentElement.scrollHeight > innerHeight + 1)
        out.push('Portal must fit in one screen')
      for (const content of document.querySelectorAll(
        '.pgShelf .gameArt, .pgShelf .gameLink b, .pgShelf .actions, .pgShelf h1',
      )) {
        const box = content.getBoundingClientRect()
        if (box.height < 10 || box.top < -1 || box.bottom > innerHeight + 1)
          out.push('Clipped game content: ' + content.className)
      }
      for (const cell of document.querySelectorAll('#playable .gameCell')) {
        const bounds = cell.getBoundingClientRect()
        const poster = cell.querySelector('.gameArt').getBoundingClientRect()
        const info = cell.querySelector('.gameInfo').getBoundingClientRect()
        if (poster.bottom > info.top + 1) out.push('Guide overlaps poster')
        for (const el of cell.querySelectorAll('.gameLink, b, small')) {
          if (el.getBoundingClientRect().bottom > bounds.bottom + 1)
            out.push('Game card spills into next row: ' + el.innerText)
        }
      }
      const create = document.querySelector('header #create').getBoundingClientRect()
      const join = document.querySelector('#join').getBoundingClientRect()
      for (const button of document.querySelectorAll('header #create, header #join')) {
        const r = button.getBoundingClientRect()
        if (!button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
          out.push('Covered room control: ' + button.id)
      }
      if (innerWidth <= 700 && innerHeight >= 480) {
        const profile = document.querySelector('#profile').getBoundingClientRect()
        if (join.top <= profile.bottom || join.top !== create.top || join.height < 44)
          out.push('Room actions need their own touch-sized row')
      }
      if (create.width !== join.width || create.height !== join.height)
        out.push('Room controls differ in size')
      if (
        getComputedStyle(document.querySelector('#join')).font !==
        getComputedStyle(document.querySelector('#create')).font
      )
        out.push('Room fonts differ')
      for (const el of document.querySelectorAll('header .brand, #language, #join, #profile')) {
        const r = el.getBoundingClientRect()
        if (
          r.left < create.right - 1 &&
          r.right > create.left + 1 &&
          r.top < create.bottom - 1 &&
          r.bottom > create.top + 1
        )
          out.push('Create room overlaps ' + (el.id || el.className))
      }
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
  await desktop.click('#soon')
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
    await desktop.click('#back')
  }
  await close(desktop)
  await language(desktop, 'vi')
  await language(desktop, 'en')
  await desktop.click('#play')
  await desktop.waitForURL(base + '/oddword')
  await desktop.locator('html[lang=en] #nick').waitFor()
  await desktop.goto(base + '/oddword?create=1')
  await desktop.waitForFunction(() => socket.connected)
  assert.equal(await desktop.evaluate(() => S), null, 'A link alone cannot create a room')

  // Short Safari viewport with the browser controls expanded.
  const host = await open(390, 625)
  await host.tap('#join')
  await host.locator('dialog[open] #joinCode').waitFor()
  assert.ok(await host.locator('#joinQR').isVisible())
  assert.equal(await host.locator('input:focus').count(), 0)
  await close(host)
  await language(host, 'vi')
  await sheet(host, host.locator('#rules'))
  await host.locator('dialog a[href="/pass.html"]').waitFor()
  await close(host)
  await sheet(host, host.locator('#profile'))
  await host.fill('#nickname', 'Hà Minh')
  await host.click('[data-avatar="5"]')
  await host.click('dialog form button[type=submit]')
  await host.locator('dialog[open]').waitFor({ state: 'hidden' })
  await host.tap('header #create')
  await host.locator('dialog[open] #nickname').waitFor()
  await layout(host)
  assert.equal(await host.locator('#gameChoice').count(), 0)
  assert.equal(await host.inputValue('#nickname'), 'Hà Minh')
  assert.equal(await host.getAttribute('[data-avatar="5"]', 'aria-pressed'), 'true')
  await host.click('[data-avatar="3"]')
  await host.click('dialog form button[type=submit]')
  await host.locator('html[lang=vi] #partyHub .pgShelf').waitFor()
  assert.equal(await host.locator('#partyHub [data-a=pickGame]:enabled').count(), 5)
  assert.equal(await host.locator('#partyHub #rules,#partyHub #share,#partyHub #soon').count(), 0)
  await host.waitForFunction(
    () => S?.phase === 'lobby' && new URL(location.href).searchParams.get('room') === S.code,
  )
  assert.deepEqual(
    await host.evaluate(() => [S.host === S.me, S.players[0].name, S.players[0].avatar]),
    [true, 'Hà Minh', 3],
  )
  const code = new URL(host.url()).searchParams.get('room')
  assert.match(code, /^[A-HJ-NP-Z2-9]{5}$/)
  const seat = await host.evaluate(() => S.me)
  await host.reload()
  await host.locator('#partyHub .pgShelf').waitFor()
  assert.deepEqual(await host.evaluate(() => [S.code, S.host, S.me]), [code, seat, seat])

  // Join only the temporary room created by this run, in an independent browser profile.
  const guest = await open(320, 568, 'reduce')
  await language(guest, 'vi')
  await guest.click('#soon')
  await sheet(guest, guest.locator('#rail button').first())
  await close(guest)
  await language(guest, 'en')
  await sheet(guest, guest.locator('header #create'))
  assert.equal(await guest.inputValue('#nickname'), '')
  await guest.click('dialog form button[type=submit]')
  assert.ok((await guest.innerText('#error')).length)
  await close(guest)
  await sheet(guest, guest.locator('#join'))
  await guest.tap('#joinCode')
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
  await guest.locator('#partyHub .pgShelf').waitFor()
  assert.equal(await guest.locator('#partyHub [data-a=pickGame]:disabled').count(), 5)
  await host.setViewportSize({ width: 390, height: 844 })
  await host.goto(base + '/')
  await host.waitForURL(base + '/')
  await host.locator('#resume').waitFor()
  assert.equal(await host.getAttribute('#resume', 'href'), '/?room=' + code)
  assert.match(await host.innerText('#resume'), /Party Games/)
  await layout(host)
  await host.click('#resume')
  await host.locator('#partyHub .pgShelf').waitFor()
  assert.deepEqual(await host.evaluate(() => [S.me, S.players.length]), [seat, 2])
  assert.deepEqual(errors, [])
  console.log(
    'Portal passed at 320, 390 and 1350px including previews, rules, profiles, languages, header room creation and joining',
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
