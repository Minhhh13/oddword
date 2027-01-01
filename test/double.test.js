import test from 'node:test'
import assert from 'node:assert/strict'
import { DoubleRoom } from '../double.js'

function room(size = 5, options = {}) {
  const game = new DoubleRoom('DDT23')
  for (let i = 0; i < size; i++) game.join('P' + i, i % 16).socket = {}
  game.applyDefaults({ ...game.options, ...options })
  return game
}
function host(game, action = 'advance', data = game.phase) {
  game.act(game.player(game.host), action, data)
}
function discuss(game) {
  if (game.phase === 'lobby') host(game, 'start')
  if (['reveal', 'recap'].includes(game.phase)) host(game)
  for (const p of game.alive) game.act(game.player(game.turn), 'clue', { kind: 'voice' })
  assert.equal(game.phase, 'discuss')
  return ['spy', 'civil'].map((role) => game.alive.filter((p) => p.role === role))
}
function eliminate(game, target) {
  if (game.phase === 'discuss') host(game)
  for (const p of game.alive)
    if (p === target) game.act(p, 'abstain')
    else game.act(p, 'vote', target.id)
}
function link(game, [a, b]) {
  game.act(a, 'signal', b.id)
  game.act(b, 'signal', a.id)
}

test('Double Trouble enforces two spies and supports 5–20 players, bilingual decks and saved settings', () => {
  const g = room(5)
  g.players[4].socket = null
  assert.throws(() => host(g, 'start'), /few/)
  assert.throws(() => host(g, 'settings', { ...g.options, rounds: 1 }), /invalid/)
  const r = room(20, {
    spies: 5,
    blank: true,
    jester: true,
    aware: false,
    cats: [1],
    hideCategories: true,
    rounds: 4,
  })
  host(r, 'start')
  assert.equal(r.options.rounds, 4)
  assert.equal(r.words.cat, 1)
  assert.equal(r.alive.filter((p) => p.role === 'spy').length, 2)
  assert.equal(r.alive.filter((p) => p.role === 'civil').length, 18)
  for (const p of r.alive) {
    const state = r.view(p)
    assert.equal(state.mode, 'double-trouble')
    assert.equal(state.cat, undefined)
    assert.deepEqual(state.options.cats, [])
    assert.equal(state.secret.role, p.role)
    assert.equal(state.secret.word.length, 2)
    assert.deepEqual(state.secret.word, p.role === 'spy' ? r.words.odd : r.words.common)
    assert.ok(state.players.every((q) => !('role' in q)))
  }
})

test('Signals stay private across connections, and the pair does not learn of a link before a vote', () => {
  const r = room()
  const [[a, b], [c]] = discuss(r)
  const snapshot = (p) => structuredClone({ ...r.view(p), now: 0 })
  const spectator = r.join('New', 6)
  const before = [b, c, spectator].map(snapshot)
  r.act(a, 'signal', b.id)
  assert.deepEqual([b, c, spectator].map(snapshot), before)
  assert.equal(r.view(spectator).secret, null)
  assert.equal(r.view(a).secret.signal, b.id)
  r.act(b, 'signal', a.id)
  assert.equal(r.phase, 'discuss')
  assert.equal(r.view(a).secret.echo, null)
  assert.equal(r.view(b).secret.echo, null)
  assert.throws(() => r.act(spectator, 'signal', a.id), /invalid/)
  assert.throws(() => r.act(a, 'signal', a.id), /invalid/)
  assert.throws(() => r.act(a, 'signal', spectator.id), /invalid/)
  assert.throws(() => r.act(a, 'signal', '<script>'), /invalid/)
  host(r)
  r.act(a, 'abstain')
  assert.throws(() => r.act(a, 'signal', c.id), /invalid/)
  for (const p of r.alive.filter((q) => !q.vote)) r.act(p, 'abstain')
  assert.equal(r.winner, 'spy')
  assert.equal(r.reason, 'linked')
  assert.equal(r.history[0].skipped, true)
  assert.equal(r.view(c).transmissions, undefined)
  assert.ok(r.view(c).players.every((p) => p.score === 0 && !('points' in p)))
  assert.equal(a.score, 2)
  assert.equal(b.score, 2)
  host(r, 'revealRoles')
  assert.equal(r.view(c).transmissions[0].picks.filter((p) => p.hit).length, 2)
  assert.equal(r.view(c).players.find((p) => p.id === b.id).points, 2)
  host(r, 'reset')
  assert.equal(r.view(a).transmissions, undefined)
  host(r, 'start')
  assert.equal(r.view(a).secret.signal, null)
  assert.equal(r.view(b).secret.echo, null)
  assert.equal(a.score, 2)
})

test('Voting out a spy beats a successful link. Only an accurate civilian trace earns the bonus', () => {
  const r = room(6, { autoReveal: true })
  const [[a, b], [c, d, e]] = discuss(r)
  link(r, [a, b])
  r.act(c, 'signal', a.id)
  r.act(d, 'signal', b.id)
  r.act(e, 'signal', 'pass')
  eliminate(r, a)
  assert.equal(r.winner, 'civil')
  assert.equal(r.reason, 'caught')
  assert.deepEqual([a.points, b.points, c.points, d.points, e.points], [0, 0, 2, 1, 1])
  assert.equal(r.view(e).rolesRevealed, true)
  assert.equal(r.view(a).transmissions.length, 1)
  assert.throws(() => r.act(b, 'signal', a.id), /invalid/)
})

test('Round feedback goes only to that spy, expires on a fresh deal, and is configurable', () => {
  for (const echo of [true, false]) {
    const r = room(5, { echo, rounds: 2 })
    const [[a, b], [c]] = discuss(r)
    r.act(a, 'signal', b.id)
    r.act(b, 'signal', c.id)
    eliminate(r, c)
    assert.equal(r.alive.length, 4)
    assert.equal(r.phase, 'recap', 'Parity is not a win')
    assert.equal(r.view(c).secret.echo, null)
    assert.deepEqual(r.view(a).secret.echo, echo ? { round: 1, name: b.name, hit: true } : null)
    assert.deepEqual(r.view(b).secret.echo, echo ? { round: 1, name: c.name, hit: false } : null)
    discuss(r)
    assert.equal(r.view(a).secret.signal, null)
    assert.throws(() => r.act(c, 'signal', a.id), /invalid/)
    assert.throws(() => r.act(a, 'signal', c.id), /invalid/)
    r.act(b, 'signal', a.id)
    host(r, 'skipVote')
    assert.equal(r.winner, 'civil', 'Signals never carry into the next round')
    assert.equal(r.reason, 'timeout')
    assert.equal(c.points, 1)
    host(r, 'reset')
    host(r, 'start')
    assert.equal(r.view(b).secret.echo, null)
  }
})

test('A tied vote keeps both signals, locks edits in the runoff and resolves once', () => {
  const r = room(6)
  const [spies, [x, y]] = discuss(r)
  link(r, spies)
  for (const q of r.alive) r.act(q, 'ready')
  for (const p of spies) r.act(p, 'vote', x.id)
  for (const p of r.alive.filter((p) => p !== x && p !== y && !p.vote)) r.act(p, 'vote', y.id)
  for (const p of [x, y]) r.act(p, 'abstain')
  assert.equal(r.phase, 'vote')
  assert.ok(r.runoff)
  assert.equal(r.transmissions.length, 0)
  assert.throws(() => r.act(spies[0], 'signal', 'pass'), /invalid/)
  for (const p of r.alive) r.act(p, 'abstain')
  assert.equal(r.winner, 'spy')
  assert.equal(r.transmissions.length, 1)
})

test('An explicit departure clears that target. A missing spy breaks the team, a disconnect does not', () => {
  const r = room(7)
  const [[a, b], [c]] = discuss(r)
  r.act(a, 'signal', c.id)
  r.remove(c)
  assert.equal(r.view(a).secret.signal, null)
  b.socket = null
  assert.equal(r.phase, 'discuss')
  assert.equal(r.view(b).secret.role, 'spy')
  r.remove(b)
  assert.equal(r.winner, 'civil')
  assert.equal(r.reason, 'left')
  assert.equal(r.phase, 'end')
})

test('Forced skip, chat and timed clues honor permissions, and a signal can be revised before voting', () => {
  const r = room(5, { timer: 20 })
  host(r, 'start')
  host(r)
  assert.ok(r.deadline > Date.now())
  assert.throws(() => r.act(r.alive[0], 'signal', 'pass'), /invalid/)
  r.deadline = Date.now() - 1
  assert.equal(r.timeout(), true)
  assert.equal(r.clues[0].kind, 'skip')
  while (r.phase === 'clues') host(r)
  const spies = r.alive.filter((p) => p.role === 'spy')
  r.act(spies[0], 'signal', 'pass')
  link(r, spies)
  const guest = r.alive.find((p) => p.id !== r.host)
  assert.throws(() => r.act(guest, 'skipVote', 'discuss'), /host/)
  assert.throws(() => r.act(guest, 'settings', r.options), /host/)
  r.act(guest, 'chat', 'Hello!')
  assert.equal(r.chat.length, 1)
  host(r, 'skipVote')
  assert.equal(r.winner, 'spy')
  assert.equal(r.history[0].skipped, true)
})

test('Departures reopen ballots without restoring spent signals', () => {
  const r = room(7)
  const [[a, b], [c, d, e, f, g]] = discuss(r)
  link(r, [a, b])
  host(r)
  r.act(a, 'vote', c.id)
  r.remove(c)
  assert.equal(r.view(a).secret.vote, null)
  assert.equal(r.view(a).secret.signalLocked, true)
  assert.throws(() => r.act(a, 'signal', e.id), /invalid/)
  r.act(b, 'signal', a.id)
  for (const p of [a, b, d]) r.act(p, 'vote', f.id)
  for (const p of [e, f, g]) r.act(p, 'vote', d.id)
  assert.ok(r.runoff)
  r.remove(f)
  assert.equal(r.runoff, null)
  for (const p of r.alive) assert.throws(() => r.act(p, 'signal', 'pass'), /invalid/)
  host(r, 'skipVote', 'vote')
  assert.equal(r.winner, 'spy')
})

const all = { relay: true, scout: true, jammer: true, analyst: true }
const people = (g) => Object.fromEntries(g.alive.map((p) => [p.special || 'civil', p]))
const power = (g, p, ...others) =>
  g.act(p, 'doublePower', { role: p.special, targets: others.map((q) => q.id) })

test('Specialists use existing seats, respect saved preferences, and stay private until reveal', () => {
  for (const size of [5, 20]) {
    const g = room(size, { ...all, reveal: true })
    discuss(g)
    const { relay, scout, analyst, jammer, civil } = people(g)
    assert.deepEqual(
      [relay.role, scout.role, analyst.role, jammer.role, civil.role],
      ['spy', 'spy', 'civil', 'civil', 'civil'],
    )
    assert.equal(g.alive.filter((p) => p.special).length, 4)
    const watching = g.view(civil)
    assert.equal(watching.secret.special, undefined)
    assert.ok(watching.players.every((p) => !p.role && !p.special))
    assert.equal(g.view(scout).secret.special, 'scout')
    eliminate(g, relay)
    assert.equal(g.view(civil).history[0].role, 'relay')
    assert.equal(g.view(civil).players.find((p) => p.id === scout.id).role, undefined)
    host(g, 'revealRoles')
    assert.equal(g.view(civil).players.find((p) => p.id === scout.id).role, 'scout')
    host(g, 'reset')
    host(g, 'settings', { ...g.options, relay: 'true', jammer: 1, scout: false, analyst: null })
    discuss(g)
    assert.ok(g.alive.every((p) => !g.view(p).secret.special && !g.view(p).secret.ability))
  }
})

test('Scout and Analyst cannot be probed, observed, repeated, or used after locking a vote', () => {
  const g = room(6, all)
  host(g, 'start')
  const { relay, scout, analyst, jammer, civil } = people(g)
  assert.throws(() => power(g, scout), /invalid/)
  discuss(g)
  const spectator = g.join('Spectator', 0)
  const snapshot = () => structuredClone({ ...g.view(spectator), now: 0 })
  const before = snapshot()
  assert.throws(() => power(g, civil), /invalid/)
  assert.throws(() => power(g, analyst, analyst, civil), /invalid/)
  assert.throws(() => power(g, analyst, spectator, relay), /invalid/)
  assert.throws(() => power(g, analyst, relay, relay), /invalid/)
  assert.throws(() => power(g, analyst, civil), /invalid/)
  assert.throws(() => power(g, scout, relay), /invalid/)
  assert.throws(
    () => g.act(scout, 'doublePower', { role: 'analyst', targets: [relay.id, civil.id] }),
    /invalid/,
  )
  power(g, analyst, relay, scout)
  power(g, scout)
  assert.equal(g.view(analyst).secret.ability.same, true)
  const name = g.view(scout).secret.ability.names[0]
  assert.equal(g.players.find((q) => q.name === name).role, 'civil')
  assert.deepEqual(snapshot(), before)
  assert.throws(() => power(g, scout), /invalid/)
  host(g)
  g.act(jammer, 'vote', civil.id)
  g.remove(civil)
  assert.throws(() => power(g, jammer, relay), /invalid/)
  host(g, 'skipVote')
  discuss(g)
  assert.throws(() => power(g, analyst, relay, jammer), /invalid/)
  assert.throws(() => power(g, scout), /invalid/)
  host(g, 'reset')
  discuss(g)
  assert.ok(g.alive.every((p) => !g.view(p).secret.ability))
})

test('Relay backup alone links to a partner. Voting that spy out still wins for civilians', () => {
  for (const caught of [true, false]) {
    const g = room(5, { ...all, autoReveal: true })
    discuss(g)
    const { relay, scout, civil, jammer } = people(g)
    assert.throws(() => power(g, relay, scout), /invalid/)
    g.act(relay, 'signal', civil.id)
    assert.throws(() => power(g, relay, civil), /invalid/)
    power(g, relay, scout)
    assert.throws(() => g.act(relay, 'signal', scout.id), /invalid/)
    assert.throws(() => power(g, relay, jammer), /invalid/)
    g.act(relay, 'signal', 'pass')
    g.act(scout, 'signal', relay.id)
    power(g, jammer, civil)
    eliminate(g, caught ? relay : civil)
    assert.equal(g.winner, caught ? 'civil' : 'spy')
    const pick = g.view(civil).transmissions[0].picks.find((row) => row.name === relay.name)
    assert.deepEqual(pick, {
      name: relay.name,
      target: null,
      backup: scout.name,
      backupHit: true,
      hit: true,
    })
  }
})

test('Jammer stops primary and backup for one round without leaking a partner through feedback', () => {
  for (const echo of [true, false]) {
    const g = room(5, { ...all, echo })
    discuss(g)
    const { relay, scout, civil, jammer, analyst } = people(g)
    link(g, [relay, scout])
    power(g, relay, civil)
    power(g, analyst, civil, scout)
    assert.equal(g.view(analyst).secret.ability.same, false)
    const before = structuredClone({ ...g.view(relay), now: 0 })
    power(g, jammer, relay)
    assert.deepEqual({ ...g.view(relay), now: 0 }, before)
    eliminate(g, jammer)
    assert.equal(g.phase, 'recap')
    assert.deepEqual(g.view(relay).secret.echo, echo ? { round: 1, blocked: true } : null)
    assert.equal(g.view(relay).transmissions, undefined)
    discuss(g)
    link(g, [relay, scout])
    host(g, 'skipVote')
    assert.equal(g.winner, 'spy')
    host(g, 'revealRoles')
    const rows = g.view(scout).transmissions
    assert.ok(rows[0].picks.find((q) => q.name === relay.name).blocked)
    assert.ok(rows[1].picks.every((q) => q.hit && !q.blocked && !q.backup))
  }
})

test('A departed backup target frees the ability but a lost connection never cancels it', () => {
  const g = room(6, all)
  discuss(g)
  const { relay, scout, civil, jammer } = people(g)
  g.act(relay, 'signal', jammer.id)
  power(g, relay, civil)
  civil.socket = null
  assert.equal(g.view(relay).secret.ability.target, civil.id)
  g.remove(civil)
  assert.equal(g.view(relay).secret.ability, null)
  power(g, relay, scout)
  g.act(scout, 'signal', relay.id)
  host(g, 'skipVote')
  assert.equal(g.winner, 'spy')
})

const fullLineup = { ...all, tracker: true, warden: true }
test('Each combination of six roles uses existing seats and respects the saved minimum', () => {
  for (let mask = 0; mask < 64; mask++) {
    const keys = Object.keys(fullLineup)
    const options = Object.fromEntries(keys.map((key, index) => [key, !!(mask & (1 << index))]))
    const need = options.jammer && options.analyst && options.tracker && options.warden ? 6 : 5
    const g = room(5, options)
    assert.equal(g.minimum(), need)
    if (need === 6) {
      assert.throws(() => host(g, 'start'), /few/)
      assert.equal(g.phase, 'lobby')
      g.join('Sixth', 3).socket = {}
    }
    host(g, 'start')
    assert.equal(g.alive.filter((p) => p.role === 'spy').length, 2)
    for (const key of keys) {
      const matching = g.alive.filter((p) => p.special === key)
      assert.equal(matching.length, Number(options[key]))
      if (matching.length)
        assert.equal(matching[0].role, ['relay', 'scout'].includes(key) ? 'spy' : 'civil')
    }
  }
})

test('Tracker counts backup signals after voting, excludes jammed senders and never exposes names', () => {
  for (const jam of [true, false]) {
    const g = room(6, fullLineup)
    discuss(g)
    const { tracker, relay, scout, jammer, warden } = people(g)
    const before = structuredClone({ ...g.view(warden), now: 0 })
    assert.throws(() => power(g, tracker, tracker), /invalid/)
    power(g, tracker, warden)
    assert.deepEqual({ ...g.view(warden), now: 0 }, before)
    assert.throws(() => power(g, tracker, scout), /invalid/)
    g.act(relay, 'signal', jammer.id)
    power(g, relay, warden)
    g.act(scout, 'signal', warden.id)
    g.act(jammer, 'signal', warden.id)
    if (jam) power(g, jammer, relay)
    assert.equal(g.view(tracker).secret.ability.arrivals, undefined)
    host(g, 'skipVote')
    assert.deepEqual(g.view(tracker).secret.ability, {
      round: 1,
      target: warden.id,
      names: [warden.name],
      arrivals: jam ? 1 : 2,
    })
    assert.equal(g.view(warden).transmissions, undefined)
    discuss(g)
    assert.throws(() => power(g, tracker, scout), /invalid/)
    host(g, 'skipVote')
    assert.equal(g.view(tracker).secret.ability.arrivals, jam ? 1 : 2)
  }
})

test('Warden saves a civilian in a runoff without announcing the protector, and expires next round', () => {
  const g = room(6, fullLineup)
  discuss(g)
  const { tracker, relay, scout, jammer, warden, analyst } = people(g)
  const before = structuredClone({ ...g.view(tracker), now: 0 })
  assert.throws(() => power(g, warden, warden), /invalid/)
  power(g, warden, tracker)
  assert.deepEqual({ ...g.view(tracker), now: 0 }, before)
  power(g, tracker, warden)
  host(g)
  for (const p of [warden, analyst, scout]) g.act(p, 'vote', tracker.id)
  for (const p of [tracker, relay, jammer]) g.act(p, 'vote', warden.id)
  assert.ok(g.runoff)
  assert.equal(g.view(warden).secret.ability.saved, undefined)
  assert.equal(g.view(tracker).secret.ability.arrivals, undefined)
  eliminate(g, tracker)
  assert.equal(g.history[0].savedName, tracker.name)
  assert.ok(!g.history[0].role && tracker.alive)
  assert.equal(g.view(warden).secret.ability.saved, true)
  assert.equal(g.view(tracker).secret.ability.arrivals, 0)
  discuss(g)
  assert.throws(() => power(g, warden, tracker), /invalid/)
  eliminate(g, tracker)
  assert.equal(tracker.alive, false)
  assert.equal(g.view(warden).secret.ability.saved, true)
})

test('A shield never saves a spy, changes a successful link, or reveals a target before tally', () => {
  for (const protectSpy of [true, false]) {
    const g = room(6, fullLineup)
    discuss(g)
    const { tracker, relay, scout, warden } = people(g)
    const target = protectSpy ? scout : tracker
    link(g, [relay, scout])
    power(g, warden, target)
    power(g, tracker, relay)
    assert.equal(g.view(warden).secret.ability.saved, undefined)
    eliminate(g, target)
    assert.equal(g.winner, protectSpy ? 'civil' : 'spy')
    assert.equal(g.view(warden).secret.ability.saved, !protectSpy)
    assert.equal(g.view(tracker).secret.ability.arrivals, 1)
    assert.equal(g.view(warden).rolesRevealed, false)
    assert.equal(g.view(scout).transmissions, undefined)
    host(g, 'revealRoles')
    assert.equal(g.view(scout).players.find((p) => p.id === warden.id).role, 'warden')
    assert.ok(g.view(scout).players.every((p) => !p.ability))
  }
})
