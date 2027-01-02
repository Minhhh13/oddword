// A selection must survive both the local update and the server's reply.
import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'

const base = new URL(process.env.BASE || 'http://localhost:3000').origin
const browser =
  process.env.BROWSER === 'webkit'
    ? await webkit.launch({ executablePath: webkit.executablePath() })
    : await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const page = await browser.newPage({
  viewport: { width: 382, height: 581 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce',
})
page.setDefaultTimeout(18000)
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
// Start with the unmodified mobile layout. Simulate a partial and a full
// browser inset, then clear it again to catch padding that sticks or stacks.
async function checkToolbar(screen, selector) {
  const issues = await page.evaluate(
    async ({ selector, fixed }) => {
      await document.fonts.ready
      const root = document.documentElement
      const cover = document.createElement('div')
      cover.style.cssText = 'position:fixed;inset:0 0 auto;z-index:2147483647'
      document.body.append(cover)
      const issues = []
      // A browser can report a zero safe area and still intercept the top
      // row. Exercise that case separately from a reported notch inset.
      for (const inset of [0, 20, 56, null, 0]) {
        root.style.setProperty('--phone-controls', inset == null ? '56px' : '0px')
        const top = inset == null ? (fixed ? 56 : 0) : inset
        if (inset) root.style.setProperty('--browser-top', inset + 'px')
        else root.style.removeProperty('--browser-top')
        cover.style.height = top + 'px'
        const buttons = [...document.querySelectorAll(selector)].filter((el) => el.offsetWidth)
        const first = Math.min(...buttons.map((el) => el.getBoundingClientRect().top))
        if (first > top + 16) issues.push({ top, excessGap: first - top })
        for (const el of buttons) {
          const r = el.getBoundingClientRect()
          if (
            r.top < top ||
            !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          )
            issues.push({ top, blocked: el.outerHTML.slice(0, 100) })
        }
      }
      root.style.removeProperty('--phone-controls')
      cover.remove()
      return issues
    },
    { selector, fixed: ['Home', 'Party', 'Round'].includes(screen) },
  )
  assert.deepEqual(issues, [], screen + ' toolbar')
}

try {
  await page.goto(base)
  await checkToolbar('Home', '#profile, #create, #join')
  await page.tap('#create')
  await page.fill('#nickname', 'Alex')
  await page.tap('dialog button[type=submit]')
  await page.waitForSelector('#partyHub')
  await checkToolbar('Party', 'header nav button')
  await page.tap('[data-a=bots]')
  await page.selectOption('#botCount', '4')
  await page.tap('[data-a=addBots][data-v="4"]')
  await page.waitForFunction(() => S.players.length === 5)
  for (const game of ['oddword', 'midnight-manor', 'werewolf', 'double-trouble', 'starfall-crew']) {
    await page.tap('[data-a=pickGame][data-v="' + game + '"]')
    await page.waitForSelector('.settings')
    await checkToolbar(game, 'header button, header a')
    await page.tap('header [data-a=rules]')
    await page.tap('dialog[open] [data-a=close]')
    if (game === 'werewolf') await page.tap('.wolf-more summary')
    const role =
      game === 'werewolf'
        ? page.locator('.wolf-more button[data-a=toggle]').last()
        : page.locator('.settings button[data-a=toggle][aria-pressed]:not(.visibilityBtn)').first()
    const original = await role.elementHandle()
    await original.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const position = () =>
      original.evaluate((el) => {
        if (!el.isConnected) throw new Error('Role button was replaced')
        return [scrollY, Math.round(el.getBoundingClientRect().top)]
      })
    const before = await position()
    const pressed = await original.getAttribute('aria-pressed')
    await role.tap()
    await page.waitForFunction(() => edits.size === 0)
    assert.notEqual(await original.getAttribute('aria-pressed'), pressed, game + ' selection')
    assert.deepEqual(await position(), before, game + ' moved after selecting role')
    await page.evaluate(() => scrollTo(0, 0))
    await page.tap('header a.hubLink')
    await page.waitForSelector('#partyHub')
  }
  await page.tap('[data-a=pickGame][data-v=oddword]')
  await page.tap('[data-a=start]')
  await page.waitForSelector('.columns.game')
  await checkToolbar('Round', 'header button, header a')
  assert.deepEqual(errors, [])
  console.log('All five game toolbars were usable and role selections held their position.')
} finally {
  await page
    .evaluate(() => S && socket.connected && socket.timeout(2500).emitWithAck('do', 'leave', null))
    .catch(() => {})
  await browser.close()
}
