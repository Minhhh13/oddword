import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const base = process.env.BASE || 'http://localhost:3000'
const errors = [],
  pages = []
async function open(w, h, vi) {
  const p = await browser.newPage({
    viewport: { width: w, height: h },
    isMobile: w < 600,
    hasTouch: true,
    reducedMotion: vi ? 'reduce' : 'no-preference',
  })
  await p.addInitScript(() => {
    window.partyMotion = []
    document.addEventListener('animationstart', (e) => {
      const place = e.target.closest('.profileHero,.botCast,.joinNotice,.pgPerson,.eventBanner')
      if (place) window.partyMotion.push([e.animationName, place.className, place.textContent])
    })
  })
  if (vi) await p.addInitScript(() => (localStorage.lang = 'vi'))
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message)
  })
  pages.push(p)
  return p
}
async function animated(p, name, part, text = '') {
  await p.waitForFunction(
    ([key, selector, phrase]) =>
      window.partyMotion.some(
        ([effect, where, content]) =>
          effect === key && where.includes(selector) && content.includes(phrase),
      ),
    [name, part, text],
    { timeout: 6000 },
  )
}
const tap = (p, a, v) =>
  p
    .locator('[data-a="' + a + '"]' + (v == null ? '' : '[data-v="' + v + '"]'))
    .first()
    .tap()
async function snap(p, name) {
  await p.evaluate(() => document.fonts.ready)
  if (process.env.SNAPSHOTS) {
    await p.waitForTimeout(380)
    await p.screenshot({ path: process.env.SNAPSHOTS + '/' + name + '.png' })
  }
  const problems = await p.evaluate(() => {
    const out = []
    const modal = document.querySelector('dialog[open]')
    const check = modal
      ? 'dialog .modal, .modalTitle,.memberCard,.botSetup,.person,.btn,.modal .between'
      : '#shell,header,.pgBar,.pgGroup, .pgBot,.hubIcon,.pgLogo,.pgCode,.pgMembers,.pgPerson,.lobbyTools,.switchGame,.gameLink,.gameLink b,.pgLineup'
    for (const el of document.querySelectorAll(check)) {
      if (el.clientWidth && el.scrollWidth > el.clientWidth + 1)
        out.push(el.className + ' overflow ' + (el.scrollWidth - el.clientWidth))
    }
    if (!modal && document.querySelector('#partyHub')) {
      if (document.documentElement.scrollHeight > innerHeight + 1) out.push('page overflow')
      const box = (q) => document.querySelector(q).getBoundingClientRect()
      const avatar = box('header .avatar'),
        nav = box('header nav')
      if (avatar.top - nav.top < 5 || nav.bottom - avatar.bottom < 5) out.push('avatar close to border')
      if (box('.pgGroup').bottom + 5 < box('.pgGroup:last-child').bottom)
        out.push('party buttons wrapped')
      if (nav.left - box('.pgLogo').right < 4) out.push('logo gap')
      if (box('.gameArt').height < 12 || box('.gameLink:last-child').bottom > innerHeight + 1)
        out.push('shelf crop')
      const feature = box('.feature'),
        title = box('.feature h1'),
        play = box('.pgPlay')
      if (feature.top > title.top || feature.bottom < play.bottom) out.push('hero crop')
    }
    return out
  })
  if (problems.length) errors.push(name + ' ' + problems.join(','))
}
async function sweep(p, prefix) {
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [375, 667],
    [390, 844],
    [410, 730],
    [430, 932],
    [568, 320],
    [844, 390],
    [768, 1024],
    [1024, 768],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height })
    await snap(p, prefix + width)
  }
}
try {
  const h = await open(390, 844, false),
    g = await open(320, 568, true)
  await h.goto(base)
  await h.click('#create')
  await h.fill('#nickname', 'Lemon')
  await h.click('dialog button[type=submit]')
  await h.waitForSelector('#partyHub')
  await snap(h, 'solo')
  await g.goto(h.url())
  await g.fill('#nick', 'Nguyễn Thùy Trang')
  await tap(g, 'join')
  await g.waitForSelector('#partyHub')
  await h.waitForSelector('.pgPerson:nth-child(2)')
  await animated(h, 'joinBanner', 'joinNotice', 'Nguyễn Thùy Trang')
  await animated(h, 'seatPop', 'pgPerson', 'Nguyễn Thùy Trang')
  const id = await g.evaluate(() => S.me)
  await tap(h, 'member', id)
  await animated(h, 'facePop', 'profileHero')
  await snap(h, 'profile')
  await tap(h, 'renameSeat', id)
  await h.fill('#roomNickname', 'Blossom')
  await tap(h, 'saveSeat')
  await g.waitForFunction(() => me.name === 'Blossom')
  assert.equal(await g.evaluate(() => localStorage.nickname), 'Nguyễn Thùy Trang')
  await tap(h, 'bots')
  await animated(h, 'facePop', 'botCast')
  await snap(h, 'adding')
  await tap(h, 'addBots', 3)
  await h.waitForFunction(() => S.players.length === 5)
  await h.waitForTimeout(2300)
  await sweep(h, 'en')
  await sweep(g, 'vi')
  await h.setViewportSize({ width: 320, height: 568 })
  await g.setViewportSize({ width: 390, height: 844 })
  await tap(h, 'partyPlayers')
  await snap(h, 'party')
  await tap(h, 'close')
  const bot = await h.evaluate(() => S.players.find((q) => q.bot).id)
  await tap(h, 'member', bot)
  assert.equal(await h.locator('dialog [data-a=transfer]').count(), 0)
  await tap(h, 'kick', bot)
  await tap(h, 'confirm')
  await h.waitForFunction(() => S.players.length === 4)
  await animated(h, 'eject', 'eventBanner')
  await tap(h, 'member', id)
  await tap(h, 'transfer', id)
  await tap(h, 'confirm')
  await g.waitForFunction(() => host)
  await h.waitForFunction(() => !host)
  await animated(h, 'joinBanner', 'joinNotice', 'Blossom is now host')
  assert.deepEqual(await g.evaluate(() => window.partyMotion), [], 'respect reduced motion')
  await tap(g, 'bots')
  await tap(g, 'clearBots')
  await tap(g, 'confirm')
  await g.waitForFunction(() => S.players.length === 2)
  await tap(g, 'pickGame', 'midnight-manor')
  await g.waitForSelector('.lobbyTools')
  await tap(g, 'bots')
  await snap(g, 'manorbots')
  await tap(g, 'addBots', 2)
  await g.waitForFunction(() => S.players.length === 4)
  await snap(g, 'manorLobby')
  await h.waitForFunction(() => S.players.length === 4)
  assert.equal(await h.locator('[data-a=bots]').count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Live profiles, nickname privacy, leader transfer, removal, bots, and bilingual layout checks passed.',
  )
} finally {
  console.log(errors)
  await Promise.allSettled(
    pages.map((p) =>
      p.evaluate(() => S && socket.connected && socket.timeout(4000).emitWithAck('do', 'leave', null)),
    ),
  )
  await browser.close()
}
