import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { io } from 'socket.io-client'

const base = new URL(process.env.BASE || 'http://localhost:3000').origin
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })

async function run(mode, width, language) {
  const page = await browser.newPage({
    viewport: { width, height: width === 320 ? 568 : 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: language === 'vi' ? 'reduce' : 'no-preference',
  })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.setDefaultTimeout(15000)
  const guests = []
  const click = (action, value) =>
    page
      .locator(`[data-a="${action}"]${value ? `[data-v="${value}"]` : ''}`)
      .first()
      .tap()
  const snapshot = async (name) => {
    await page.evaluate(() => document.fonts.ready)
    const overflow = await page.evaluate(() =>
      [...document.querySelectorAll('html,.panel,.modal,.nv-scenery,.nv-targets')]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.className || el.tagName),
    )
    assert.deepEqual(overflow, [], mode + ' ' + name + ' overflow')
    const board = page.locator('.board:visible')
    if (await board.count()) {
      assert.ok(
        await board.evaluate(
          (el) =>
            el.scrollHeight <= el.clientHeight + 1 &&
            el.getBoundingClientRect().bottom <= innerHeight + 1,
        ),
        mode + ' ' + name + ' board fits on screen',
      )
    }
    if (process.env.SNAPSHOTS) {
      await page.waitForTimeout(480)
      await page.screenshot({
        path: process.env.SNAPSHOTS + '/' + mode + '-' + name + '.png',
        fullPage: true,
      })
    }
  }
  const phase = async (name) => {
    await page.locator('html[data-phase="' + name + '"]').waitFor()
    assert.equal(await page.evaluate(() => S.mode), mode)
    assert.deepEqual(errors, [])
  }
  const actGuests = async (action, data) => {
    const ids = await page.evaluate(() => S.players.filter((p) => p.alive).map((p) => p.id))
    await Promise.all(
      guests
        .filter((g) => ids.includes(g.state.me))
        .map(async (g) => {
          const [a, v] = typeof action === 'function' ? action(g.state) : [action, data]
          assert.deepEqual(await g.act(a, v), {}, a)
        }),
    )
  }
  try {
    await page.goto(base + '/' + mode)
    await page.waitForFunction(() => socket.connected)
    if (language === 'vi') {
      await click('language')
      await click('lang', '1')
    }
    await click('rules')
    await click('roles')
    const guideSize = await page.locator('.roleGuideItem').count()
    assert.equal(guideSize, mode === 'werewolf' ? 21 : 15)
    const guide = page.locator('.modal')
    await guide.evaluate((el) => (el.scrollTop = el.scrollHeight))
    assert.ok(
      await page
        .locator('.wolf-filters')
        .evaluate(
          (el) => el.getBoundingClientRect().top >= el.closest('.modal').getBoundingClientRect().top - 1,
        ),
      'The team filters remain visible at the end of the guide',
    )
    await click('wolfFilter', 'pack')
    assert.equal(await guide.evaluate((el) => el.scrollTop), 0)
    assert.equal(await page.locator('.roleGuideItem:visible').count(), mode === 'werewolf' ? 5 : 4)
    await click('wolfFilter', 'town')
    assert.equal(await page.locator('.roleGuideItem:visible').count(), mode === 'werewolf' ? 16 : 11)
    await click('wolfFilter', 'all')
    await snapshot('guide')
    await click('close')
    await page.fill('#nick', language === 'vi' ? 'Ánh' : 'Otter')
    await click('create')
    await phase('lobby')
    const code = await page.evaluate(() => S.code)
    assert.match(code, /^[A-HJ-NP-Z2-9]{5}$/)
    assert.equal(await page.locator('[data-a=start]').isDisabled(), true)
    await Promise.all(
      ['Việt Nam', 'Thương', 'WWWWWWWWWWWWWWWWWW', 'Duy'].map(async (name, i) => {
        const client = io(base, { forceNew: true, reconnection: false })
        const g = { client, act: (a, d = null) => client.timeout(12000).emitWithAck('do', a, d) }
        guests.push(g)
        client.on('state', (state) => (g.state = state))
        assert.equal((await g.act('join', { name, code, avatar: i })).mode, mode)
      }),
    )
    await page.waitForFunction(() => S.players.length === 5)
    await click('toggle', 'extra')
    await page.waitForFunction(() => S.options.extra)
    const additions = mode === 'werewolf' ? ['direwolf', 'bard'] : ['mastermind', 'courier']
    await page.locator('.wolf-more summary').tap()
    for (const role of additions) {
      await click('toggle', role)
      await page.waitForFunction((r) => S.options[r], role)
    }
    assert.equal(await page.evaluate(() => NightUI.minimum(S.options)), 5)
    await snapshot('expanded')
    await page.locator('.wolf-more summary').tap()
    await click('saveDefaults')
    assert.ok(await page.evaluate((keys) => keys.every((k) => readGameDefaults()[k]), additions))
    await snapshot('lobby')
    await click('start')
    await phase('reveal')
    await snapshot('deal')
    await click('reveal')
    await page.waitForSelector('.nv-revealed')
    const hide = await page
      .locator('.nv-identity .nv-hide')
      .evaluate((el) => ({ width: el.offsetWidth, height: el.offsetHeight }))
    assert.ok(hide.width >= 44 && hide.height >= 44, 'Hide is an accessible tap target')
    await snapshot('role')
    await click('ready')
    await actGuests('ready')
    await phase('night')
    await click('chat')
    assert.equal(await page.locator('#msg').count(), 0)
    await click('close')
    await click('reveal')
    await page.waitForSelector('.nv-targets')
    await snapshot('night')
    const target = await page.evaluate(() => S.secret.targets.find((id) => id !== S.me))
    await click('night', target)
    await click('confirm')
    await page.waitForFunction((id) => S.secret.target === id, target)
    await snapshot('locked')
    await actGuests('night', 'skip')
    await phase('discuss')
    assert.equal(await page.locator('.nv-report').count(), 0)
    await snapshot('dawn')
    await click('reveal')
    await page.waitForSelector('.nv-report')
    await snapshot('report')
    await click('chat')
    await page.fill('#msg', 'Morning')
    await page.press('#msg', 'Enter')
    await page.locator('#messages').getByText('Morning').waitFor()
    await click('close')
    await click('advance', 'discuss')
    await phase('vote')
    assert.equal(await page.locator('.nv-revealed').count(), 0, 'Voting must hide the report')
    await snapshot('vote')
    await click('abstain')
    await click('confirm')
    await actGuests('abstain')
    await phase('recap')
    assert.equal(await page.evaluate(() => S.history.at(-1).skipped), true)
    await snapshot('recap')
    await click('advance', 'recap')
    await phase('night')
    await click('reveal')
    await click('night', 'skip')
    await click('confirm')
    await actGuests('night', 'skip')
    await phase('discuss')
    await click('ready')
    await actGuests('ready')
    await phase('vote')
    const myId = await page.evaluate(() => S.me)
    const enemy = guests.find((g) => g.state.secret.team === 'evil')?.state.me ?? myId
    const ballot =
      enemy === myId
        ? await page.evaluate(() => S.players.find((p) => p.alive && p.id !== S.me).id)
        : enemy
    await click('vote', ballot)
    await click('confirm')
    await actGuests((s) => (s.me === enemy ? ['abstain'] : ['vote', enemy]))
    await phase('end')
    assert.equal(await page.evaluate(() => S.winner), 'good')
    assert.equal(await page.locator('.award').count(), 0)
    await snapshot('end')
    await click('revealRoles')
    await page.waitForSelector('.award')
    assert.equal(await page.locator('.award').count(), 5)
    for (const role of additions) assert.equal(await page.locator('.award.' + role).count(), 1)
    assert.equal(await page.locator('.gain').count(), 4)
    if (!(await page.locator('.nv-history summary').isVisible())) await click('roundLog')
    await page.locator('.nv-history summary').tap()
    await snapshot('scores')
    await click('again')
    await phase('lobby')
    assert.equal(await page.evaluate(() => S.code), code)
    console.log(
      mode,
      language,
      width + 'px passed roles, night, private report, discussion, voting, reveal and replay',
    )
  } finally {
    await Promise.allSettled(
      guests.map(async (g) => {
        try {
          if (g.client.connected) await g.act('leave')
        } finally {
          g.client.disconnect()
        }
      }),
    )
    await page
      .evaluate(
        () =>
          typeof S !== 'undefined' &&
          S &&
          socket.connected &&
          socket.timeout(2500).emitWithAck('do', 'leave', null),
      )
      .catch(() => {})
    await page.close()
  }
}

try {
  await run('midnight-manor', 390, 'en')
  await run('werewolf', 320, 'vi')
} finally {
  await browser.close()
}
