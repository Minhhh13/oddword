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

const expanded = {
  alpha: true,
  cub: true,
  witch: true,
  elder: true,
  fool: true,
  tracker: true,
  twins: true,
  ranger: true,
  medium: true,
  drunk: true,
  mayor: true,
  blacksmith: true,
}
const night = (r, p, target) => r.act(p, 'night', target.id)
function nextNight(r) {
  if (r.phase === 'discuss') host(r, 'skipVote')
  assert.equal(r.phase, 'recap')
  host(r)
  assert.equal(r.phase, 'night')
}

test('Wolf role options restore old presets, enforce capacity and stay out of the Manor', () => {
  const original = lobby(manor, 4).options
  const r = lobby(village, 20, { ...expanded, extra: true })
  for (const key of Object.keys(expanded)) {
    assert.throws(() => host(r, 'settings', { ...r.options, [key]: 1 }), /invalid/)
    assert.equal(original[key], undefined)
  }
  const old = lobby(village, 5, { ...expanded })
  old.applyDefaults(original)
  for (const key of Object.keys(expanded)) assert.equal(old.options[key], false)
  const other = game(manor, 7, expanded)
  assert.deepEqual(other.options, original)
  assert.ok(other.alive.every((p) => !expanded[p.role]))
  const impossible = [
    lobby(village, 5, { alpha: true, cub: true, enemies: 1 }),
    lobby(village, 4, { alpha: true, cub: true }),
    lobby(village, 4, { twins: true }),
    lobby(village, 17, { ...expanded, extra: true }),
  ]
  for (const x of impossible) {
    assert.throws(() => host(x, 'start'), /balance/)
    assert.equal(x.phase, 'lobby')
    assert.equal(x.game, 0)
    assert.ok(x.players.every((p) => !p.role && !p.alive))
  }
  host(r, 'start')
  const counts = (name) => r.alive.filter((p) => p.role === name).length
  for (const key of Object.keys(expanded)) assert.equal(counts(key), key === 'twins' ? 2 : 1)
  assert.equal(counts('wolf'), 3)
  assert.equal(counts('villager'), 1)
  assert.equal(counts('hunter'), 1)
  const small = game(village, 5, { alpha: true, cub: true })
  assert.equal(small.alive.filter((p) => small.secret(p).team === 'evil').length, 2)
})

test('Named wolves replace ordinary wolves, share the hunt privately and score as a pack', () => {
  const r = game(village, 8, { alpha: true, cub: true })
  const alpha = role(r, 'alpha'),
    cub = role(r, 'cub'),
    town = role(r, 'villager')
  const viewer = join(r, 'Viewer')
  const publicView = () => ({ ...r.view(viewer), now: 0 })
  const before = structuredClone(publicView())
  assert.deepEqual(r.view(alpha).secret.allies, [{ id: cub.id, name: cub.name, target: null }])
  assert.throws(() => night(r, alpha, cub), /invalid/)
  assert.throws(() => night(r, cub, alpha), /invalid/)
  night(r, cub, town)
  assert.deepEqual(new Set(r.nightRecipients(cub)), new Set([alpha, cub]))
  assert.equal(r.view(alpha).secret.allies[0].target, town.id)
  assert.deepEqual(publicView(), before)
  sleep(r)
  assert.equal(town.alive, false)
  assert.equal(cub.reports[0].success, true)
  assert.equal(alpha.reports[0].name, town.name)
  while (r.active) {
    voteOut(
      r,
      r.alive.find((p) => r.secret(p).team === 'good'),
    )
    if (r.active) {
      nextNight(r)
      sleep(r)
    }
  }
  assert.equal(r.winner, 'evil')
  assert.equal(alpha.score, 1)
  assert.equal(cub.score, 1)
  assert.ok(r.view(viewer).players.every((p) => !p.score && !p.role))
  host(r, 'revealRoles')
  assert.ok(
    r
      .view(viewer)
      .players.filter((p) => p.score)
      .every((p) => ['alpha', 'cub'].includes(p.role)),
  )
})

test('Alpha decides a tied attack but cannot override a majority or break a tie while passing', () => {
  const r = game(village, 12, { alpha: true })
  const a = role(r, 'alpha'),
    [b, c] = r.alive.filter((p) => p.role === 'wolf')
  const [first, second, third] = r.alive.filter((p) => p.role === 'villager')
  night(r, a, first)
  night(r, b, second)
  sleep(r)
  assert.equal(first.alive, false)
  nextNight(r)
  night(r, a, third)
  night(r, b, second)
  night(r, c, second)
  sleep(r)
  assert.equal(second.alive, false)
  assert.equal(third.alive, true)
  nextNight(r)
  const seer = role(r, 'seer')
  night(r, b, seer)
  night(r, c, third)
  sleep(r)
  assert.equal([seer, third].filter((p) => !p.alive).length, 1)
})

test('Cub death empowers only the next hunt; the Protector remains effective afterward', () => {
  const r = game(village, 10, { cub: true })
  const cub = role(r, 'cub'),
    wolf = role(r, 'wolf'),
    shield = role(r, 'protector')
  const [q, p] = r.alive.filter((p) => p.role === 'villager')
  sleep(r)
  voteOut(r, cub)
  assert.equal(r.history.at(-1).role, null)
  nextNight(r)
  for (const player of r.players) assert.equal(r.view(player).secret.empowered, player === wolf)
  night(r, wolf, q)
  night(r, shield, q)
  sleep(r)
  assert.equal(q.alive, false)
  assert.equal(shield.reports[0].success, false)
  nextNight(r)
  assert.equal(r.view(wolf).secret.empowered, false)
  night(r, wolf, p)
  night(r, shield, p)
  sleep(r)
  assert.equal(p.alive, true)
  assert.equal(shield.reports[1].success, true)
})

test('Wards stack behind the Protector and ahead of the Elder’s single natural defence', () => {
  const r = game(village, 10, { elder: true, blacksmith: true })
  const wolf = role(r, 'wolf'),
    smith = role(r, 'blacksmith'),
    elder = role(r, 'elder'),
    guard = role(r, 'protector')
  night(r, smith, elder)
  night(r, guard, elder)
  night(r, wolf, elder)
  sleep(r)
  assert.equal(r.secret(smith).spent, true)
  assert.equal(r.secret(elder).spent, false)
  assert.equal(smith.reports[0].kind, 'blacksmith')
  assert.ok(!('ward' in r.secret(elder)))
  assert.ok(r.view(guard).players.every((q) => !('ward' in q) && !('spent' in q)))
  voteOut(r, role(r, 'villager'))
  nextNight(r)
  night(r, wolf, elder)
  night(r, smith, elder)
  sleep(r)
  assert.equal(r.secret(elder).spent, false)
  assert.equal(smith.reports[1].kind, 'villager')
  assert.equal(smith.reports[1].success, false)
  nextNight(r)
  night(r, wolf, elder)
  sleep(r)
  assert.ok(elder.alive && r.secret(elder).spent)
  nextNight(r)
  night(r, wolf, elder)
  sleep(r)
  assert.equal(elder.alive, false)
  host(r, 'reset')
  assert.ok(r.players.every((q) => !q.spent && !q.ward && !q.reports.length && !q.role))
})

test('The Witch acts through protection and death, but cannot use a second potion', () => {
  const r = game(village, 10, { witch: true, elder: true })
  const witch = role(r, 'witch'),
    guard = role(r, 'protector'),
    elder = role(r, 'elder')
  assert.throws(() => night(r, witch, witch), /invalid/)
  sleep(r)
  assert.equal(r.secret(witch).spent, false)
  nextNight(r)
  night(r, witch, elder)
  night(r, guard, elder)
  sleep(r)
  assert.equal(elder.alive, false)
  assert.equal(witch.reports[0].kind, 'witch')
  assert.equal(r.secret(witch).spent, true)
  nextNight(r)
  night(r, witch, guard)
  sleep(r)
  assert.equal(guard.alive, true)
  assert.equal(witch.reports[1].kind, 'villager')
  const duel = game(village, 4, { witch: true })
  const attacker = role(duel, 'wolf'),
    caster = role(duel, 'witch')
  night(duel, caster, attacker)
  night(duel, attacker, caster)
  sleep(duel)
  assert.equal(duel.winner, 'good')
  assert.equal(caster.points, 1)
  assert.equal(duel.history[0].role, null)
  assert.equal(duel.history[0].second.role, null)
})

test('Simultaneous poison, attack and Hunter shot count each death once before parity', () => {
  for (const same of [true, false]) {
    const r = game(village, 8, { extra: true, witch: true, reveal: true })
    const witch = role(r, 'witch'),
      hunter = role(r, 'hunter'),
      [a, b] = r.alive.filter((p) => p.role === 'wolf')
    night(r, witch, same ? hunter : b)
    night(r, a, hunter)
    night(r, hunter, a)
    sleep(r)
    const event = r.history[0]
    assert.equal(event.shot.id, a.id)
    assert.equal(event.shot.role, 'wolf')
    assert.equal(r.alive.length, same ? 6 : 5)
    if (same) assert.equal(event.second, undefined)
    else {
      assert.deepEqual(new Set([event.id, event.second.id]), new Set([hunter.id, b.id]))
      assert.equal(r.winner, 'good')
    }
  }
})

test('Tracker and Ranger see real visits, final pack decisions and no passive predictions', () => {
  const r = game(village, 12, {
    alpha: true,
    ranger: true,
    tracker: true,
    blacksmith: true,
    extra: true,
  })
  const [a, b] = r.alive.filter((p) => p.role === 'wolf'),
    alpha = role(r, 'alpha')
  const ranger = role(r, 'ranger'),
    tracker = role(r, 'tracker'),
    hunter = role(r, 'hunter')
  const smith = role(r, 'blacksmith'),
    q = role(r, 'villager')
  for (const p of [ranger, alpha, smith, hunter, q]) night(r, p, tracker)
  night(r, a, q)
  night(r, tracker, a)
  sleep(r)
  assert.deepEqual(tracker.reports[0].visitors, [tracker.name])
  assert.deepEqual(
    new Set(ranger.reports[0].visitors),
    new Set([alpha.name, a.name, smith.name, hunter.name]),
  )
  assert.equal(b.reports[0].name, tracker.name)
  nextNight(r)
  night(r, tracker, smith)
  night(r, ranger, q)
  night(r, smith, q)
  sleep(r)
  assert.deepEqual(tracker.reports[1].visitors, [])
  assert.deepEqual(ranger.reports[1].visitors, [])
})

test('Only the Seer is misled by the Drunk; Medium can read dead roles but never watch-only seats', () => {
  const r = game(village, 9, { drunk: true, medium: true, alpha: true })
  const medium = role(r, 'medium'),
    drunk = role(r, 'drunk'),
    seer = role(r, 'seer'),
    alpha = role(r, 'alpha')
  const observer = join(r, 'Guest')
  assert.deepEqual(r.secret(medium).targets, [])
  assert.throws(() => night(r, medium, drunk))
  night(r, seer, drunk)
  night(r, alpha, drunk)
  sleep(r)
  assert.equal(seer.reports[0].role, 'wolf')
  assert.equal(r.secret(drunk).team, 'good')
  assert.equal(r.history[0].role, null)
  nextNight(r)
  assert.deepEqual(r.secret(medium).targets, [drunk.id])
  assert.throws(() => night(r, medium, observer), /invalid/)
  night(r, medium, drunk)
  night(r, seer, alpha)
  assert.deepEqual(r.secret(medium).reports, [])
  sleep(r)
  assert.equal(medium.reports[0].role, 'drunk')
  assert.equal(seer.reports[1].role, 'alpha')
  nextNight(r)
  night(r, medium, drunk)
  r.remove(drunk)
  assert.equal(r.secret(medium).target, null)
  assert.deepEqual(r.secret(medium).targets, [])
})

test('Twin knowledge is private, independent of pack intel and cleared on leave', () => {
  const r = game(village, 7, { twins: true })
  const [a, b] = r.alive.filter((p) => p.role === 'twins')
  assert.deepEqual(r.secret(a).twin, { id: b.id, name: b.name })
  assert.equal(r.secret(b).twin.id, a.id)
  assert.ok(r.alive.filter((p) => p.role !== 'twins').every((p) => !r.secret(p).twin))
  assert.deepEqual(r.nightRecipients(a), [a])
  assert.deepEqual(r.secret(b).allies, [])
  r.remove(b)
  assert.equal(r.secret(a).twin, null)
  assert.equal(a.alive, true)
})

test('Fool survives one public verdict while Mayor doubles both votes and abstentions', () => {
  const r = game(village, 8, { mayor: true, fool: true })
  const mayor = role(r, 'mayor'),
    fool = role(r, 'fool')
  sleep(r)
  ready(r)
  r.act(mayor, 'abstain')
  r.act(fool, 'vote', mayor.id)
  host(r)
  assert.equal(r.history.at(-1).abstained, 2)
  assert.equal(r.history.at(-1).skipped, true)
  assert.equal(r.secret(fool).spent, false)
  nextNight(r)
  sleep(r)
  ready(r)
  r.act(mayor, 'vote', fool.id)
  r.act(fool, 'abstain')
  host(r)
  assert.deepEqual(r.history.at(-1).saved, { name: fool.name, id: fool.id })
  assert.equal(r.history.at(-1).totals[0].count, 2)
  assert.ok(fool.alive && r.secret(fool).spent)
  nextNight(r)
  sleep(r)
  voteOut(r, fool)
  assert.equal(fool.alive, false)
  assert.equal(r.history.at(-1).id, fool.id)
  assert.equal(r.stalemate, 0)
})

const estateRoles = {
  forger: true,
  prowler: true,
  locksmith: true,
  coroner: true,
  barrister: true,
  valet: true,
}
test('Optional roles stay isolated by game, work with old presets and obey automatic and manual limits', () => {
  const estate = lobby(manor, 12, { ...estateRoles, extra: true })
  const wolf = lobby(village, 20, { ...expanded, extra: true, mistwolf: true, oracle: true })
  for (const [room, keys] of [
    [estate, Object.keys(estateRoles)],
    [wolf, ['mistwolf', 'oracle']],
  ]) {
    for (const key of keys) {
      assert.throws(() => host(room, 'settings', { ...room.options, [key]: 1 }), /invalid/)
      assert.equal(room.options[key], true)
    }
    const old = { ...room.options }
    for (const key of keys) delete old[key]
    const fresh = lobby(room.mode, 12, room.options)
    fresh.applyDefaults(old)
    assert.ok(keys.every((key) => fresh.options[key] === false))
    host(room, 'start')
    for (const key of keys) role(room, key)
  }
  assert.equal(estate.alive.filter((q) => estate.secret(q).team === 'evil').length, 3)
  assert.equal(wolf.alive.filter((q) => wolf.secret(q).team === 'evil').length, 5)
  assert.equal(wolf.options.forger, undefined)
  assert.equal(estate.options.oracle, undefined)
  assert.equal(estate.options.mistwolf, undefined)
  for (const room of [
    lobby(manor, 5, { forger: true, prowler: true, enemies: 1 }),
    lobby(manor, 6, estateRoles),
    lobby(village, 6, { alpha: true, cub: true, mistwolf: true }),
    lobby(village, 20, { ...expanded, extra: true, mistwolf: true, oracle: true, enemies: 6 }),
  ])
    assert.throws(() => host(room, 'start'), /balance/)
})
test('Forger fools the Detective only once, remains an enemy and never leaks the disguise to the roster', () => {
  const r = game(manor, 6, { forger: true })
  const f = role(r, 'forger'),
    d = role(r, 'detective')
  assert.equal(r.secret(f).team, 'evil')
  night(r, d, f)
  sleep(r)
  assert.equal(d.reports[0].evil, false)
  assert.equal(r.secret(f).spent, true)
  assert.ok(r.view(d).players.every((p) => !('spent' in p) && !('lastVisit' in p)))
  nextNight(r)
  night(r, d, f)
  sleep(r)
  assert.equal(d.reports[1].evil, true)
  voteOut(r, f)
  assert.equal(r.winner, 'good')
  host(r, 'reset')
  assert.ok(r.players.every((p) => !p.spent && !p.reports.length))
})
test('Prowler sees guests only when joining the attack, and the Witness sees the Prowler', () => {
  const r = game(manor, 9, { extra: true, prowler: true })
  const pr = role(r, 'prowler'),
    m = role(r, 'murderer'),
    v = role(r, 'civil'),
    d = role(r, 'doctor'),
    w = role(r, 'witness')
  for (const p of [m, pr, w, d]) night(r, p, v)
  sleep(r)
  assert.deepEqual(pr.reports[0].visitors, [d.name])
  assert.equal(pr.reports[0].success, false)
  assert.deepEqual(new Set(w.reports[0].visitors), new Set([pr.name, m.name, d.name]))
  assert.ok(!('visitors' in m.reports[0]))
  nextNight(r)
  night(r, m, v)
  sleep(r)
  assert.ok(!('visitors' in pr.reports[1]))
})
test('Locksmith cancels a single attacker without blocking a teammate and spends one key only', () => {
  const r = game(manor, 9, { locksmith: true, extra: true })
  const [one, two] = r.alive.filter((p) => p.role === 'murderer')
  const key = role(r, 'locksmith'),
    w = role(r, 'witness'),
    v = role(r, 'civil')
  assert.throws(() => night(r, key, key), /invalid/)
  sleep(r)
  assert.equal(r.secret(key).spent, false)
  nextNight(r)
  night(r, one, w)
  night(r, two, v)
  night(r, key, one)
  night(r, w, v)
  sleep(r)
  assert.deepEqual(w.reports[0].visitors, [two.name])
  assert.equal(one.reports[0].kind, 'locked')
  assert.equal(r.secret(key).spent, true)
  assert.ok(w.alive && !v.alive)
  nextNight(r)
  night(r, key, one)
  night(r, one, w)
  sleep(r)
  assert.equal(key.reports[1].kind, 'civil')
  assert.equal(w.alive, false)
})
test('A locked action spends no power, leaves no visit and cannot read its intended target', () => {
  for (const other of ['doctor', 'barrister', 'detective', 'valet']) {
    const r = game(manor, 8, { enemies: 1, locksmith: true, barrister: true, valet: true, extra: true })
    const lock = role(r, 'locksmith'),
      victim = role(r, 'civil'),
      m = role(r, 'murderer'),
      actor = role(r, other),
      watch = role(r, 'witness')
    night(r, actor, victim)
    night(r, m, victim)
    night(r, lock, actor)
    night(r, watch, victim)
    sleep(r)
    assert.equal(victim.alive, false)
    assert.deepEqual(watch.reports[0].visitors, [m.name])
    assert.deepEqual(actor.reports, [{ round: 1, kind: 'locked' }])
    assert.equal(r.secret(actor).spent, false)
    assert.equal(r.secret(actor).previous, null)
    assert.ok(!victim.alibi)
  }
})
test('Coroner learns only an eliminated player’s final role and last visit, with no spectator shortcuts', () => {
  const r = game(manor, 7, { coroner: true })
  const c = role(r, 'coroner'),
    m = role(r, 'murderer'),
    d = role(r, 'detective'),
    w = join(r, 'Watcher')
  assert.deepEqual(r.targets(c), [])
  assert.throws(() => night(r, c, w), /invalid/)
  night(r, d, m)
  night(r, m, d)
  sleep(r)
  nextNight(r)
  assert.deepEqual(r.targets(c), [d.id])
  night(r, c, d)
  sleep(r)
  assert.deepEqual(c.reports[0], {
    round: 2,
    kind: 'coroner',
    name: d.name,
    role: 'detective',
    destination: m.name,
  })
  assert.equal(r.view(w).secret, null)
  assert.ok(!r.view(w).players.some((p) => 'role' in p || 'lastVisit' in p))
  nextNight(r)
  night(r, c, d)
  r.remove(d)
  assert.equal(r.secret(c).target, null)
})
test('Valet intercepts only after a failed medical defence, and a direct hit is not a sacrifice', () => {
  const r = game(manor, 7, { valet: true, coroner: true })
  const v = role(r, 'valet'),
    d = role(r, 'doctor'),
    m = role(r, 'murderer'),
    p = role(r, 'civil')
  for (const q of [d, v, m]) night(r, q, p)
  sleep(r)
  assert.ok(v.alive && p.alive)
  assert.equal(v.reports[0].success, false)
  nextNight(r)
  night(r, m, p)
  night(r, v, p)
  sleep(r)
  assert.ok(p.alive && !v.alive)
  assert.equal(v.reports[1].success, true)
  assert.equal(r.history.at(-1).id, v.id)
  assert.equal(m.reports[1].success, false)
  const direct = game(manor, 5, { valet: true })
  const g = role(direct, 'valet')
  night(direct, g, role(direct, 'doctor'))
  night(direct, role(direct, 'murderer'), g)
  sleep(direct)
  assert.equal(g.reports[0].success, false)
})
test('Barrister’s single alibi covers a runoff, then expires even if voting is skipped', () => {
  for (const runoff of [true, false]) {
    const r = game(manor, 6, { barrister: true })
    const a = role(r, 'barrister'),
      b = role(r, 'murderer')
    night(r, a, b)
    sleep(r)
    assert.equal(a.spent, true)
    assert.ok(!('alibi' in r.secret(b)))
    if (runoff) {
      ready(r)
      const [other, ...rest] = r.alive.filter((p) => p !== b)
      for (const p of [other, rest[0], rest[1]]) r.act(p, 'vote', b.id)
      for (const p of [b, rest[2], rest[3]]) r.act(p, 'vote', other.id)
      assert.ok(r.runoff)
      for (const p of r.alive) p === b ? r.act(p, 'abstain') : r.act(p, 'vote', b.id)
      assert.equal(r.history.at(-1).saved.id, b.id)
    }
    nextNight(r)
    assert.ok(!b.alibi)
    night(r, a, b)
    sleep(r)
    assert.equal(a.reports[1].kind, 'civil')
    voteOut(r, b)
    assert.equal(r.winner, 'good')
  }
})
test('Mist Wolf hides its trail from Tracker and Ranger but remains visible to Seer and pack', () => {
  const r = game(village, 9, { mistwolf: true, tracker: true, ranger: true })
  const mist = role(r, 'mistwolf'),
    other = role(r, 'wolf'),
    scout = role(r, 'tracker'),
    watch = role(r, 'ranger'),
    seer = role(r, 'seer'),
    target = role(r, 'villager')
  night(r, mist, target)
  assert.equal(r.view(other).secret.allies[0].target, target.id)
  night(r, scout, mist)
  night(r, watch, target)
  night(r, seer, mist)
  sleep(r)
  assert.equal(target.alive, false)
  assert.deepEqual(scout.reports[0].visitors, [])
  assert.deepEqual(watch.reports[0].visitors, [])
  assert.equal(seer.reports[0].role, 'mistwolf')
})
test('Oracle privately checks both adjacent living seats including wraparound before the night resolves', () => {
  const r = game(village, 7, { oracle: true })
  const oracle = role(r, 'oracle'),
    wolf = role(r, 'wolf')
  const others = r.alive.filter((p) => p !== oracle && p !== wolf)
  r.players = [others[0], others[1], oracle, ...others.slice(2), wolf]
  night(r, oracle, others[0])
  night(r, wolf, others[1])
  sleep(r)
  assert.deepEqual(oracle.reports[0].neighbors, [wolf.name, others[1].name])
  assert.equal(oracle.reports[0].evil, true)
  nextNight(r)
  night(r, oracle, others[2])
  sleep(r)
  assert.deepEqual(oracle.reports[1].neighbors, [oracle.name, others[3].name])
  assert.equal(oracle.reports[1].evil, false)
})

test('Every optional role fits at 20 with Auto and enemy variants never occupy town seats', () => {
  for (const mode of [manor, village]) {
    const room = lobby(mode, 20)
    const keys = Object.keys(room.options).filter(
      (k) => typeof room.options[k] === 'boolean' && !['reveal', 'autoReveal'].includes(k),
    )
    const patch = Object.fromEntries(keys.map((k) => [k, true]))
    host(room, 'settings', { ...room.options, ...patch })
    host(room, 'start')
    for (const key of keys.slice(3)) role(room, key)
    assert.equal(
      room.alive.filter((p) => room.secret(p).team === 'evil').length,
      mode === village ? 4 : 5,
    )
  }
  for (const room of [
    lobby(manor, 7, { mastermind: true, forger: true, enemies: 1 }),
    lobby(village, 8, { direwolf: true, alpha: true, cub: true, mistwolf: true }),
  ])
    assert.throws(() => host(room, 'start'), /balance/)
})

test('Mastermind wins a tied attack, but never a minority vote or a lock', () => {
  for (const scenario of ['tie', 'minority', 'locked']) {
    const r = game(manor, 10, { enemies: 3, mastermind: true, locksmith: true })
    const m = role(r, 'mastermind'),
      other = r.alive.filter((p) => p.role === 'murderer'),
      target = role(r, 'doctor'),
      alt = role(r, 'detective')
    night(r, m, target)
    night(r, other[0], alt)
    if (scenario === 'minority') night(r, other[1], alt)
    if (scenario === 'locked') night(r, role(r, 'locksmith'), m)
    sleep(r)
    assert.equal(target.alive, scenario !== 'tie')
    assert.equal(alt.alive, scenario === 'tie')
  }
})

test('Concierge follows the final attack and cannot see a skipped or blocked visit', () => {
  const r = game(manor, 9, { mastermind: true, concierge: true, locksmith: true })
  const m = role(r, 'mastermind'),
    other = role(r, 'murderer'),
    c = role(r, 'concierge'),
    victim = role(r, 'civil')
  night(r, m, victim)
  night(r, other, c)
  night(r, c, other)
  sleep(r)
  assert.deepEqual(c.reports[0].visitors, [victim.name])
  nextNight(r)
  night(r, role(r, 'locksmith'), other)
  night(r, c, other)
  night(r, other, c)
  sleep(r)
  assert.deepEqual(c.reports[1].visitors, [])
})

test('Courier identity reaches one recipient privately even when killed. A lock preserves the letter.', () => {
  const r = game(manor, 7, { courier: true, locksmith: true })
  const c = role(r, 'courier'),
    lock = role(r, 'locksmith'),
    d = role(r, 'detective'),
    m = role(r, 'murderer')
  night(r, c, d)
  night(r, lock, c)
  sleep(r)
  assert.ok(!c.spent && !d.reports.length)
  nextNight(r)
  night(r, c, d)
  night(r, d, m)
  night(r, m, c)
  sleep(r)
  assert.ok(c.spent && !c.alive)
  assert.deepEqual(
    d.reports.find((item) => item.kind === 'letter'),
    { round: 2, kind: 'letter', name: c.name },
  )
  assert.equal(d.reports.length, 2)
  assert.equal(
    r.view(m).secret.reports.some((item) => item.kind === 'letter'),
    false,
  )
  assert.ok(r.view(m).players.every((p) => !('reports' in p) && !('role' in p)))
})

test('Courier can only send once. Later choices become private predictions.', () => {
  const r = game(manor, 5, { courier: true }),
    c = role(r, 'courier'),
    d = role(r, 'doctor'),
    m = role(r, 'murderer')
  night(r, c, d)
  sleep(r)
  nextNight(r)
  night(r, c, m)
  sleep(r)
  assert.equal(c.reports[1].kind, 'civil')
  assert.equal(m.reports.length, 0)
})

test('Inspector sees only the last completed ballot, distinguishing a runoff, skip and missing vote', () => {
  for (const value of ['vote', 'abstain', 'skip']) {
    const r = game(manor, 7, { inspector: true })
    const i = role(r, 'inspector'),
      m = role(r, 'murderer'),
      d = role(r, 'doctor'),
      p = role(r, 'detective')
    assert.deepEqual(r.targets(i), [])
    assert.throws(() => night(r, i, m), /invalid/)
    sleep(r)
    ready(r)
    r.act(m, 'vote', d.id)
    r.act(i, 'vote', p.id)
    host(r)
    assert.equal(r.phase, 'vote')
    assert.ok(r.runoff.includes(p.id))
    if (value === 'skip') host(r, 'skipVote')
    else {
      if (value === 'abstain') r.act(m, 'abstain')
      else r.act(m, 'vote', p.id)
      host(r)
    }
    assert.ok(r.view(i).players.every((x) => !('lastBallot' in x)))
    nextNight(r)
    night(r, i, m)
    sleep(r)
    assert.deepEqual(
      i.reports[0].ballot,
      value === 'skip' ? null : value === 'abstain' ? { abstain: true } : { name: p.name },
    )
  }
})

test('Only a participating Dire Wolf learns the real role on a successful hunt', () => {
  for (const scenario of ['kill', 'skip', 'blocked']) {
    const r = game(village, 9, { direwolf: true, drunk: true }),
      w = role(r, 'direwolf'),
      other = role(r, 'wolf'),
      victim = role(r, 'drunk')
    if (scenario !== 'skip') night(r, w, victim)
    if (scenario === 'blocked') night(r, role(r, 'protector'), victim)
    night(r, other, victim)
    sleep(r)
    assert.equal(w.reports[0].role, scenario === 'kill' ? 'drunk' : undefined)
    assert.ok(!('role' in other.reports[0]))
    assert.ok(!r.history[0].role)
  }
})

test('Bard hears an outing but gets no destination. Mist Wolf and predictions are silent.', () => {
  for (const kind of ['mistwolf', 'villager', 'seer', 'wolf']) {
    const r = game(village, 9, { mistwolf: true, bard: true }),
      bard = role(r, 'bard'),
      subject = role(r, kind)
    night(r, bard, subject)
    night(r, subject, role(r, 'protector'))
    sleep(r)
    assert.deepEqual(bard.reports[0], {
      round: 1,
      kind: 'bard',
      name: subject.name,
      active: ['seer', 'wolf'].includes(kind),
    })
  }
})

test('Pack marks are private, replaceable, limited to prey and distinct from a locked action', (t) => {
  // Both snapshots include the current time. Hold it still while comparing every field.
  const now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const r = game(village, 8)
  const [a, b] = r.alive.filter((q) => q.role === 'wolf')
  const [x, y] = r.alive.filter((q) => q.role === 'villager')
  const late = join(r, 'Late watcher')
  assert.equal(r.options.nightTimer, 60)
  assert.equal(r.secret(x).pack, undefined)
  assert.equal(r.secret(late), null)
  const before = structuredClone(r.view(x))
  assert.equal(r.view(a).secret.pack.members.length, 2)
  for (const p of [late, x]) assert.throws(() => r.act(p, 'packPick', y.id))
  for (const invalid of [a.id, b.id, 'missing', null, {}, [x.id]])
    assert.throws(() => r.act(a, 'packPick', invalid))
  r.act(a, 'packPick', x.id)
  assert.equal(r.secret(b).pack.winner, x.id)
  assert.equal(r.secret(a).target, null)
  r.act(b, 'packPick', y.id)
  assert.equal(r.secret(a).pack.winner, null)
  assert.deepEqual(new Set(r.secret(a).pack.leaders), new Set([x.id, y.id]))
  r.act(a, 'packPick', 'skip')
  assert.equal(r.secret(b).pack.winner, y.id)
  r.act(a, 'packPick', y.id)
  assert.throws(() => r.act(a, 'night', x.id), /stale/)
  r.act(a, 'night', y.id)
  assert.equal(r.secret(b).pack.members.find((q) => q.id === a.id).locked, true)
  assert.throws(() => r.act(a, 'packPick', x.id))
  assert.deepEqual(r.view(x), before)
  assert.throws(() => r.act(b, 'chat', 'no'))
  r.act(b, 'night', y.id)
  sleep(r)
  assert.equal(r.phase, 'discuss')
  assert.equal(r.history[0].id, y.id)
  assert.equal(r.secret(a).pack, undefined)
  assert.equal(r.secret(b).target, null)
  assert.throws(() => r.act(a, 'packPick', x.id))
  assert.ok(r.players.every((p) => !p.packPick))
})

test('The Alpha resolves a split in preview and at the deadline, but a majority wins', () => {
  const r = game(village, 10, { alpha: true, enemies: 3 })
  const [a, b] = r.alive.filter((q) => q.role === 'wolf')
  const alpha = role(r, 'alpha')
  const [x, y] = r.alive.filter((q) => q.role === 'villager')
  r.act(alpha, 'packPick', x.id)
  r.act(a, 'packPick', y.id)
  assert.equal(r.secret(b).pack.winner, x.id)
  assert.equal(r.secret(a).pack.alpha, alpha.id)
  r.act(b, 'packPick', y.id)
  assert.equal(r.secret(a).pack.winner, y.id)
  r.act(b, 'packPick', 'skip')
  expire(r)
  assert.equal(r.history[0].id, x.id)
  host(r, 'skipVote', 'discuss')
  host(r)
  assert.ok(r.secret(a).pack.members.every((m) => !m.pick && !m.locked))
  r.act(alpha, 'packPick', 'skip')
  r.act(a, 'packPick', 'skip')
  host(r)
  assert.equal(r.history.at(-1).id, undefined)
})

test('Leaving targets and departed partners clear unfinished pack votes', () => {
  const r = game(village, 9)
  const [a, b] = r.alive.filter((q) => q.role === 'wolf')
  const [x, y] = r.alive.filter((q) => q.role === 'villager')
  r.act(a, 'packPick', x.id)
  r.act(b, 'packPick', y.id)
  r.remove(x)
  assert.equal(r.secret(a).pack.members.find((q) => q.id === a.id).pick, null)
  assert.equal(r.secret(a).pack.winner, y.id)
  r.remove(a)
  assert.equal(r.secret(b).pack, undefined)
  assert.equal(b.packPick, null)
  assert.throws(() => r.act(b, 'packPick', y.id))
  host(r)
  assert.equal(y.alive, true)
  const m = game(manor, 8)
  assert.throws(() => m.act(role(m, 'murderer'), 'packPick', role(m, 'civil').id))
})
