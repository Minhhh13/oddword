// A single phone, one party and four server-controlled players with real think times.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const base = new URL(process.env.BASE || 'http://localhost:3000').origin
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce',
})
page.setDefaultTimeout(45000)
const errors = []
page.on('pageerror', (err) => errors.push(err.message))

const tap = (action, value) =>
  page
    .locator('[data-a="' + action + '"]' + (value ? '[data-v="' + value + '"]' : ''))
    .first()
    .tap()
const stage = (mode, phase) =>
  page.waitForFunction(([m, p]) => gameMode() === m && S?.phase === p, [mode, phase])
const party = () =>
  page.evaluate(() => ({
    url: location.href,
    documentStart: performance.timeOrigin,
    host: S.host,
    me: S.me,
    seats: S.players.map(({ id, name, bot, online }) => ({ id, name, bot: !!bot, online })),
  }))

// If a night attack eliminates the human, the bots can complete a whole ballot
// without waiting for a tap. Otherwise take part in each ballot, including a tie.
async function discuss() {
  if (await page.evaluate(() => me.alive)) {
    await tap('ready')
    await page.waitForFunction(() => S.phase === 'vote')
    for (let i = 0; i < 2; i++) {
      const prompt = await page.evaluate(() => S.prompt)
      await tap('abstain')
      await tap('confirm')
      await page.waitForFunction((previous) => S.prompt !== previous, prompt)
      if (await page.evaluate(() => S.phase !== 'vote')) break
    }
  }
  await page.waitForFunction(() => S.phase === 'recap' || S.phase === 'end')
  const { ballot, count } = await page.evaluate(() => {
    const night = S.history.find((h) => h.type === 'night')
    const dead = [night?.id, night?.second?.id, night?.shot?.id].filter(Boolean)
    return { ballot: S.history.at(-1), count: S.players.length - dead.length }
  })
  assert.equal(
    ballot.totals.reduce((n, t) => n + t.count, ballot.abstained),
    count,
  )
}

async function wordRound(mode) {
  await page.waitForFunction(() => S.phase === 'clues' && S.turn === S.me)
  const fits = await page.evaluate(() => {
    const board = document.querySelector('.board')
    const visible = ['.meetingTable', '.spoken', '#clue'].every((selector) => {
      const rect = board.querySelector(selector)?.getBoundingClientRect()
      return (
        rect &&
        rect.width > 0 &&
        rect.top >= 0 &&
        rect.bottom <= innerHeight &&
        rect.left >= 0 &&
        rect.right <= innerWidth
      )
    })
    return (
      visible &&
      board.scrollHeight <= board.clientHeight + 1 &&
      document.documentElement.scrollHeight <= innerHeight + 1
    )
  })
  assert.ok(fits, mode + ' should show the table and clue controls without scrolling')
  await tap('voice')
  await stage(mode, 'discuss')
  const clues = await page.evaluate(() => S.clues.filter((c) => c.id !== S.me))
  assert.equal(new Set(clues.map((c) => c.id)).size, 4)
  assert.ok(clues.every((c) => c.kind === 'text' && c.text && c.translation))
  if (mode === 'double-trouble') {
    const pick = await page.evaluate(() => S.players.find((p) => p.bot).id)
    await tap('signalPicker')
    await tap('signal', pick)
    await page.waitForFunction((id) => S.secret.signal === id, pick)
  }
  await discuss()
}

async function nightRound(mode) {
  await stage(mode, 'night')
  const target = await page.evaluate(() => S.secret.targets[0] || 'skip')
  await tap('reveal')
  await tap('night', target)
  await tap('confirm')
  await page.waitForFunction(() => S.history[0]?.type === 'night')
  await discuss()
}

async function flight() {
  // A bot captain may submit a team before the browser sees the discussion.
  await page.waitForFunction(() => S.phase === 'ballot' || (S.phase === 'discuss' && S.captain === S.me))
  if (await page.evaluate(() => S.phase === 'discuss')) {
    const team = await page.evaluate(() => S.players.slice(0, S.route[0]).map((p) => p.id))
    for (const id of team) await tap('pickCrew', id)
    await tap('propose')
  }
  await stage('starfall-crew', 'ballot')
  await tap('ballot', 'yes')
  await tap('confirm')
  await page.waitForFunction(() => S.history.length === 1)
  const result = await page.evaluate(() => S.history[0])
  assert.deepEqual(result.votes.map((v) => v.id).sort(), (await party()).seats.map((p) => p.id).sort())
  if (result.approved && (await page.evaluate(() => S.team.includes(S.me)))) {
    await tap('reveal')
    await tap('mission', 'fly')
    await tap('confirm')
  }
  await stage('starfall-crew', 'recap')
}

try {
  await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.tap('#create')
  await page.fill('#nickname', 'Solo')
  await page.tap('dialog button[type=submit]')
  await page.locator('#partyHub').waitFor()
  await tap('bots')
  await tap('addBots', '4')
  await page.waitForFunction(() => S.players.length === 5)
  const original = await party()
  assert.equal(original.me, original.host)
  assert.equal(original.seats.filter((p) => p.bot && p.online).length, 4)
  assert.ok(original.seats.some((p) => !p.bot && p.id === original.me))

  for (const mode of ['oddword', 'double-trouble', 'midnight-manor', 'werewolf', 'starfall-crew']) {
    await tap('pickGame', mode)
    await stage(mode, 'lobby')
    assert.deepEqual(await party(), original)
    await tap('start')
    await stage(mode, 'reveal')
    assert.ok(await page.evaluate(() => S.secret && S.players.every((p) => !p.role && !p.secret)))
    await tap('reveal')
    await tap('ready')
    if (mode === 'starfall-crew') await flight()
    else if (mode === 'oddword' || mode === 'double-trouble') await wordRound(mode)
    else await nightRound(mode)

    if (await page.evaluate(() => S.phase === 'end')) await tap('again')
    else {
      await tap('reset')
      await tap('confirm')
    }
    await stage(mode, 'lobby')
    await page.tap('header a.hubLink')
    await stage('hub', 'lobby')
    assert.deepEqual(await party(), original)
    assert.deepEqual(errors, [])
    console.log(mode, 'passed the first ballot, reset and return to the same party')
  }
  await tap('bots')
  await tap('clearBots')
  await tap('confirm')
  await page.waitForFunction(() => S.players.length === 1 && S.me === S.host)
  assert.deepEqual(errors, [])
  console.log('Solo play passed in all five games, including adding and removing bots.')
} catch (error) {
  console.error(
    await page
      .evaluate(() => ({
        mode: gameMode(),
        phase: S?.phase,
        errors: document.querySelector('.toast')?.textContent,
      }))
      .catch(() => null),
    errors,
  )
  throw error
} finally {
  await page
    .evaluate(() => S && socket.connected && socket.timeout(4000).emitWithAck('do', 'leave', null))
    .catch(() => {})
  await browser.close()
}
