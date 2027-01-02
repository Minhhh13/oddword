// Join from the Party Games home page before a host has picked any game.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import QRCode from 'qrcode'

const base = new URL(process.env.BASE || 'http://localhost:3000').origin
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const pages = []
const errors = []

async function phone(width, height) {
  const p = await browser.newPage({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  pages.push(p)
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(15000)
  await p.goto(base)
  return p
}

// Both choices must be reachable without scrolling the sheet or dismissing the other choice.
async function choices(p) {
  assert.equal(p.url(), base + '/')
  await p.waitForSelector('dialog[open] #joinQR')
  const covered = await p.evaluate(async () => {
    await document.fonts.ready
    await new Promise(requestAnimationFrame)
    const blocked = []
    for (const id of ['joinCode', 'joinQR']) {
      const button = document.getElementById(id)
      const rect = button.getBoundingClientRect()
      const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
      if (
        rect.top < 0 ||
        rect.bottom > visualViewport.height + 1 ||
        rect.left < 0 ||
        rect.right > innerWidth ||
        !button.contains(target)
      )
        blocked.push(id)
    }
    return blocked
  })
  assert.deepEqual(covered, [])
}

async function finishJoin(page, code, name) {
  await page.waitForURL(base + '/?room=' + code)
  await page.waitForSelector('#nick')
  assert.equal(await page.inputValue('#code'), code)
  await page.fill('#nick', name)
  await page.waitForFunction(() => socket.connected)
  await page.tap('[data-a=join]')
  await page.waitForSelector('#partyHub')
  assert.equal(await page.evaluate(() => S.code), code)
}

try {
  const host = await phone(390, 625)
  await host.tap('#create')
  await host.fill('#nickname', 'Lan')
  await host.tap('dialog button[type=submit]')
  await host.waitForSelector('#partyHub')
  const code = new URL(host.url()).searchParams.get('room')
  assert.ok(code)

  // A canvas stream exercises the real video decoder without using the device camera.
  const guest = await phone(375, 625)
  await guest.evaluate(() => {
    window.requests = 0
    navigator.mediaDevices.getUserMedia = async () => {
      window.requests++
      const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 480 })
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, 640, 480)
      const stream = canvas.captureStream(10)
      window.stream = stream
      const frames = setInterval(() => {
        if (stream.active) ctx.fillRect(0, 0, 1, 1)
        else clearInterval(frames)
      }, 100)
      window.present = async (src) => {
        const img = new Image()
        img.src = src
        await img.decode()
        ctx.drawImage(img, 200, 120, 240, 240)
      }
      return stream
    }
  })
  const startCamera = async () => {
    await guest.tap('#joinQR')
    await guest.waitForFunction(() => document.querySelector('#scanVideo')?.readyState >= 2)
    await choices(guest)
  }
  await guest.tap('#join')
  await choices(guest)
  assert.equal(await guest.evaluate(() => document.activeElement.matches('input')), false)
  assert.equal(await guest.evaluate(() => window.requests), 0)
  await guest.tap('#joinCode')
  // Expired rooms leave the guest on the landing page with both choices still available.
  await guest.route(base + '/invite.svg?code=' + code, (route) => route.fulfill({ status: 404 }), {
    times: 1,
  })
  await guest.fill('#roomCode', code)
  await guest.press('#roomCode', 'Enter')
  await guest.locator('#error').filter({ hasText: 'Room not found' }).waitFor()
  await choices(guest)
  const partial = code.slice(0, 3)
  await guest.fill('#roomCode', partial)
  // Only the visual viewport shrinks when a phone keyboard opens.
  await guest.evaluate(() => {
    document.documentElement.style.setProperty('--phone-controls', '56px')
    Object.defineProperty(visualViewport, 'height', { value: 275, configurable: true })
    visualViewport.dispatchEvent(new Event('resize'))
  })
  await guest.press('#roomCode', 'Enter')
  await choices(guest)
  assert.ok(
    await guest.evaluate(() => {
      const top = document.querySelector('#close').getBoundingClientRect().top
      const bottom = document.querySelector('#error').getBoundingClientRect().bottom
      return top >= 55 && bottom <= visualViewport.height
    }),
    'The keyboard and top controls must leave the whole form usable',
  )
  await guest.evaluate(() => {
    document.documentElement.style.removeProperty('--phone-controls')
    delete visualViewport.height
    visualViewport.dispatchEvent(new Event('resize'))
  })
  await startCamera()
  await guest.tap('#joinCode')
  await guest.waitForFunction(() => !window.stream.active)
  assert.equal(await guest.inputValue('#roomCode'), partial)
  await startCamera()
  await guest.tap('#close')
  await guest.waitForFunction(() => !window.stream.active && !document.querySelector('dialog[open]'))
  assert.equal(guest.url(), base + '/')
  await guest.tap('#join')
  await startCamera()
  await guest.evaluate((url) => window.present(url), await QRCode.toDataURL(host.url(), { width: 240 }))
  await finishJoin(guest, code, 'Minh')

  // Permission denied. Reject a QR from another site, then accept an older game-specific invite.
  const photo = await phone(320, 568)
  await photo.tap('#language')
  await photo.tap('[data-locale=vi]')
  await photo.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      window.denied = true
      throw new DOMException('Permission denied', 'NotAllowedError')
    }
  })
  await photo.tap('#join')
  await choices(photo)
  assert.match(await photo.innerText('#joinQR'), /QR/i)
  assert.match(await photo.innerText('#joinCode'), /mã/i)
  await photo.tap('#joinQR')
  await photo.waitForFunction(() => window.denied)
  await photo.waitForSelector('#scanVideo', { state: 'hidden' })
  await choices(photo)
  const upload = async (url) =>
    photo.setInputFiles('input#scanFile', {
      name: 'invite.png',
      mimeType: 'image/png',
      buffer: await QRCode.toBuffer(url, { width: 320 }),
    })
  await upload('https://example.org/?room=' + code)
  await photo.locator('#scanStatus').filter({ hasText: 'Party Games' }).waitFor()
  await choices(photo)
  await upload('https://oddword-party.onrender.com/oddword?room=' + code)
  await finishJoin(photo, code, 'Hà')
  await host.waitForFunction(() => S.players.length === 3)
  assert.deepEqual(errors, [])
  console.log('Home join passed code and QR switching, camera cleanup, live scan and photo fallback.')
} finally {
  await Promise.allSettled(
    pages.map((p) =>
      p.evaluate(
        () =>
          typeof S !== 'undefined' &&
          S &&
          socket.connected &&
          socket.timeout(2000).emitWithAck('do', 'leave', null),
      ),
    ),
  )
  await browser.close()
}
