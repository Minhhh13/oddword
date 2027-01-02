// Verify room identity independently from the nicknames in each browser profile.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const base = new URL(process.env.BASE || 'http://localhost:3000').origin
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const errors = [],
  pages = []
const first = 'Minh & "Hà" <b>🎲</b>'
const second = "Bạn bè của Lan & O'Neil"
async function phone(vi = false) {
  const p = await browser.newPage({
    viewport: vi ? { width: 320, height: 568 } : { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  if (vi)
    await p.addInitScript(() => {
      localStorage.lang = 'vi'
    })
  p.on('pageerror', (e) => errors.push(e.message))
  pages.push(p)
  return p
}
const tap = (p, action, value) =>
  p
    .locator('[data-a="' + action + '"]' + (value ? '[data-v="' + value + '"]' : ''))
    .first()
    .tap()

async function label(p, selector, expected) {
  const el = p.locator(selector)
  await el.waitFor()
  assert.equal(await el.textContent(), expected)
  assert.equal(await el.locator('b').count(), 0, 'Party names must render as text')
}

async function room(p, mode, name, nickname) {
  await p.waitForFunction(
    ([m, n]) =>
      typeof S !== 'undefined' && S?.phase === 'lobby' && gameMode() === m && (S.partyName || '') === n,
    [mode, name],
  )
  const title = mode === 'hub' ? '.pgLogo.hasName bdi' : '.roomBar h2.namedParty'
  if (name) await label(p, title, name)
  else assert.equal(await p.locator(title).count(), 0)
  const seat = await p.evaluate(() => ({
    id: S.me,
    url: location.origin + '/?room=' + S.code,
    nick: me.name,
    saved: localStorage.nickname,
  }))
  assert.equal(p.url(), seat.url)
  assert.equal(seat.nick, nickname)
  assert.equal(seat.saved, nickname)
  return seat
}

async function invite(p, name) {
  await tap(p, 'invite')
  await label(p, 'dialog .inviteName', name)
  assert.equal(await p.getAttribute('dialog .inviteActions [data-a=copy]', 'data-v'), p.url())
  await tap(p, 'close')
}

async function rename(host, previous, next) {
  await tap(host, 'partyPlayers')
  await tap(host, 'renameParty')
  assert.equal(await host.inputValue('#partyRename'), previous)
  assert.equal(await host.getAttribute('#partyRename', 'maxlength'), '32')
  await host.fill('#partyRename', next)
  await tap(host, 'saveParty')
  await host.locator('#partyRename').waitFor({ state: 'hidden' })
}

async function portal() {
  const host = await phone(),
    guest = await phone(true)
  await host.goto(base)
  await host.tap('#create')
  await host.fill('#nickname', 'Minh')
  assert.equal(await host.getAttribute('#partyName', 'maxlength'), '32')
  await host.fill('#partyName', '  ' + first + '  ')
  await host.tap('[data-avatar="4"]')
  await host.tap('dialog button[type=submit]')
  const owner = await room(host, 'hub', first, 'Minh')
  assert.equal(await host.evaluate(() => sessionStorage.getItem('oddword.create')), null)
  await invite(host, first)
  await guest.goto(owner.url)
  await guest.fill('#nick', 'Hà')
  await tap(guest, 'join')
  const friend = await room(guest, 'hub', first, 'Hà')
  await tap(guest, 'partyPlayers')
  await label(guest, 'dialog .modalTitle h2', first)
  assert.equal(await guest.locator('[data-a=renameParty]').count(), 0)
  const rejected = await guest.evaluate(() =>
    socket.timeout(8000).emitWithAck('do', 'renameParty', 'Lan', gameMode(), S.prompt),
  )
  assert.equal(rejected.error, 'host')
  await rename(host, first, second)
  await guest.waitForFunction((n) => S.partyName === n, second)
  await label(guest, 'dialog .modalTitle h2', second)
  await tap(guest, 'close')
  for (const mode of ['double-trouble', 'werewolf', 'oddword', 'midnight-manor', 'starfall-crew']) {
    await tap(host, 'pickGame', mode)
    assert.deepEqual(await room(host, mode, second, 'Minh'), owner)
    assert.deepEqual(await room(guest, mode, second, 'Hà'), friend)
    if (mode === 'double-trouble') {
      await invite(guest, second)
      await guest.reload()
      assert.deepEqual(await room(guest, mode, second, 'Hà'), friend)
    }
    await host.tap('header a.hubLink')
    assert.deepEqual(await room(host, 'hub', second, 'Minh'), owner)
  }
  await rename(host, second, '')
  assert.deepEqual(await room(guest, 'hub', '', 'Hà'), friend)
  await host.reload()
  assert.deepEqual(await room(host, 'hub', '', 'Minh'), owner)
}

async function gameEntry(mode, named) {
  const p = await phone(true)
  await p.goto(base + '/' + mode)
  await p.fill('#nick', 'Lan')
  assert.ok(await p.locator('#partyName').isHidden())
  await tap(p, 'togglePartyField')
  await p.fill('#partyName', first)
  if (!named) await tap(p, 'togglePartyField')
  await tap(p, 'create')
  await room(p, mode, named ? first : '', 'Lan')
  if (named) await invite(p, first)
  await p.tap('header a.hubLink')
  await room(p, 'hub', named ? first : '', 'Lan')
}

async function unnamed() {
  const p = await phone()
  await p.goto(base)
  await p.tap('#create')
  await p.fill('#nickname', 'Sam')
  await p.tap('dialog button[type=submit]')
  await room(p, 'hub', '', 'Sam')
  await rename(p, '', second)
  await room(p, 'hub', second, 'Sam')
}

try {
  await Promise.all([
    portal(),
    gameEntry('oddword', true),
    gameEntry('midnight-manor', false),
    unnamed(),
  ])
  assert.deepEqual(errors, [])
  console.log(
    'Party names passed portal and game creation, invitations, host-only edits, switching and seat recovery.',
  )
} finally {
  await Promise.allSettled(
    pages.map((p) =>
      p.evaluate(
        () =>
          typeof S !== 'undefined' &&
          S &&
          socket.connected &&
          socket.timeout(4000).emitWithAck('do', 'leave', null),
      ),
    ),
  )
  await browser.close()
}
