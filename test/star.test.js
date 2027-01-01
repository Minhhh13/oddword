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
