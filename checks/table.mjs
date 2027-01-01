import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = process.env.BASE || 'http://localhost:3000'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const pages = []
const errors = []
const failures = []
const click = (page, action) => page.locator('[data-a="' + action + '"]').click()
const phase = (page, name) => page.waitForFunction((x) => S?.phase === x, name)

async function join(name, host, width) {
  const page = await browser.newPage({ viewport: { width, height: 844 } })
  pages.push(page)
  page.setDefaultTimeout(10000)
  page.on('pageerror', (error) => errors.push(error))
  await page.goto(host?.url() || base + '/oddword')
  await page.waitForFunction(() => socket.connected)
  await page.fill('#nick', name)
  await click(page, host ? 'join' : 'create')
  await phase(page, 'lobby')
  return page
}

async function snapshot(page, name) {
  if (!process.env.SNAPSHOTS) return
  await page.locator('.meetingTable').scrollIntoViewIfNeeded()
  await page.screenshot({ path: process.env.SNAPSHOTS + '/' + name + '.png', fullPage: true })
}

async function checkTable(page, stage) {
  await phase(page, stage)
  const { me, turn, ids } = await page.evaluate(() => ({
    me: S.me,
    turn: S.turn,
    ids: S.players.map((p) => p.id),
  }))
  const table = page.locator('.meetingTable')
  await table.waitFor()
  const seats = await table.locator('.seat').evaluateAll((nodes) => nodes.map((n) => n.dataset.v))
  assert.deepEqual(seats.sort(), ids.sort())
  if (stage === 'clues') assert.equal(await table.locator('.centerSeat').getAttribute('data-v'), turn)
  else assert.equal(await table.locator('.centerSeat').count(), 0)
  if (stage === 'discuss' || turn !== me)
    assert.equal(await table.locator('.mySeat').getAttribute('data-v'), me)
  assert.equal(await table.locator('[data-role], .award, .secret').count(), 0)
  assert.ok(
    await page.evaluate(() =>
      S.players.every((p) => !p.score && !('role' in p) && !('secret' in p) && !('power' in p)),
    ),
  )
}

async function threePlayers() {
  const host = await join('Mai', null, 390)
  const players = [host, await join('Huy', host, 320), await join('Trí', host, 412)]
  await click(host, 'start')
  await phase(host, 'reveal')
  await click(host, 'advance')
  await Promise.all(players.map((page) => checkTable(page, 'clues')))
  const speaker = await host.evaluate(() => S.players.findIndex((p) => p.id === S.turn))
  const sender = players[(speaker + 1) % 3]
  const target = await players[speaker].evaluate(() => S.me)
  await snapshot(sender, 'table-clues')
  await sender.locator('.seat[data-a=aim][data-v="' + target + '"]').click()
  const flight = '.tossFlight[data-kind=tomato]'
  // Observe every recipient before the throw. The entire flight lasts under a second.
  await Promise.all([
    ...players.map((p) => p.waitForSelector(flight, { state: 'attached' })),
    sender.locator('[data-a=toss][data-v=tomato]').click(),
  ])
  await Promise.all(players.map((p) => p.waitForSelector(flight, { state: 'detached' })))
  for (const page of players) {
    assert.equal(await page.evaluate(() => S.turn), target)
    assert.ok(await page.evaluate(() => !chat.length && !S.clues.length))
  }
  for (let i = 0; i < players.length; i++) {
    await host.waitForFunction((n) => S.clues.length === n, i)
    const index = await host.evaluate(() => S.players.findIndex((p) => p.id === S.turn))
    await click(players[index], 'voice')
  }
  await Promise.all(players.map((p) => checkTable(p, 'discuss')))
  await snapshot(host, 'table-discuss')
  await click(host, 'advance')
  for (const page of players) {
    await phase(page, 'vote')
    assert.equal(await page.locator('.meetingTable').count(), 0)
  }
}

async function layout(page, stage) {
  await checkTable(page, stage)
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    const issues = await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      const rects = Array.from(document.querySelectorAll('.meetingTable .seat'), (node) =>
        node.getBoundingClientRect(),
      )
      const problems = []
      if (rects.length !== 20) problems.push('seat count ' + rects.length)
      if (document.documentElement.scrollWidth > innerWidth) problems.push('page overflow')
      for (const [i, a] of rects.entries()) {
        if (!a.width || !a.height || a.left < -1 || a.right > innerWidth + 1) problems.push('seat ' + i)
        for (let j = 0; j < i; j++) {
          const b = rects[j]
          const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
          const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
          if (w > 1 && h > 1) problems.push([j, i, w.toFixed(1), h.toFixed(1)].join('/'))
        }
      }
      return problems
    })
    await snapshot(page, 'table-' + stage + '-20-' + width)
    if (issues.length) failures.push({ stage, width, issues })
  }
}

async function fullTable() {
  const host = await join('Nguyễn Khánh Ngọc', null, 390)
  await host.emulateMedia({ reducedMotion: 'reduce' })
  // Browser sockets work on localhost and on the live site without 19 additional tabs.
  await host.evaluate(async () => {
    window.tableGuests = []
    const code = S.code
    await Promise.all(
      Array.from({ length: 19 }, async (_, i) => {
        const peer = io({ forceNew: true, reconnection: false, transports: ['websocket'] })
        window.tableGuests.push(peer)
        peer.once('state', (state) => {
          peer.seatId = state.me
        })
        const name = 'W'.repeat(16) + String(i).padStart(2, '0')
        const result = await peer
          .timeout(10000)
          .emitWithAck('do', 'join', { code, name, avatar: i % 16 })
        if (result.code !== code) throw Error(result.error || 'Guest join failed')
      }),
    )
  })
  await host.waitForFunction(() => S.players.length === 20 && S.players.every((p) => p.online))
  await click(host, 'start')
  await phase(host, 'reveal')
  await click(host, 'advance')
  await layout(host, 'clues')
  // Let each seat take its own turn instead of exhausting the host's action quota.
  await host.evaluate(async () => {
    for (let i = 0; i < 20; i++) {
      const next = new Promise((resolve) => socket.once('state', resolve))
      const speaker = S.turn === S.me ? socket : window.tableGuests.find((p) => p.seatId === S.turn)
      const result = await speaker.timeout(5000).emitWithAck('do', 'clue', { kind: 'voice' })
      if (result.error) throw Error(result.error)
      await next
    }
  })
  await layout(host, 'discuss')
}

try {
  await threePlayers()
  await fullTable()
  assert.deepEqual(errors, [])
  assert.deepEqual(failures, [], 'Table layout failures (overlaps shown as seat/seat/width/height)')
  console.log('Table seats, shared tomato toss and 20-player layout passed')
} finally {
  await Promise.allSettled(
    pages.map((p) =>
      p.evaluate(async () => {
        const clients = [socket, ...(window.tableGuests || [])]
        await Promise.allSettled(
          clients
            .filter((s) => s.connected)
            .map((s) => s.timeout(3000).emitWithAck('do', 'leave', null)),
        )
        clients.forEach((s) => s.disconnect())
      }),
    ),
  )
  await browser.close()
}
