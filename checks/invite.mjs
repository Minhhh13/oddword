// The whole invitation must be usable without scrolling or hiding the party behind it.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = new URL(process.env.BASE || 'http://localhost:3000').origin
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const host = await browser.newPage({
  viewport: { width: 390, height: 625 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce',
})
const name = 'Movie night with friends'
const dialog = host.locator('dialog[open][data-view=invite]')
const errors = []
host.on('pageerror', (e) => errors.push(e.message))
host.setDefaultTimeout(12000)

// Model a phone browser that draws over the page but reports zero safe area.
async function checkHeader(selectors) {
  await host.addStyleTag({
    content: `@media (max-width: 700px) and (orientation: portrait) {
      :root { --phone-controls: 56px }
      #browserOverlay { position: fixed; inset: 0 0 auto; height: 56px; z-index: 2147483647 }
    }`,
  })
  await host.evaluate(() => {
    document.body.append(Object.assign(document.createElement('div'), { id: 'browserOverlay' }))
  })
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 625],
  ]) {
    await host.setViewportSize({ width, height })
    const issues = await host.evaluate(async (selectors) => {
      await document.fonts.ready
      const out = []
      const boxes = []
      const top = document.querySelector('#browserOverlay').offsetHeight
      if (top !== (innerWidth < innerHeight ? 56 : 0)) out.push('Incorrect browser overlay')
      if (
        document.documentElement.scrollHeight > innerHeight + 1 ||
        document.documentElement.scrollWidth > innerWidth + 1
      )
        out.push('Page overflows')
      for (const selector of selectors) {
        const el = document.querySelector('header ' + selector)
        if (!el) {
          out.push('Missing ' + selector)
          continue
        }
        const r = el.getBoundingClientRect()
        if (r.top < top || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth)
          out.push('Clipped ' + selector)
        if (!el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
          out.push('Covered ' + selector)
        if (
          boxes.some((b) => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top)
        )
          out.push('Overlapping ' + selector)
        boxes.push(r)
      }
      return out
    }, selectors)
    assert.deepEqual(issues, [], 'Top controls at ' + width + 'x' + height)
  }
}

async function checkLayout(width, height) {
  await host.setViewportSize({ width, height })
  const issues = await dialog.evaluate(async (el) => {
    await document.fonts.ready
    const panel = el.querySelector('.modal')
    const box = panel.getBoundingClientRect()
    const out = []
    const gap = innerHeight * (innerHeight > innerWidth ? 0.08 : 0.05)
    if (box.top < gap || innerHeight - box.bottom < gap || box.left < 16 || innerWidth - box.right < 16)
      out.push('Too little visible background')
    for (const item of [el, panel]) {
      if (item.scrollHeight > item.clientHeight + 1 || item.scrollWidth > item.clientWidth + 1)
        out.push('Scrollable ' + item.tagName)
    }
    for (const item of panel.querySelectorAll('button, .qr, .inviteName')) {
      const r = item.getBoundingClientRect()
      if (r.left < box.left || r.top < box.top || r.right > box.right || r.bottom > box.bottom)
        out.push('Clipped ' + item.className)
      if (!item.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
        out.push('Covered ' + item.className)
    }
    return out
  })
  assert.deepEqual(issues, [], 'Invitation at ' + width + 'x' + height)
  // Scan the rendered pixels at this size with the same decoder as the join flow.
  const png = await dialog.locator('.qr').screenshot()
  const decoded = await host.evaluate(async (encoded) => {
    const { scanRoomQR } = await import('/scanner.js')
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
    const file = new File([bytes], 'invite.png', { type: 'image/png' })
    let link
    await scanRoomQR(file, (text) => (link = text), new AbortController().signal)
    return link
  }, png.toString('base64'))
  assert.equal(decoded, host.url())
}

try {
  await host.goto(base)
  await checkHeader(['.brand', '#language', '#profile', '#join', '#create'])
  await host.tap('#create')
  await host.fill('#nickname', 'Mai')
  await host.fill('#partyName', name)
  await host.tap('dialog button[type=submit]')
  await host.locator('#partyHub .pgShelf').waitFor()
  await checkHeader([
    '.pgLogo',
    '[data-a=language]',
    '[data-a=quickChat]',
    '[data-a=chat]',
    '[data-a=profile]',
    '[data-a=leave]',
  ])
  const link = host.url()
  const code = new URL(link).searchParams.get('room')
  assert.ok(code)
  // Capture platform actions without opening the system sheet or changing the clipboard.
  await host.evaluate(() => {
    navigator.share = async (data) => (window.sharedInvite = data)
    navigator.clipboard.writeText = async (value) => (window.copied = value)
  })
  await host.tap('[data-a=invite]')
  await dialog.locator('.qr').evaluate((img) => img.decode())
  assert.equal(await dialog.locator('.inviteName').textContent(), name)
  await checkLayout(390, 625)
  await checkLayout(568, 320)
  await checkLayout(1366, 768)
  await checkLayout(320, 568)
  for (const value of [code, link]) {
    await dialog.locator('[data-a=copy][data-v="' + value + '"]').tap()
    assert.equal(await host.evaluate(() => window.copied), value)
  }
  await dialog.locator('[data-a=share]').tap()
  assert.deepEqual(await host.evaluate(() => window.sharedInvite), { title: name, url: link })
  await dialog.locator('[data-a=close]').tap()
  await dialog.waitFor({ state: 'hidden' })
  assert.deepEqual(errors, [])
  console.log('Mobile header controls, invitation layout, QR scan, code, link and share passed')
} finally {
  await host
    .evaluate(
      () =>
        typeof S !== 'undefined' &&
        S &&
        socket.connected &&
        socket.timeout(2000).emitWithAck('do', 'leave', null),
    )
    .catch(() => {})
  await browser.close()
}
