import { test } from 'node:test'
import assert from 'node:assert/strict'
import { StarRoom } from '../star.js'

function flight(n = 5, settings = {}) {
  const room = new StarRoom('TR1P5')
  for (let i = 0; i < n; i++) room.join('Test ' + i, i % 16).socket = new Set()
  room.settings({ ...room.options, ...settings })
  room.start()
  return room
}
const pilot = (r, role) => r.alive.find((p) => p.role === role)
const host = (r) => r.player(r.host)
const roles = (r) => r.alive.map((p) => p.role)
const step = (r) => r.act(host(r), 'advance', r.phase)
function propose(r, members = []) {
  const ids = [...new Set([...members, ...r.alive])].slice(0, r.route[r.round - 1]).map((p) => p.id)
  r.act(r.player(r.captain), 'propose', ids)
  return ids.map((id) => r.player(id))
}
function poll(r, yes = true) {
  for (const q of r.alive) r.act(q, 'ballot', yes ? 'yes' : 'no')
}
test('Starfall deals every supported size with a mixed, private scout beacon and fixed teams', () => {
  assert.throws(() => flight(4), /few/)
  for (let n = 5; n <= 20; n++) {
    const r = flight(n)
    const scout = pilot(r, 'scout')
    assert.equal(roles(r).filter((x) => x === 'raider').length, Math.max(2, Math.floor(n / 3)))
    assert.equal(scout.beacon.filter((id) => r.player(id).role === 'raider').length, 1)
    assert.ok(!scout.beacon.includes(scout.id))
    assert.ok(r.route.every((v) => v < n && v >= 2))
    assert.ok(!r.view(scout).players.some((p) => p.role || p.token))
    const late = n < 20 && r.join('Observer', 3)
    if (late) {
      assert.equal(r.view(late).secret, null)
      assert.throws(() => r.act(late, 'ready'))
      r.remove(late)
    }
    assert.equal(r.phase, 'reveal')
    for (const q of r.alive) r.act(q, 'ready')
    assert.equal(r.phase, 'discuss')
  }
})
test('Only captain can propose a valid team, secret ballots become public together, rejection rotates captain', () => {
  const r = flight(6)
  step(r)
  const captain = r.player(r.captain),
    other = r.alive.find((p) => p !== captain)
  assert.throws(() => r.act(other, 'propose', [other.id, captain.id]))
  assert.throws(() => r.act(captain, 'propose', [captain.id, captain.id]))
  assert.throws(() => r.act(captain, 'propose', [other.id]))
  assert.throws(() => step(r))
  propose(r)
  r.act(captain, 'ballot', 'yes')
  assert.throws(() => r.act(captain, 'ballot', 'no'))
  assert.equal(r.view(other).history.length, 0)
  assert.equal(r.view(other).players.find((p) => p.id === captain.id).vote, undefined)
  r.alive.filter((q) => q !== captain).forEach((q, i) => r.act(q, 'ballot', i < 2 ? 'yes' : 'no'))
  assert.equal(r.history.at(-1).approved, false)
  assert.equal(r.history.at(-1).votes.filter((v) => v.yes).length, 3)
  step(r)
  assert.notEqual(r.captain, captain.id)
  assert.equal(r.rejections, 1)
  for (let i = 0; i < 2; i++) {
    propose(r)
    poll(r, false)
    step(r)
  }
  assert.equal(r.failures, 1)
  assert.equal(r.round, 2)
  assert.equal(r.rejections, 0)
})
test('Private mission cards, exclusive sabotage and a single rescue per game', () => {
  const r = flight()
  const engineer = pilot(r, 'engineer'),
    raider = pilot(r, 'raider'),
    scout = pilot(r, 'scout')
  step(r)
  propose(r, [engineer, raider])
  poll(r)
  assert.throws(() => r.act(scout, 'mission', 'fly'))
  assert.throws(() => r.act(engineer, 'mission', 'sabotage'))
  assert.throws(() => r.act(raider, 'mission', 'rescue'))
  r.act(raider, 'mission', 'sabotage')
  assert.throws(() => r.act(raider, 'mission', 'fly'))
  assert.equal(r.view(raider).secret.card, 'sabotage')
  assert.equal(
    r.view(engineer).players.some((q) => q.card),
    false,
  )
  assert.equal(r.view(engineer).submitted, 1)
  assert.throws(() => step(r))
  r.act(engineer, 'mission', 'rescue')
  assert.equal(r.successes, 1)
  assert.equal(r.history[0].hits, 1)
  assert.equal(r.history[0].rescued, true)
  assert.equal(r.history[0].cards, undefined)
  step(r)
  propose(r, [engineer, raider, scout])
  poll(r)
  assert.throws(() => r.act(engineer, 'mission', 'rescue'))
  for (const p of [engineer, raider, scout]) r.act(p, 'mission', p === raider ? 'sabotage' : 'fly')
  assert.equal(r.failures, 1)
})
for (const sabotage of [true, false])
  test('Starfall result, scores and replay for ' + (sabotage ? 'Raiders' : 'crew'), () => {
    const r = flight(5, { engineer: false, scout: false })
    step(r)
    for (let i = 0; i < 3; i++) {
      const pilots = propose(r, [pilot(r, 'raider')])
      poll(r)
      for (const p of pilots) r.act(p, 'mission', sabotage && p.role === 'raider' ? 'sabotage' : 'fly')
      if (i < 2) step(r)
    }
    assert.equal(r.phase, 'end')
    assert.equal(r.winner, sabotage ? 'raider' : 'crew')
    assert.ok(r.view(host(r)).players.every((p) => p.role === undefined && !p.score))
    r.act(host(r), 'revealRoles')
    assert.ok(
      r.view(host(r)).players.every((p) => p.score === Number((p.role === 'raider') === sabotage)),
    )
    r.act(host(r), 'reset')
    assert.equal(r.phase, 'lobby')
    assert.equal(r.view(host(r)).history, undefined)
    r.act(host(r), 'start')
    assert.equal(r.history.length, 0)
    assert.equal(r.game, 2)
  })
test('Missing cards abort a flight, rejoining unblocks a full crew, explicit exits reset without awarding', () => {
  const r = flight(5, { timer: 30 })
  const expire = () => {
    r.deadline = Date.now() - 1
    assert.ok(r.timeout())
  }
  expire()
  expire()
  poll(r)
  const missing = r.player(r.team[0])
  missing.socket = null
  assert.equal(r.view(host(r)).abortable, true)
  missing.socket = new Set()
  assert.equal(r.view(host(r)).abortable, false)
  expire()
  assert.equal(r.history[0].aborted, true)
  assert.equal(r.successes, 0)
  step(r)
  const drop = host(r)
  r.remove(drop)
  assert.equal(r.phase, 'lobby')
  assert.notEqual(r.host, drop.id)
  assert.equal(r.cancelled, drop.name)
  assert.ok(r.players.every((p) => !p.score && !p.role))
})

test('A replacement team prefers connected pilots and still fills every slot', () => {
  for (const online of [1, 3, 5]) {
    const r = flight(9)
    step(r)
    r.alive.slice(online).forEach((p) => (p.socket = null))
    r.advance()
    assert.equal(r.team.length, 3)
    assert.equal(r.team.filter((id) => r.player(id).socket).length, Math.min(online, 3))
  }
})

const specials = { navigator: true, envoy: true, jammer: true, corsair: true }
test('New roles are optional, old presets load, and a short crew cannot silently lose a role', () => {
  const room = flight()
  for (const key of Object.keys(specials)) assert.equal(room.options[key], false)
  room.act(host(room), 'reset')
  const classic = { timer: 30, engineer: true, scout: false, autoReveal: false }
  room.applyDefaults(classic)
  assert.equal(room.options.timer, 30)
  assert.equal(room.options.scout, false)
  assert.throws(() => room.act(room.players[1], 'settings', { ...classic, ...specials }), /host/)
  assert.throws(() => room.settings({ ...classic, corsair: 'true' }), /invalid/)
  room.settings({ ...classic, scout: true, ...specials })
  assert.throws(() => room.act(host(room), 'start'), /balance/)
  assert.equal(room.phase, 'lobby')
  assert.equal(room.game, 1)
  assert.ok(room.players.every((p) => !p.role))
  room.settings({ ...classic, ...specials })
  room.act(host(room), 'start')
  for (const key of Object.keys(specials)) assert.ok(pilot(room, key))
})
test('All specialist deals preserve the Raider count, Scout mix, private ally lists and hidden roles', () => {
  for (let n = 6; n <= 20; n++) {
    const r = flight(n, specials)
    const dark = r.alive.filter((p) => r.view(p).secret.raider)
    assert.equal(dark.length, Math.max(2, Math.floor(n / 3)))
    for (const key of Object.keys(specials)) assert.equal(roles(r).filter((k) => k === key).length, 1)
    const scout = pilot(r, 'scout')
    assert.equal(dark.filter((p) => scout.beacon.includes(p.id)).length, 1)
    for (const p of r.alive) {
      const s = r.view(p)
      assert.ok(s.players.every((q) => !q.role && !q.spent && !q.intel && !q.reading && !q.raider))
      if (s.secret.raider)
        assert.deepEqual(
          s.secret.intel,
          dark.filter((q) => p !== q).map((q) => q.id),
        )
      else if (p !== scout) assert.equal(s.secret.intel, null)
    }
  }
})
for (const [role, action, votes, shift, approved] of [
  ['envoy', 'boost', 2, 1, true],
  ['jammer', 'jam', 4, -1, false],
]) {
  test(role + ' can move the threshold exactly once without publicly marking their vote', () => {
    const r = flight(6, specials)
    const actor = pilot(r, role),
      other = pilot(r, 'scout')
    step(r)
    const team = propose(r)
    assert.throws(() => r.act(other, 'ballot', action), /invalid/)
    r.act(actor, 'ballot', action)
    assert.equal(r.view(actor).secret.spent, true)
    assert.equal(r.view(other).history.length, 0)
    assert.throws(() => r.act(actor, 'ballot', 'yes'), /invalid/)
    r.alive.filter((q) => q !== actor).forEach((q, i) => r.act(q, 'ballot', i < votes ? 'yes' : 'no'))
    const result = r.history[0]
    assert.equal(result.approved, approved)
    assert.equal(result.shift, shift)
    assert.deepEqual(
      result.votes.find((v) => v.id === actor.id),
      { id: actor.id, yes: action === 'boost' },
    )
    assert.equal(JSON.stringify(result).includes(action), false)
    if (approved) for (const q of team) r.act(q, 'mission', 'fly')
    step(r)
    propose(r)
    assert.throws(() => r.act(actor, 'ballot', action), /invalid/)
    r.act(actor, 'ballot', 'yes')
  })
}
test('Opposing ballot powers cancel, stay anonymous, and are both spent even on a rejection', () => {
  const r = flight(6, specials)
  const envoy = pilot(r, 'envoy'),
    jammer = pilot(r, 'jammer')
  step(r)
  propose(r)
  r.act(envoy, 'ballot', 'boost')
  r.act(jammer, 'ballot', 'jam')
  r.alive
    .filter((p) => p !== envoy && p !== jammer)
    .forEach((p, i) => r.act(p, 'ballot', i < 2 ? 'yes' : 'no'))
  assert.equal(r.phase, 'recap')
  assert.equal(r.history[0].approved, false)
  assert.equal(r.history[0].shift, undefined)
  assert.ok(envoy.spent && jammer.spent)
})
test('Scan and Ambush are private and refunded on abort; the scan counts Raiders, not sabotage hits', () => {
  const r = flight(6, specials)
  const corsair = pilot(r, 'corsair'),
    nav = pilot(r, 'navigator'),
    jammer = pilot(r, 'jammer'),
    engineer = pilot(r, 'engineer')
  const watcher = r.join('Late', 2)
  step(r)
  propose(r, [nav, corsair])
  poll(r)
  assert.equal(r.view(corsair).secret.canAmbush, false)
  assert.throws(() => r.act(corsair, 'mission', 'ambush'), /invalid/)
  assert.throws(() => r.act(corsair, 'mission', 'scan'), /invalid/)
  assert.throws(() => r.act(jammer, 'mission', 'sabotage'), /invalid/)
  r.act(nav, 'mission', 'fly')
  r.act(corsair, 'mission', 'fly')
  step(r)
  propose(r, [nav, corsair, jammer])
  poll(r)
  assert.equal(r.view(corsair).secret.canAmbush, false)
  assert.throws(() => r.act(corsair, 'mission', 'ambush'), /invalid/)
  r.advance()
  step(r)
  const next = () => {
    propose(r, [corsair, nav, engineer])
    poll(r)
    assert.equal(r.view(corsair).secret.canAmbush, true)
    r.act(corsair, 'mission', 'ambush')
    r.act(nav, 'mission', 'scan')
    assert.equal(r.view(nav).secret.reading, null)
    assert.equal(r.view(watcher).secret, null)
    assert.ok(!JSON.stringify(r.view(watcher).history).includes('ambush'))
    assert.equal(r.view(jammer).secret.reading, undefined)
    assert.equal(r.view(jammer).secret.card, undefined)
    assert.equal(r.view(jammer).submitted, 2)
    assert.equal(corsair.spent, false)
    assert.equal(nav.spent, false)
  }
  next()
  r.advance()
  assert.equal(r.history.at(-1).aborted, true)
  step(r)
  next()
  r.act(engineer, 'mission', 'rescue')
  const outcome = r.history.at(-1)
  assert.equal(outcome.hits, 2)
  assert.equal(outcome.success, false)
  assert.equal(outcome.rescued, true)
  assert.ok(nav.spent && corsair.spent && engineer.spent)
  assert.deepEqual(r.view(nav).secret.reading, { round: 2, count: 1 })
  assert.ok(!JSON.stringify(r.view(watcher)).includes('reading'))
  step(r)
  propose(r, [nav, corsair])
  poll(r)
  assert.throws(() => r.act(nav, 'mission', 'scan'))
  r.act(nav, 'mission', 'fly')
  r.act(corsair, 'mission', 'sabotage')
  step(r)
  propose(r, [nav, corsair, engineer, pilot(r, 'scout')])
  poll(r)
  assert.throws(() => r.act(corsair, 'mission', 'ambush'))
  assert.deepEqual(r.view(nav).secret.reading, { round: 2, count: 1 })
  r.act(host(r), 'reset')
  assert.ok(r.players.every((q) => !q.reading && !q.spent && !q.beacon))
  assert.equal(r.cards.size, 0)
  assert.equal(r.history.length, 0)
})
test('Both special Raiders can sabotage normally, earn points and remain hidden until reveal', () => {
  const r = flight(6, specials)
  const corsair = pilot(r, 'corsair'),
    jammer = pilot(r, 'jammer')
  step(r)
  for (let i = 0; i < 3; i++) {
    const team = propose(r, [corsair, jammer])
    poll(r)
    for (const p of team) r.act(p, 'mission', p === corsair || p === jammer ? 'sabotage' : 'fly')
    if (i < 2) step(r)
  }
  assert.equal(r.winner, 'raider')
  assert.equal(corsair.score, 1)
  assert.equal(jammer.score, 1)
  assert.ok(r.view(host(r)).players.every((q) => !q.score && !q.role))
  r.act(host(r), 'revealRoles')
  assert.deepEqual(
    new Set(
      r
        .view(host(r))
        .players.filter((q) => q.score)
        .map((q) => q.role),
    ),
    new Set(['jammer', 'corsair']),
  )
})

test('Analyst and Hijacker are opt-in, respect both team limits and load old settings', () => {
  const r = flight(6, specials)
  assert.equal(r.options.analyst, false)
  assert.equal(r.options.hijacker, false)
  r.act(host(r), 'reset')
  r.applyDefaults({ timer: 30, engineer: true, scout: true, ...specials })
  assert.equal(r.options.analyst, false)
  assert.equal(r.options.hijacker, false)
  assert.throws(() => flight(6, { ...specials, analyst: true }), /balance/)
  assert.throws(() => flight(8, { ...specials, hijacker: true }), /balance/)
  assert.doesNotThrow(() => flight(7, { ...specials, analyst: true }))
  for (let n = 9; n <= 20; n++) {
    const room = flight(n, { ...specials, analyst: true, hijacker: true })
    assert.equal(room.players.filter((q) => room.view(q).secret.raider).length, Math.floor(n / 3))
    assert.ok(pilot(room, 'analyst'))
    assert.ok(pilot(room, 'hijacker'))
  }
})

test('Audit counts yes-voting Raiders privately even when a signal changes the outcome', () => {
  const r = flight(7, { ...specials, analyst: true })
  const analyst = pilot(r, 'analyst')
  const scout = pilot(r, 'scout')
  const late = r.join('Watching', 2)
  step(r)
  propose(r)
  poll(r, false)
  step(r)
  propose(r)
  assert.throws(() => r.act(scout, 'ballot', 'audit'), /invalid/)
  assert.throws(() => r.act(late, 'ballot', 'audit'), /invalid/)
  r.act(analyst, 'ballot', 'audit')
  assert.equal(r.view(analyst).secret.reading, null)
  for (const p of r.alive.filter((q) => q !== analyst)) {
    const yes = ['corsair', 'engineer', 'navigator', 'envoy'].includes(p.role)
    r.act(p, 'ballot', p.role === 'jammer' ? 'jam' : yes ? 'yes' : 'no')
  }
  assert.equal(r.phase, 'recap')
  assert.equal(r.history.at(-1).shift, -1)
  assert.deepEqual(r.view(analyst).secret.reading, { ballot: 2, count: 1 })
  for (const q of r.players.filter((p) => p !== analyst)) {
    const view = r.view(q)
    assert.ok(!view.secret?.reading)
    assert.ok(!JSON.stringify(view).includes('audit'))
    assert.deepEqual(
      view.history.at(-1).votes.find((v) => v.id === analyst.id),
      { id: analyst.id, yes: false },
    )
  }
  step(r)
  propose(r)
  assert.throws(() => r.act(analyst, 'ballot', 'audit'), /invalid/)
  assert.deepEqual(r.view(analyst).secret.reading, { ballot: 2, count: 1 })
  r.act(host(r), 'reset')
  assert.equal(analyst.reading, null)
})

test('Hijack takes command only on rejection, stays masked and cannot repeat', () => {
  const r = flight(5, { analyst: true, hijacker: true })
  const hijacker = pilot(r, 'hijacker')
  const scout = pilot(r, 'scout')
  const analyst = pilot(r, 'analyst')
  const watcher = r.join('Late', 3)
  step(r)
  r.captain = hijacker.id
  propose(r)
  assert.throws(() => r.act(hijacker, 'ballot', 'hijack'), /invalid/)
  poll(r, false)
  step(r)
  assert.notEqual(r.captain, hijacker.id)
  const captain = r.captain
  propose(r)
  assert.throws(() => r.act(scout, 'ballot', 'hijack'), /invalid/)
  r.act(hijacker, 'ballot', 'hijack')
  r.act(analyst, 'ballot', 'audit')
  r.advance()
  assert.equal(r.phase, 'recap')
  assert.equal(r.captain, captain)
  assert.deepEqual(r.view(analyst).secret.reading, { ballot: 2, count: 0 })
  for (const p of [watcher, scout, analyst]) {
    const v = r.view(p)
    assert.equal(v.nextCaptain, undefined)
    assert.equal(JSON.stringify(v.history).includes('hijack'), false)
    assert.deepEqual(
      v.history.at(-1).votes.find((q) => q.id === hijacker.id),
      { id: hijacker.id, yes: false },
    )
  }
  step(r)
  assert.equal(r.captain, hijacker.id)
  const team = propose(r, [hijacker, analyst])
  poll(r)
  for (const q of team) r.act(q, 'mission', q === hijacker ? 'sabotage' : 'fly')
  assert.equal(r.failures, 1)
  step(r)
  assert.notEqual(r.captain, hijacker.id)
  propose(r)
  assert.throws(() => r.act(hijacker, 'ballot', 'hijack'), /invalid/)
})

test('An approved ballot spends Hijack without affecting the next captain or a new game', () => {
  const r = flight(5, { hijacker: true })
  const hijacker = pilot(r, 'hijacker')
  step(r)
  const index = r.players.indexOf(hijacker)
  r.captain = r.players[(index + 1) % 5].id
  const team = propose(r)
  for (const p of r.alive) r.act(p, 'ballot', p === hijacker ? 'hijack' : 'yes')
  assert.equal(r.phase, 'mission')
  assert.equal(r.view(hijacker).secret.spent, true)
  for (const p of team) r.act(p, 'mission', 'fly')
  step(r)
  assert.equal(r.captain, r.players[(index + 2) % 5].id)
  propose(r)
  assert.throws(() => r.act(hijacker, 'ballot', 'hijack'), /invalid/)
  poll(r, false)
  r.act(host(r), 'reset')
  assert.equal(r.nextCaptain, null)
  assert.ok(r.players.every((q) => !q.spent))
})
