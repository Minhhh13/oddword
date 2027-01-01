// Six isolated phones. Discover both wolves from their own deals so this also
// works on the deployed site, without a fixed deck or test-only server hooks.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = new URL(process.env.BASE || 'http://localhost:3000').origin
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const pages = []
const errors = []
const tap = (p, action, value) =>
  p
    .locator(`[data-a="${action}"]${value ? `[data-v="${value}"]` : ''}`)
    .first()
    .tap()
const all = (fn) => Promise.all(pages.map(fn))
const phase = (name) => all((p) => p.waitForFunction((v) => S?.phase === v, name))

async function enter(name, url) {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: 'en-US',
  })
  pages.push(p)
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(18000)
  await p.goto(url || base + '/werewolf')
  await p.waitForFunction(() => socket.connected)
  await p.fill('#nick', name)
  await tap(p, url ? 'join' : 'create')
  await p.waitForFunction(() => S?.phase === 'lobby' && S.mode === 'werewolf')
  return p
}

async function inspect(p, label) {
  const problems = await p.evaluate(async () => {
    await document.fonts.ready
    const board = document.querySelector('.board')
    const issues = []
    for (const el of document.querySelectorAll(
      'html, .board, .nv-pack, .nv-packMember, .nv-packLead, .modal',
    )) {
      if (el.scrollWidth > el.clientWidth + 1) issues.push((el.className || el.tagName) + ' too wide')
    }
    if (document.documentElement.scrollHeight > innerHeight + 1) issues.push('Page scrolls')
    if (
      board.scrollHeight > board.clientHeight + 1 ||
      board.getBoundingClientRect().bottom > innerHeight + 1
    )
      issues.push('Board scrolls')
    return issues
  })
  if (process.env.SNAPSHOTS)
    await p.screenshot({ path: process.env.SNAPSHOTS + '/pack-' + label + '.png' })
  assert.deepEqual(problems, [], label)
}

async function pickedBy(wolves, wolf, target, locked) {
  await Promise.all(
    wolves.map(({ p }) =>
      p.waitForFunction(
        ([id, pick, sealed]) => {
          const row = S.secret?.pack?.members.find((m) => m.id === id)
          return row?.pick === pick && row.locked === sealed
        },
        [wolf.id, target, locked],
      ),
    ),
  )
}

try {
  const host = await enter('Minh')
  await Promise.all(
    ['Hà', 'Cedar', 'An Nhiên', 'Nguyễn Khánh Ngọc', 'Jasper'].map((name) => enter(name, host.url())),
  )
  await host.waitForFunction(() => S.players.length === 6)
  for (const [key, value] of [
    ['enemies', 2],
    ['nightTimer', 90],
  ]) {
    await host.selectOption(`select[data-set="${key}"]`, String(value))
    await host.waitForFunction(([k, v]) => S.options[k] === v, [key, value])
  }
  for (const key of ['guard', 'investigator']) {
    await tap(host, 'toggle', key)
    await host.waitForFunction((k) => S.options[k] === false, key)
  }
  await tap(host, 'start')
  await phase('reveal')
  const seats = await all(async (p) => ({
    p,
    ...(await p.evaluate(() => ({ id: S.me, name: me.name, role: S.secret.role }))),
  }))
  const wolves = seats.filter((s) => s.role === 'wolf')
  const town = seats.filter((s) => s.role === 'villager')
  assert.equal(wolves.length, 2)
  assert.equal(town.length, 4)
  const [first, second] = wolves
  const [victim, other] = town
  await first.p.setViewportSize({ width: 320, height: 568 })
  await first.p.emulateMedia({ reducedMotion: 'reduce' })
  await tap(first.p, 'language')
  await tap(first.p, 'lang', '1')
  assert.equal(await first.p.evaluate(() => lang), 1)
  assert.equal(await second.p.evaluate(() => lang), 0)
  await all(async (p) => {
    assert.equal(await p.evaluate(() => S.secret.pack), undefined)
    await tap(p, 'ready')
  })
  await phase('night')

  // Install after the public night cue. Count real Web Audio calls so a
  // disabled sound preference cannot make the privacy assertion pass.
  await Promise.all(
    wolves.map(({ p }) =>
      p.evaluate(() => {
        window.packSounds = 0
        const makeTone = AudioContext.prototype.createOscillator
        AudioContext.prototype.createOscillator = function (...args) {
          window.packSounds++
          return makeTone.apply(this, args)
        }
      }),
    ),
  )

  // Watch the actual clients for side effects too. A generic rerender sent to
  // the village on every draft would give away the timing of private votes.
  await Promise.all(
    town.map(async ({ p }) => {
      await p.evaluate(() => {
        window.villageUpdates = 0
        socket.on('state', () => window.villageUpdates++)
      })
      assert.equal(await p.evaluate(() => S.secret.pack), undefined)
      await tap(p, 'reveal')
      await p.locator('[data-a=night][data-v=skip]').waitFor()
      assert.equal(await p.locator('.nv-pack, [data-a=packPick], [data-a=packLock]').count(), 0)
    }),
  )
  await Promise.all(
    wolves.map(async ({ p }) => {
      assert.equal(await p.locator('.nv-pack').count(), 0)
      await tap(p, 'chat')
      await p.locator('dialog[open]').waitFor()
      assert.equal(await p.locator('#msg').count(), 0)
      await tap(p, 'close')
      await tap(p, 'reveal')
      await p.locator('.nv-pack').waitFor()
      assert.equal(await p.locator('.nv-packMember').count(), 2)
      assert.ok(await p.locator('[data-a=packLock]').isDisabled())
      assert.equal(
        await p.locator('.board input,.board textarea,.board [contenteditable=true]').count(),
        0,
      )
      const choices = await p
        .locator('[data-a=packPick]')
        .evaluateAll((nodes) => nodes.map((e) => e.dataset.v))
      assert.deepEqual(choices.sort(), [...town.map((s) => s.id), 'skip'].sort())
      const initial = await p.evaluate(() => S.secret.pack)
      assert.deepEqual(initial.members.map((m) => m.id).sort(), wolves.map((s) => s.id).sort())
      assert.ok(initial.members.every((m) => m.pick === null && !m.locked))
      assert.equal(initial.alpha, null)
      assert.equal(initial.winner, null)
    }),
  )
  await inspect(first.p, 'empty-vi')
  await tap(first.p, 'packPick', victim.id)
  await pickedBy(wolves, first, victim.id, false)
  assert.equal(
    await first.p.locator(`[data-a=packPick][data-v="${victim.id}"]`).getAttribute('aria-pressed'),
    'true',
  )
  const teammate = second.p.locator(`.nv-packMember[data-member="${first.id}"]`)
  assert.ok((await teammate.innerText()).includes(victim.name))
  await tap(second.p, 'packPick', other.id)
  await pickedBy(wolves, second, other.id, false)
  for (const { p } of wolves) {
    const split = await p.evaluate(() => S.secret.pack)
    assert.deepEqual(split.leaders.sort(), [victim.id, other.id].sort())
    assert.equal(split.winner, null)
    assert.equal(await p.evaluate(() => S.secret.target), null)
    assert.ok(await p.locator('.nv-packLead').isVisible())
  }
  await inspect(first.p, 'split-vi')
  await inspect(second.p, 'split-en')
  await tap(second.p, 'packPick', 'skip')
  await pickedBy(wolves, second, 'skip', false)
  await tap(second.p, 'packPick', victim.id)
  await pickedBy(wolves, second, victim.id, false)
  for (const { p } of wolves) assert.equal(await p.evaluate(() => S.secret.pack.winner), victim.id)

  await tap(first.p, 'packLock')
  await pickedBy(wolves, first, victim.id, true)
  await first.p.locator('.nv-locked').waitFor()
  assert.equal(await first.p.locator('.nv-pack').count(), 0)
  await tap(first.p, 'reveal')
  await first.p.locator('.nv-packLocked').waitFor()
  assert.equal(await first.p.locator('[data-a=packPick], [data-a=packLock]').count(), 0)
  await inspect(first.p, 'locked-vi')
  await tap(second.p, 'packLock')
  await pickedBy(wolves, second, victim.id, true)
  for (const { p } of wolves)
    assert.equal(await p.evaluate(() => window.packSounds), 0, 'A private pack action made a sound')
  await Promise.all(
    town.map(async ({ p }) => {
      assert.equal(
        await p.evaluate(() => window.villageUpdates),
        0,
        'The village received a private vote update',
      )
      assert.ok(
        await p.evaluate(
          () =>
            !S.secret.pack &&
            S.secret.allies.length === 0 &&
            S.muted &&
            S.players.every(
              (q) => !('role' in q || 'pack' in q || 'pick' in q || 'target' in q || 'locked' in q),
            ),
        ),
      )
    }),
  )
  await Promise.all(
    town.map(async ({ p }) => {
      await tap(p, 'night', 'skip')
      await tap(p, 'confirm')
    }),
  )
  await phase('discuss')
  for (const { p } of wolves)
    assert.equal(await p.evaluate(() => window.packSounds), 1, 'Only the public dawn cue should play')
  await all(async (p) => {
    const dawn = await p.evaluate(() => ({
      pack: S.secret.pack,
      victim: S.history.at(-1).id,
      out: S.players.filter((q) => !q.alive).map((q) => q.id),
      muted: S.muted,
    }))
    assert.deepEqual(dawn, { pack: undefined, victim: victim.id, out: [victim.id], muted: false })
    assert.equal(await p.locator('.nv-pack,.nv-report,dialog[open]').count(), 0)
  })
  await inspect(first.p, 'dawn-vi')
  await tap(second.p, 'chat')
  await second.p.locator('#msg').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Six phones passed private pack votes, split and changed picks, locking, silent nights and dawn in EN and VI.',
  )
} finally {
  await Promise.allSettled(
    pages.map((p) =>
      p.evaluate(
        () =>
          typeof S !== 'undefined' &&
          S &&
          socket.connected &&
          socket.timeout(2500).emitWithAck('do', 'leave', null),
      ),
    ),
  )
  await browser.close()
}
