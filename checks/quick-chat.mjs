// Real seats, separate browser storage and one server-backed party.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = new URL(process.env.BASE || 'http://localhost:3000').origin
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const pages = []
const errors = []
const all = (fn) => Promise.all(pages.map(fn))
const action = (p, key, v) => p.locator(`[data-a="${key}"]${v ? `[data-v="${v}"]` : ''}`).first()
const tap = (p, key, v) => action(p, key, v).tap()
const close = (p) => p.locator('dialog[open]').waitFor({ state: 'hidden' })
const phase = (name) => all((p) => p.waitForFunction((s) => S?.phase === s, name))

async function seat(name, width, height, vi, invite) {
  const p = await browser.newPage({
    viewport: { width, height },
    isMobile: width < 700,
    hasTouch: true,
    reducedMotion: vi ? 'reduce' : 'no-preference',
    locale: vi ? 'vi-VN' : 'en-US',
  })
  pages.push(p)
  p.setDefaultTimeout(24000)
  p.on('pageerror', (e) => errors.push(e.message))
  if (vi)
    await p.addInitScript(() => {
      localStorage.lang = 'vi'
    })
  await p.goto(invite || base, { waitUntil: 'domcontentloaded', timeout: 60000 })
  if (invite) {
    await p.fill('#nick', name)
    await tap(p, 'join')
  } else {
    await p.tap('#create')
    await p.fill('#nickname', name)
    await p.tap('dialog button[type=submit]')
  }
  await p.waitForSelector('#partyHub')
  assert.equal(await p.evaluate(() => lang), Number(vi))
  return p
}

async function fits(p, label, selectors) {
  const problems = await p.evaluate(async (selectors) => {
    await document.fonts.ready
    // Wait for the entry animation, ignoring looping game effects.
    const frames = document.getAnimations().filter((a) => {
      const el = a.effect?.target
      return (
        a.effect?.getComputedTiming().endTime < 600 &&
        selectors.some((s) => el?.contains(document.querySelector(s)))
      )
    })
    await Promise.allSettled(frames.map((a) => a.finished))
    const issues = []
    if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('page too wide')
    for (const selector of selectors) {
      const el = document.querySelector(selector)
      const r = el?.getBoundingClientRect()
      if (
        !r ||
        r.width < 1 ||
        r.height < 1 ||
        r.left < -1 ||
        r.right > innerWidth + 1 ||
        r.top < -1 ||
        r.bottom > innerHeight + 1
      )
        issues.push(selector)
    }
    return issues
  }, selectors)
  if (process.env.SNAPSHOTS)
    await p.screenshot({ path: process.env.SNAPSHOTS + '/chat-' + label + '.png' })
  assert.deepEqual(problems, [], label)
}

async function preview(p, name, text) {
  const card = p.locator('[data-a=chatPreview]').filter({ hasText: text }).first()
  await card.waitFor()
  assert.ok((await card.textContent()).includes(name))
  assert.equal(await p.locator('dialog[open]').count(), 0)
  return card
}

const quick = '[data-a=quickChat]'
const ready = '[data-a=phrase][data-v=ready]'
const message = '[data-a=chatPreview]'
const buttons = [quick, '[data-a=chat]']
const readyEN = /I['’]m ready!/
const readyVI = 'Sẵn sàng!'
try {
  const host = await seat('Minh', 1366, 768, false)
  const guest = await seat('Hà', 320, 568, true, host.url())
  await host.waitForFunction(() => S.players.length === 2)
  await fits(host, 'desktop', buttons)
  await fits(guest, 'mobile', buttons)
  await tap(guest, 'chat')
  const draft = 'Đợi mình chút nhé'
  await guest.fill('#msg', draft)
  await tap(guest, 'close')
  await tap(guest, 'quickChat')
  await guest.locator(ready).waitFor()
  assert.ok((await guest.locator(ready).innerText()).includes(readyVI))
  assert.ok(!(await guest.locator('#msg:focus').count()), 'Quick replies should not open the keyboard')
  await fits(guest, 'phrases-vi', [ready])
  await tap(guest, 'phrase', 'ready')
  await close(guest)
  const card = await preview(host, 'Hà', readyEN)
  await fits(host, 'preview-en', [message])
  await card.tap()
  await host.locator('#msg').waitFor()
  assert.match(await host.locator('#messages').innerText(), readyEN)

  // Text should be printed literally both on the table and in the conversation.
  const literal = '<b>Hi!</b>'
  await host.fill('#msg', literal)
  await host.press('#msg', 'Enter')
  const incoming = await preview(guest, 'Minh', literal)
  assert.equal(await incoming.locator('b').filter({ hasText: /^Hi!$/ }).count(), 0)
  await fits(guest, 'preview-vi', [message])
  await incoming.tap()
  await guest.locator('#msg').waitFor()
  assert.equal(await guest.inputValue('#msg'), draft)
  assert.ok((await guest.locator('#messages').innerText()).includes(readyVI))
  assert.ok((await guest.locator('#messages').innerText()).includes(literal))
  await fits(guest, 'replies-vi', ['#msg', '[data-a=sendChat]'])

  // No tap between messages. Incoming updates must leave the other draft intact.
  const texts = [draft, 'Chờ tớ', 'Xong rồi!']
  await host.fill('#msg', 'Want to play?')
  for (const text of texts) {
    await guest.fill('#msg', text)
    await guest.press('#msg', 'Enter')
  }
  await host
    .locator('#messages')
    .filter({ hasText: texts.at(-1) })
    .waitFor()
  const transcript = await host.locator('#messages').innerText()
  const offsets = texts.map((text) => transcript.indexOf(text))
  assert.ok(offsets.every((n, i) => n >= 0 && (!i || n > offsets[i - 1])))
  assert.equal(await host.inputValue('#msg'), 'Want to play?')
  assert.equal(await guest.inputValue('#msg'), '')
  await all((p) => tap(p, 'close'))

  await Promise.all([seat('Mai', 390, 844, false, host.url()), seat('Bảo', 375, 667, true, host.url())])
  await host.waitForFunction(() => S.players.length === 4)
  for (const mode of ['oddword', 'double-trouble', 'starfall-crew', 'midnight-manor', 'werewolf']) {
    if (mode === 'oddword') await tap(host, 'pickGame', mode)
    else {
      await tap(host, 'switcher')
      await tap(host, 'switchGame', mode)
    }
    await all((p) => p.waitForFunction((m) => gameMode() === m && S?.phase === 'lobby', mode))
    await fits(guest, mode + '-vi', buttons)
  }
  await tap(host, 'quickChat')
  await tap(host, 'phrase', 'ready')
  await close(host)
  await Promise.all(
    pages
      .slice(1)
      .map(async (p) => preview(p, 'Minh', (await p.evaluate(() => lang)) ? readyVI : readyEN)),
  )

  // Night closes all public channels, including a pending preview from the lobby.
  await tap(host, 'start')
  await phase('reveal')
  await all((p) => tap(p, 'ready'))
  await phase('night')
  await all(async (p) => {
    assert.equal(
      await p.locator('[data-a=quickChat]:visible:enabled, [data-a=chatPreview]:visible').count(),
      0,
    )
    await tap(p, 'chat')
    await p.locator('dialog[open]').waitFor()
    assert.equal(await p.locator('#msg, [data-a=phrase]').count(), 0)
    await tap(p, 'close')
  })
  await tap(host, 'advance', 'night')
  await tap(host, 'confirm')
  await phase('discuss')
  await fits(guest, 'daytime-vi', buttons)
  await tap(guest, 'quickChat')
  await tap(guest, 'phrase', 'agree')
  await preview(host, 'Hà', 'I agree')
  assert.deepEqual(errors, [])
  console.log(
    'Quick chat passed localized phrases, live previews, rapid replies, drafts, party switching and quiet nights.',
  )
} finally {
  await Promise.allSettled(
    pages.map((p) =>
      p.evaluate(
        () =>
          typeof S !== 'undefined' &&
          S &&
          socket.connected &&
          socket.timeout(3000).emitWithAck('do', 'leave', null),
      ),
    ),
  )
  await browser.close()
}
