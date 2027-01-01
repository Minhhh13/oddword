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
