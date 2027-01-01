import test from 'node:test'
import assert from 'node:assert/strict'
import { NightRoom } from '../night.js'

const manor = 'midnight-manor'
const village = 'werewolf'

function join(room, name) {
  const p = room.join(name, 5)
  p.socket = true
  return p
}
function lobby(mode, size, options = {}) {
  const room = new NightRoom('ABCDE', mode)
  for (let i = 0; i < size; i++) join(room, 'Player ' + i)
  host(room, 'settings', { ...room.options, ...options })
  return room
}
function host(room, action = 'advance', data = room.phase) {
  return room.act(room.player(room.host), action, data)
}
function game(mode, size, options) {
  const room = lobby(mode, size, options)
  host(room, 'start')
  ready(room)
  assert.equal(room.phase, 'night')
  return room
}
function role(room, name) {
  const p = room.alive.find((p) => p.role === name)
  assert.ok(p, 'Missing ' + name)
  return p
}
function ready(room) {
  for (const p of room.alive) room.act(p, 'ready')
}
function sleep(room) {
  for (const p of room.alive.filter((q) => !q.target)) room.act(p, 'night', 'skip')
}
function voteOut(room, p) {
  ready(room)
  for (const q of room.alive) {
    if (q === p) room.act(q, 'abstain')
    else room.act(q, 'vote', p.id)
  }
}
function expire(room) {
  room.deadline = Date.now() - 1
  assert.equal(room.timeout(), true)
}

test('Only validated night modes and host settings apply; rejected starts never deal roles', () => {
  for (const name of ['oddword', 'constructor', '__proto__', [], null]) {
    assert.throws(() => new NightRoom('ABCDE', name), /invalid/)
  }
  const room = lobby(manor, 4)
  const owner = room.players[0],
    guest = room.players[1]
  for (const invalid of [
    { enemies: -1 },
    { enemies: 1.5 },
    { enemies: 7 },
    { nightTimer: 0 },
    { dayTimer: -30 },
    { extra: 'yes' },
    { guard: 0 },
    { autoReveal: null },
  ])
    assert.throws(() => host(room, 'settings', { ...room.options, ...invalid }), /invalid/)
  room.applyDefaults({ spies: 1 })
  assert.equal(room.options.guard, true)
  for (const action of [
    'start',
    'reset',
    'settings',
    'clear',
    'skipVote',
    'advance',
    'transfer',
    'revealRoles',
  ])
    assert.throws(() => room.act(guest, action), /host/)
  room.act(guest, 'profile', { name: 'Hoa', avatar: 10 })
  assert.equal(guest.name, 'Hoa')
  guest.socket = null
  assert.throws(() => host(room, 'start'), /few/)
  guest.socket = true
  host(room, 'settings', { ...room.options, enemies: 2 })
  assert.throws(() => host(room, 'start'), /balance/)
  assert.equal(room.phase, 'lobby')
  assert.equal(room.game, 0)
  assert.equal(room.view(owner).secret, undefined)
  host(room, 'transfer', guest.id)
  assert.equal(room.host, guest.id)
})

for (const [mode, enemy, investigator, guard, extra, ordinary] of [
  [manor, 'murderer', 'detective', 'doctor', 'witness', 'civil'],
  [village, 'wolf', 'seer', 'protector', 'hunter', 'villager'],
]) {
  test(mode + ' deals only to online players for every room size, with or without specials', () => {
    for (let size = 4; size <= 20; size++) {
      const r = lobby(mode, size, { extra: true })
      if (size < 20) join(r, 'Offline').socket = null
      host(r, 'start')
      const enemies = Math.floor(size / 4)
      assert.equal(r.alive.length, size)
      assert.equal(r.alive.filter((p) => p.role === enemy).length, enemies)
      assert.equal(r.alive.filter((p) => p.role === ordinary).length, size - enemies - 3)
      for (const key of [investigator, guard, extra]) role(r, key)
      for (const p of r.players) {
        const s = r.view(p)
        assert.equal(s.mode, mode)
        assert.equal(s.muted, true)
        assert.equal(s.phase, 'reveal')
        assert.equal(s.secret?.role ?? null, p.role)
        assert.equal(s.players.find((q) => q.id === p.id).watch, !p.socket)
        assert.ok(s.players.every((q) => !('role' in q) && !('token' in q)))
      }
    }
    const plain = game(mode, 7, { enemies: 3, investigator: false, guard: false })
    assert.equal(plain.alive.filter((p) => p.role === ordinary).length, 4)
  })

  test(mode + ' preserves secrecy until dawn, even for the host, and denies off-role actions', () => {
    const r = game(mode, 8)
    const [a, b] = r.alive.filter((p) => p.role === enemy)
    const inspector = role(r, investigator)
    const regular = role(r, ordinary)
    const watcher = join(r, 'Watcher')
    assert.equal(r.view(watcher).secret, null)
    const publicState = () => ({ ...r.view(watcher), now: 0 })
    const initial = structuredClone(publicState())
    for (const act of ['chat', 'ready', 'scan', 'protect', 'vote', 'abstain', 'signal', 'guess', 'clue'])
      assert.throws(() => r.act(a, act, regular.id))
    assert.throws(() => r.act(watcher, 'night', 'skip'), /invalid/)
    for (const invalid of [a.id, b.id, watcher.id, 'nobody', { id: regular.id }])
      assert.throws(() => r.act(a, 'night', invalid), /invalid/)
    r.act(a, 'night', regular.id)
    assert.throws(() => r.act(a, 'night', 'skip'), /invalid/)
    assert.deepEqual(new Set(r.nightRecipients(a)), new Set([a, b]))
    assert.deepEqual(r.view(b).secret.allies, [{ name: a.name, id: a.id, target: regular.id }])
    assert.deepEqual(r.view(regular).secret.allies, [])
    r.act(inspector, 'night', a.id)
    assert.deepEqual(r.nightRecipients(inspector), [inspector])
    assert.deepEqual(publicState(), initial)
    assert.deepEqual(r.view(inspector).secret.reports, [])
    sleep(r)
    assert.equal(r.phase, 'discuss')
    assert.equal(r.muted, false)
    assert.equal(r.history[0].id, regular.id)
    assert.equal(r.history[0].role, null)
    assert.equal(r.view(inspector).secret.target, null)
    const report = r.view(inspector).secret.reports[0]
    if (mode === manor) assert.equal(report.evil, true)
    else assert.equal(report.role, 'wolf')
    assert.deepEqual(r.nightRecipients(inspector), r.online)
    assert.throws(() => r.act(regular, 'chat', 'Reveal'), /spectate/)
    assert.throws(() => r.act(watcher, 'chat', 'Reveal'), /spectate/)
    r.act(a, 'chat', 'Hello')
    assert.equal(r.chat.length, 1)
  })

  test(mode + ' parity, votes, dead teammates, hidden scores, reset, and spectators', () => {
    const r = game(mode, 4)
    const attacker = role(r, enemy)
    const victim = role(r, ordinary)
    const watcher = join(r, 'Late')
    r.act(attacker, 'night', victim.id)
    sleep(r)
    assert.equal(r.alive.length, 3)
    voteOut(r, attacker)
    assert.equal(r.phase, 'end')
    assert.equal(r.winner, 'good')
    assert.equal(victim.score, 1)
    assert.equal(watcher.score, 0)
    assert.ok(r.view(watcher).players.every((q) => q.score === 0 && !('role' in q)))
    host(r, 'revealRoles')
    assert.ok(r.view(watcher).players.every((q) => 'role' in q))
    assert.equal(r.view(watcher).players.find((q) => q.id === victim.id).score, 1)
    host(r, 'reset')
    assert.ok(r.players.every((q) => !q.role && !q.target && !q.reports.length))
    assert.equal(r.phase, 'lobby')
    assert.equal(victim.score, 1)
    host(r, 'clear')
    host(r, 'start')
    assert.equal(r.alive.length, 5)
    assert.equal(r.game, 2)
    assert.ok(r.players.every((q) => !q.score))

    const loss = game(mode, 4, { autoReveal: true, reveal: true })
    const bad = role(loss, enemy)
    loss.act(bad, 'night', role(loss, ordinary).id)
    sleep(loss)
    voteOut(loss, role(loss, guard))
    assert.equal(loss.winner, 'evil')
    assert.equal(loss.history[1].role, guard)
    assert.equal(loss.view(bad).rolesRevealed, true)
    assert.equal(bad.points, 1)
  })
}

test('Doctor can save self once; witness only sees real visitors, not private predictions', () => {
  const r = game(manor, 7, { extra: true })
  const bad = role(r, 'murderer'),
    doctor = role(r, 'doctor')
  const observer = role(r, 'witness'),
    inspector = role(r, 'detective'),
    regular = role(r, 'civil')
  for (const p of [bad, doctor, inspector, observer, regular]) r.act(p, 'night', doctor.id)
  sleep(r)
  assert.deepEqual(r.history, [{ type: 'night', round: 1, totals: [] }])
  assert.deepEqual(
    new Set(observer.reports[0].visitors),
    new Set([bad.name, doctor.name, inspector.name]),
  )
  assert.equal(doctor.reports[0].success, true)
  assert.equal(inspector.reports[0].evil, false)
  assert.equal(regular.reports[0].success, false)
  assert.equal(bad.reports[0].success, false)
  host(r, 'skipVote')
  host(r)
  assert.throws(() => r.act(doctor, 'night', doctor.id), /invalid/)
  r.act(doctor, 'night', observer.id)
  r.act(regular, 'night', inspector.id)
  r.act(bad, 'night', inspector.id)
  sleep(r)
  assert.equal(regular.reports[1].success, true)
  host(r, 'skipVote')
  host(r)
  assert.equal(r.stalemate, 0)
  assert.ok(!r.view(doctor).secret.targets.includes(observer.id))
  assert.throws(() => r.act(doctor, 'night', doctor.id), /invalid/)
  assert.throws(() => r.act(doctor, 'night', observer.id), /invalid/)
})

test('Pack plurality takes one victim; coordinated attack on a protected villager takes none', () => {
  const r = game(village, 12)
  const [a, b, c] = r.alive.filter((q) => q.role === 'wolf')
  const first = role(r, 'villager'),
    second = role(r, 'seer'),
    shield = role(r, 'protector')
  assert.throws(() => r.act(shield, 'night', shield.id), /invalid/)
  for (const [p, target] of [
    [a, first],
    [b, second],
    [c, first],
    [shield, first],
  ])
    r.act(p, 'night', target.id)
  sleep(r)
  assert.equal(r.alive.length, 12)
  assert.equal(a.reports[0].success, false)
  assert.equal(b.reports[0].name, first.name)
  assert.equal(shield.reports[0].success, true)
  host(r, 'skipVote')
  host(r)
  assert.throws(() => r.act(shield, 'night', first.id), /invalid/)
  r.act(a, 'night', first.id)
  r.act(b, 'night', second.id)
  sleep(r)
  assert.equal(r.alive.length, 11)
  assert.ok([first, second].some((p) => !p.alive))
})

test('Hunter mark resolves before parity at dawn or the vote, and expires the following night', () => {
  for (const atNight of [true, false]) {
    const r = game(village, 4, { extra: true, reveal: true })
    const hunter = role(r, 'hunter'),
      wolf = role(r, 'wolf')
    r.act(hunter, 'night', wolf.id)
    r.act(wolf, 'night', atNight ? hunter.id : role(r, 'seer').id)
    sleep(r)
    if (!atNight) voteOut(r, hunter)
    assert.equal(r.winner, 'good')
    assert.equal(r.history.at(-1).shot.role, 'wolf')
    assert.equal(hunter.points, 1)
  }
  const r = game(village, 6, { extra: true })
  const hunter = role(r, 'hunter'),
    wolf = role(r, 'wolf')
  r.act(hunter, 'night', wolf.id)
  sleep(r)
  host(r, 'skipVote')
  host(r)
  r.act(wolf, 'night', hunter.id)
  sleep(r)
  assert.equal(wolf.alive, true)
  assert.equal(r.history.at(-1).shot, undefined)
})

test('Abstention competes with each suspect, runoff ties spare everyone, three quiet rounds draw', () => {
  const r = game(village, 4)
  const [a, b, c, d] = r.alive
  sleep(r)
  ready(r)
  const tie = () => {
    r.act(a, 'abstain')
    r.act(b, 'vote', a.id)
    r.act(c, 'vote', a.id)
    r.act(d, 'abstain')
  }
  tie()
  assert.deepEqual(r.runoff, [a.id])
  assert.throws(() => r.act(b, 'vote', c.id), /invalid/)
  tie()
  assert.equal(r.phase, 'recap')
  assert.equal(r.history.at(-1).tie, true)
  host(r)
  sleep(r)
  ready(r)
  r.act(a, 'vote', b.id)
  r.act(b, 'vote', c.id)
  r.act(c, 'abstain')
  r.act(d, 'abstain')
  assert.equal(r.history.at(-1).skipped, true)
  assert.equal(r.stalemate, 2)
  host(r)
  sleep(r)
  ready(r)
  r.act(a, 'vote', b.id)
  host(r, 'skipVote')
  assert.deepEqual(r.history.at(-1).totals, [])
  assert.equal(r.winner, 'draw')
  assert.ok(r.players.every((p) => !p.score))
})

test('Disconnections retain seats through timed phases; no target is fabricated at timeout', () => {
  const r = lobby(manor, 5, { dayTimer: 90 })
  host(r, 'start')
  assert.throws(() => host(r, 'advance', 'night'), /invalid/)
  assert.equal(r.timeout(), false)
  expire(r)
  assert.equal(r.phase, 'night')
  const bad = role(r, 'murderer')
  bad.socket = null
  expire(r)
  assert.equal(r.phase, 'discuss')
  assert.equal(r.alive.length, 5)
  expire(r)
  assert.equal(r.phase, 'vote')
  expire(r)
  assert.equal(r.phase, 'recap')
  expire(r)
  assert.equal(r.phase, 'night')
  bad.socket = true
  assert.equal(r.view(bad).secret.role, 'murderer')
  assert.equal(r.round, 2)
})

test('Leaving removes stale private targets, ballots and host rights; last enemy leaving awards town', () => {
  const r = game(manor, 7)
  const bad = role(r, 'murderer')
  const [former, next] = r.alive.filter((p) => p.role === 'civil')
  host(r, 'transfer', former.id)
  r.act(bad, 'night', former.id)
  r.remove(former)
  assert.notEqual(r.host, former.id)
  assert.throws(() => r.act(former, 'night', 'skip'), /invalid/)
  assert.equal(r.view(bad).secret.target, null)
  sleep(r)
  ready(r)
  r.act(bad, 'vote', next.id)
  r.remove(next)
  assert.equal(bad.vote, null)
  r.remove(bad)
  assert.equal(r.winner, 'good')
})
