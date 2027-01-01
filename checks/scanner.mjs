import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import QRCode from 'qrcode'

const base = process.env.BASE || 'http://localhost:3000'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const errors = []
const pages = []
async function home(scan = false) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  pages.push(page)
  page.on('pageerror', (e) => errors.push(e))
  page.setDefaultTimeout(10000)
  if (scan)
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        window.cameraDenied = true
        throw new DOMException('Permission denied', 'NotAllowedError')
      }
    })
  await page.goto(base + '/oddword' + (scan ? '?scan=1' : ''))
  await page.waitForFunction(() => socket.connected)
  return page
}
const click = (page, action) =>
  page
    .locator('[data-a="' + action + '"]')
    .first()
    .click()

try {
  const host = await home()
  await host.fill('#nick', 'Lan')
  await click(host, 'create')
  await host.waitForSelector('.invite')
  const code = new URL(host.url()).searchParams.get('room')
  await click(host, 'invite')
  await host.waitForFunction(() => document.querySelector('.qr')?.naturalWidth > 0)
  const qr = await host.locator('.qr').screenshot()
  const screenshot = await host.screenshot()
  await click(host, 'close')

  // Feed a real invitation through the video decoder without accessing a physical camera.
  const camera = await home()
  await camera.fill('#nick', 'Minh')
  await camera.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 480 })
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, 640, 480)
    window.present = async (src) => {
      const image = new Image()
      image.src = src
      await image.decode()
      ctx.drawImage(image, 220, 140, 200, 200)
    }
    navigator.mediaDevices.getUserMedia = async () => {
      window.cameraStream = canvas.captureStream(10)
      const stream = window.cameraStream
      const frames = setInterval(() => {
        if (stream.active) ctx.fillRect(0, 0, 1, 1)
        else clearInterval(frames)
      }, 100)
      return window.cameraStream
    }
  })
  const openCamera = async () => {
    await click(camera, 'scanRoom')
    await camera.waitForFunction(() => document.querySelector('#scanVideo')?.readyState >= 2)
  }
  await openCamera()
  await click(camera, 'close')
  await camera.waitForFunction(() => !window.cameraStream.active)
  await openCamera()
  const foreign = await QRCode.toDataURL('https://example.org/?room=' + code, { width: 200 })
  const before = await camera.textContent('#scanStatus')
  await camera.evaluate((src) => window.present(src), foreign)
  await camera.waitForFunction(
    (old) => document.querySelector('#scanStatus')?.textContent !== old,
    before,
  )
  assert.equal(await camera.inputValue('#code'), '')
  assert.ok(await camera.locator('#scanVideo').isVisible())
  await camera.evaluate((src) => window.present(src), 'data:image/png;base64,' + qr.toString('base64'))
  await camera.waitForSelector('.invite')
  assert.equal(await camera.evaluate(() => S.code), code)
  assert.equal(await camera.evaluate(() => window.cameraStream.active), false)

  // Camera denied, no nickname yet. A full phone screenshot should fill only the room code.
  const upload = await home(true)
  await upload.waitForFunction(() => window.cameraDenied)
  assert.equal(new URL(upload.url()).search, '')
  assert.equal(await upload.evaluate((url) => inviteCode(url), base + '/oddword?room=' + code), code)
  const choose = upload.waitForEvent('filechooser')
  await click(upload, 'scanFile')
  await (
    await choose
  ).setFiles({
    name: 'invite.png',
    mimeType: 'image/png',
    buffer: screenshot,
  })
  await upload.waitForFunction((value) => document.querySelector('#code')?.value === value, code)
  await upload.waitForSelector('#nick:focus')
  await upload.fill('#nick', 'Duy')
  await click(upload, 'join')
  await upload.waitForSelector('.invite')
  await host.waitForFunction(() => S.players.length === 3)
  assert.deepEqual(errors, [])
  console.log(
    'Room scanner passed camera join, cancellation, external QR rejection and screenshot fallback',
  )
} finally {
  await Promise.allSettled(
    pages.map((p) =>
      p.evaluate(() => S && socket.connected && socket.timeout(2000).emitWithAck('do', 'leave', null)),
    ),
  )
  await browser.close()
}
