import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { io } from 'socket.io-client'

const base = process.env.BASE || 'http://localhost:3000'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const sizes = [
  [320, 568],
  [390, 844],
  [768, 1024],
  [1440, 900],
]
const failures = []
const guests = []
const host = await browser.newPage({ reducedMotion: 'reduce' })
const button = (action, name = /\S/) =>
  host
    .getByRole('button', { name })
    .and(host.locator('[data-a="' + action + '"]'))
    .first()
const dialog = host.getByRole('dialog', { name: /\S/ })
let scenario = 'initialization'

async function layout(label) {
  const overflow = await host.evaluate(async () => {
    await document.fonts.ready
    const problems = []
    if (document.documentElement.scrollWidth > innerWidth)
      problems.push('page ' + document.documentElement.scrollWidth + 'px')
    // A dialog, roster or category list can overflow independently of the document.
    const root = document.querySelector('dialog[open]') || document.body
    for (const element of root.querySelectorAll('*')) {
      if (
        !element.clientWidth ||
        element.scrollWidth <= element.clientWidth ||
        element.matches('input,textarea')
      )
        continue
      if (['auto', 'scroll'].includes(getComputedStyle(element).overflowX))
        problems.push(
          (element.id || element.className || element.tagName) +
            ' +' +
            (element.scrollWidth - element.clientWidth) +
            'px',
        )
    }
    return problems
  })
  if (overflow.length) failures.push(scenario + ' ' + label + ' overflow: ' + overflow.join(', '))
}

async function primary(action, name) {
  const target = button(action, name)
  // A trial click also verifies that scrolling can bring the button into reach
  // and that other layers do not intercept pointer input.
  await target.click({ trial: true })
  const { x, y, width, height } = await target.boundingBox()
  const viewport = host.viewportSize()
  if (x < -1 || y < -1 || x + width > viewport.width + 1 || y + height > viewport.height + 1)
    failures.push(scenario + ' ' + action + ' outside viewport')
  if (width < 24 || height < 24 || (await target.evaluate((el) => el.tabIndex < 0)))
    failures.push(scenario + ' ' + action + ' too small or missing from tab order')
}

async function open(action, name) {
  await button(action, name).click()
  await dialog.waitFor()
  await layout(action)
}
async function close() {
  await button('close').click()
  await dialog.waitFor({ state: 'hidden' })
}
async function sweep(section, check) {
  for (const [width, height] of sizes) {
    await host.setViewportSize({ width, height })
    for (const vi of [false, true]) {
      const lang = vi ? 'vi' : 'en'
      scenario = section + ' ' + width + 'px ' + lang
      if ((await host.locator('html').getAttribute('lang')) !== lang) {
        await open('language')
        await button('lang', vi ? /Tiếng Việt/ : /English/).click()
        await host.locator('html[lang=' + lang + ']').waitFor()
      }
      await host.evaluate(() => window.scrollTo(0, 0))
      await layout(section)
      await check(vi)
    }
  }
}

async function load(page, url) {
  page.setDefaultTimeout(5000)
  page.on('pageerror', (e) => failures.push(scenario + ' ' + e.message))
  await page.goto(url)
  await page.waitForFunction(() => socket.connected && categories.length)
}

try {
  await load(host, base + '/oddword')
  await host.fill('#nick', 'Nguyễn Khánh Ngọc')
  await sweep('home', async (vi) => {
    await primary('create', vi ? /Tạo/i : /Create/i)
    await primary('join', vi ? /Vào|Tham gia/i : /Join/i)
    await open('rules')
    await close()
    await open('avatars')
    await dialog.locator('[data-a=avatar][data-v="15"]').click()
    assert.equal(await host.inputValue('#nick'), 'Nguyễn Khánh Ngọc')
    await open('browse')
    await host.fill('#search', 'viet nam')
    await dialog
      .getByText(/Việt Nam/i)
      .first()
      .waitFor()
    await layout('category search')
    await close()
  })

  await button('create').click()
  await host.waitForFunction(() => S?.phase === 'lobby')
  assert.equal(await host.evaluate(() => S.players[0].avatar), 15)
  assert.ok(await button('start').isDisabled())
  const code = new URL(host.url()).searchParams.get('room')
  const friend = await browser.newPage({ viewport: { width: 320, height: 568 } })
  await load(friend, host.url())
  assert.equal(await friend.inputValue('#code'), code)
  await friend.fill('#nick', 'Mai')
  await friend.locator('[data-a=join]').click()
  await friend.waitForFunction(() => S?.phase === 'lobby')

  // Real network guests keep the room full without launching 18 extra tabs.
  await Promise.all(
    Array.from({ length: 18 }, async (_, i) => {
      const socket = io(base, { forceNew: true, reconnection: false, transports: ['websocket'] })
      guests.push(socket)
      const name = 'W'.repeat(16) + String(i).padStart(2, '0')
      const reply = await socket.timeout(5000).emitWithAck('do', 'join', { code, name, avatar: i % 16 })
      assert.equal(reply.code, code, reply.error)
    }),
  )
  await host.waitForFunction(() => S.players.length === 20 && S.players.every((p) => p.online))
  const message = 'XinChào'.repeat(30)
  await guests[0].timeout(5000).emitWithAck('do', 'chat', message)
  await sweep('full lobby', async (vi) => {
    await open('invite')
    await host.waitForFunction(() => document.querySelector('dialog .qr')?.naturalWidth > 0)
    await close()
    await open('manage', /W{16}/)
    await close()
    await open('roles')
    await close()
    await open('chat')
    await dialog.getByText(message).waitFor()
    await close()
    await open('cats')
    await host.fill('#search', vi ? 'viet nam' : 'Vietnam')
    const choice = button('cat')
    const id = Number(await choice.getAttribute('data-v'))
    const next = (await choice.getAttribute('aria-pressed')) !== 'true'
    await choice.click()
    assert.equal(await choice.getAttribute('aria-pressed'), String(next))
    await layout('selected categories')
    await primary('apply')
    await button('apply').click()
    await host.waitForFunction(({ id, next }) => S.options.cats.includes(id) === next, { id, next })
    await layout('saved categories')
    await primary('start', vi ? /Bắt đầu/i : /Start/i)
  })

  await button('start').click()
  await host.waitForFunction(() => S.phase === 'reveal')
  await sweep('deal', async () => {
    await primary('reveal')
    await primary('ready')
  })
  assert.equal(failures.length, 0, 'Responsive layout failures')
  console.log(
    'Responsive checks passed in English and Vietnamese at ' + sizes.map(([w]) => w).join(', ') + 'px',
  )
} catch (error) {
  console.error('Checked through ' + scenario, failures)
  throw error
} finally {
  await Promise.allSettled(guests.map((s) => s.timeout(2000).emitWithAck('do', 'leave', null)))
  for (const socket of guests) socket.disconnect()
  await Promise.allSettled(
    browser
      .contexts()
      .flatMap((context) => context.pages())
      .map((page) =>
        page.evaluate(
          () => S && socket.connected && socket.timeout(2000).emitWithAck('do', 'leave', null),
        ),
      ),
  )
  await browser.close()
}
