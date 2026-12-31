import test from 'node:test'
import assert from 'node:assert/strict'
import { Room, clean, counts } from '../game.js'
import { categories, deal, normalize } from '../deck.js'

// The game deals in random order. Always choose test actors by their assigned role.
function join(room, name) {
  const p = room.join(name, 3)
  p.socket = {}
  return p
}
function lobby(size, options = {}) {
  const room = new Room('ABCD2')
  for (let i = 0; i < size; i++) join(room, 'Guest ' + i)
  room.act(room.players[0], 'settings', { ...room.options, ...options })
  return room
}
function host(room, action = 'advance', data = room.phase) {
  return room.act(room.player(room.host), action, data)
}
function game(size = 5, options = {}) {
  const room = lobby(size, options)
  host(room, 'start')
  return room
}
function role(room, name) {
  const p = room.alive.find((p) => p.role === name)
  assert.ok(p, 'Missing active ' + name)
  return p
}
function ready(room) {
  for (const p of room.alive) room.act(p, 'ready')
}
function discuss(room) {
  if (room.phase === 'reveal') ready(room)
  if (room.phase === 'recap') host(room)
  assert.equal(room.phase, 'clues')
  for (let n = room.alive.length; n > 0; n--) room.act(room.player(room.turn), 'clue', { kind: 'voice' })
  assert.equal(room.phase, 'discuss')
}
function vote(room) {
  discuss(room)
  ready(room)
  assert.equal(room.phase, 'vote')
}
function eject(room, target) {
  for (const p of room.alive) {
    const other = p === target ? room.alive.find((q) => q !== p) : target
    room.act(p, 'vote', other.id)
  }
}
function tiedBallot(room) {
  const [a, b, c, d] = room.alive
  for (const [voter, target] of [
    [a, b],
    [b, a],
    [c, a],
    [d, b],
  ])
    room.act(voter, 'vote', target.id)
}

test('Each bilingual category can be exhausted without a repeated or identical pair', () => {
  assert.ok(categories.length > 0)
  const deck = new Room('DECK2')
  for (const cat of categories) {
    assert.equal(cat.name.length, 2)
    assert.ok(cat.name.every(Boolean))
    assert.ok(cat.count > 0)
    deck.options.cats = [cat.id]
    const seen = new Set()
    for (let i = 0; i < cat.count; i++) {
      const pair = deal(deck)
      assert.equal(pair.cat, cat.id)
      for (const lang of [0, 1]) {
        const words = [pair.common[lang], pair.odd[lang]].map(normalize).sort()
        assert.ok(words.every(Boolean))
        assert.notEqual(words[0], words[1])
        const key = JSON.stringify([lang, ...words])
        assert.ok(!seen.has(key), 'Duplicate pair ' + key)
        seen.add(key)
      }
    }
    assert.equal(deal(deck).cat, cat.id)
  }
})
test('Names use NFC, trim control characters, prevent case-insensitive collisions, and limit room size', () => {
  const r = new Room('ABCD2')
  const first = r.join('  \u200bĐạt\t ', 99)
  assert.equal(first.name, 'Đạt')
  assert.equal(first.avatar, 0)
  assert.equal(r.host, first.id)
  assert.throws(() => r.join('đẠt'), /taken/)
  assert.throws(() => r.join('\n\u200c\t'), /name/)
  assert.throws(() => r.join(123), /name/)
  assert.equal(r.join('a'.repeat(24)).name.length, 18)
  while (r.players.length < 20) join(r, 'Guest ' + r.players.length)
  assert.throws(() => r.join('Guest 21'), /full/)
  assert.equal(new Set(r.players.map((p) => p.token)).size, 20)
  assert.equal(clean(' a\n\t b ', 10), 'a b')
})
test('Players can edit their own profile in a lobby without losing their seat or score', () => {
  const r = lobby(3)
  const [owner, guest] = r.players
  const { id, token } = guest
  guest.score = 3
  r.act(guest, 'profile', { name: '   Đạt\t', avatar: 15 })
  assert.equal(guest.name, 'Đạt')
  assert.equal(guest.avatar, 15)
  r.act(guest, 'profile', { name: 'đạt' })
  assert.equal(guest.avatar, 15)
  assert.throws(() => r.act(guest, 'profile', { name: ' ' }), /name/)
  assert.throws(() => r.act(guest, 'profile', { name: owner.name.toUpperCase(), avatar: 3 }), /taken/)
  assert.equal(guest.token, token)
  assert.equal(guest.score, 3)
  const visible = r.view(owner).players.find((p) => p.id === id)
  assert.equal(visible.name, 'đạt')
  assert.equal(visible.avatar, 15)
  assert.equal(visible.score, 3)
  host(r, 'start')
  assert.throws(() => r.act(guest, 'profile', { name: 'Oops' }), /invalid/)
  vote(r)
  eject(r, role(r, 'spy'))
  assert.throws(() => r.act(owner, 'profile', { name: 'Oops' }), /invalid/)
})
test('Small JPEG avatars survive joins, profile changes, chat, clues, and vote results', () => {
  // A 1×1 white JPEG.
  const photo =
    'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAB//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8ATn//2Q=='
  const r = lobby(3)
  const p = r.join('Lan', photo)
  p.socket = {}
  assert.equal(p.avatar, photo)
  for (const avatar of [
    'https://example.org/image.jpg',
    'data:image/svg+xml;base64,YQ==',
    'data:image/jpeg;base64,NOTJPEG=',
    photo + '"',
    photo.slice(0, -4),
    photo.replace('/9j/', '/9j/' + 'A'.repeat(24000)),
  ]) {
    r.act(p, 'profile', { name: 'Lan', avatar })
    assert.equal(p.avatar, 0)
  }
  r.act(p, 'profile', { name: 'Lan', avatar: photo })
  r.act(p, 'chat', 'Hello')
  assert.equal(r.chat[0].avatar, photo)
  host(r, 'start')
  vote(r)
  eject(r, p)
  const v = r.view(r.players[0])
  assert.equal(v.clues.find((q) => q.id === p.id).avatar, photo)
  assert.equal(v.history[0].id, p.id)
  assert.equal(v.history[0].avatar, photo)
  assert.equal(v.history[0].role, null)
})
test('Only the current host can configure or control a game', () => {
  const r = lobby(4)
  const [first, next, offline] = r.players
  for (const action of ['settings', 'start', 'reset', 'advance', 'clear', 'transfer']) {
    assert.throws(() => r.act(next, action), /host/)
  }
  offline.socket = null
  assert.throws(() => host(r, 'transfer', offline.id), /invalid/)
  host(r, 'transfer', next.id)
  assert.throws(() => r.act(first, 'start'), /host/)
  host(r, 'start')
  assert.equal(r.alive.length, 3)
  offline.socket = true
  assert.equal(r.player(offline.id), offline)
  assert.equal(r.view(offline).secret, null)
  assert.equal(r.view(offline).players.find((p) => p.id === offline.id).watch, true)
  assert.throws(() => host(r, 'start'), /invalid/)
  assert.throws(() => host(r, 'settings', r.options), /invalid/)
  assert.throws(() => host(r, 'advance', 'vote'), /invalid/)
  assert.throws(() => host(r, 'clear'), /invalid/)
})
test('Lobby validates settings, deduplicates categories and respects restricted decks', () => {
  const r = lobby(4)
  for (const invalid of [
    { timer: -1 },
    { timer: '60' },
    { cats: false },
    { cats: [-1] },
    { cats: [categories.length] },
    { spies: 1.5 },
    { spies: 7 },
  ]) {
    assert.throws(() => host(r, 'settings', { ...r.options, ...invalid }), /invalid/)
  }
  host(r, 'settings', { ...r.options, cats: [3, 3] })
  assert.deepEqual(r.options.cats, [3])
  host(r, 'start')
  assert.equal(r.words.cat, 3)
})
test('Hidden categories protect the selection in guest views and the deal in all active views', () => {
  const r = lobby(4, { cats: [2], hideCategories: true })
  const [owner, guest] = r.players
  assert.deepEqual(r.view(owner).options.cats, [2])
  assert.deepEqual(r.view(guest).options.cats, [])
  host(r, 'start')
  const watcher = join(r, 'Watcher')
  assert.equal(r.words.cat, 2)
  for (const p of [owner, guest, watcher]) {
    assert.deepEqual(r.view(p).options.cats, [])
    assert.ok(!('cat' in r.view(p)))
  }
  vote(r)
  eject(r, role(r, 'spy'))
  assert.equal(r.view(watcher).cat, 2)
  host(r, 'reset')
  assert.deepEqual(r.view(owner).options.cats, [2])
  assert.deepEqual(r.view(guest).options.cats, [])
  host(r, 'settings', { ...r.options, hideCategories: false })
  assert.deepEqual(r.view(guest).options.cats, [2])
  host(r, 'start')
  assert.equal(r.view(guest).cat, 2)
})
test('Only online players count for minimum size and starting majority', () => {
  const r = lobby(3)
  r.players[2].socket = null
  assert.throws(() => host(r, 'start'), /few/)
  for (const [size, settings] of [
    [4, { spies: 2 }],
    [4, { blank: true }],
    [3, { jester: true, detective: true, mayor: true }],
    [8, { spies: 3, blank: true }],
  ]) {
    const room = lobby(size, settings)
    assert.throws(() => host(room, 'start'), /balance/)
    assert.equal(room.phase, 'lobby')
    assert.equal(room.game, 0)
    assert.equal(room.used.size, 0)
  }
})
test('New rooms deal one spy, no timer, all categories and no optional reveals or roles', () => {
  for (const n of [3, 5, 8, 20]) {
    const r = game(n)
    assert.deepEqual(r.options, {
      cats: [],
      hideCategories: false,
      spies: 1,
      timer: 0,
      blank: false,
      detective: false,
      jester: false,
      mayor: false,
      guardian: false,
      saboteur: false,
      oracle: false,
      gambler: false,
      aware: false,
      reveal: false,
      autoReveal: false,
    })
    assert.equal(r.alive.filter((p) => p.role === 'spy').length, 1)
    ready(r)
    assert.equal(r.phase, 'clues')
    assert.equal(r.deadline, 0)
  }
})
test('Automatic spy counts scale from 3 to 20. Optional roles replace civilians', () => {
  for (let n = 3; n <= 20; n++) {
    const r = game(n, { spies: 0 })
    const spies = Math.max(1, Math.floor(n / 4))
    assert.deepEqual(counts(r.options, n), { spy: spies, civil: n - spies })
    assert.equal(r.alive.filter((p) => p.role === 'spy').length, spies)
    assert.equal(r.alive.filter((p) => p.role === 'civil').length, n - spies)
  }
  const r = game(9, { spies: 2, blank: true, detective: true, mayor: true, jester: true })
  assert.deepEqual(r.alive.map((p) => p.role).sort(), [
    'blank',
    'civil',
    'civil',
    'civil',
    'detective',
    'jester',
    'mayor',
    'spy',
    'spy',
  ])
})
test('Personal views hide tokens, others’ cards and ordinary roles until revealed', () => {
  const r = game(8, { blank: true, detective: true, mayor: true, jester: true })
  for (const p of r.players) {
    const v = r.view(p)
    assert.equal(v.me, p.id)
    assert.equal(v.secret.role, ['spy', 'civil'].includes(p.role) ? null : p.role)
    assert.deepEqual(
      v.secret.word,
      p.role === 'blank' ? null : p.role === 'spy' ? r.words.odd : r.words.common,
    )
    assert.ok(!('words' in v))
    for (const q of v.players) {
      for (const privateField of ['token', 'socket', 'role', 'word', 'scan', 'vote', 'points'])
        assert.ok(!(privateField in q))
    }
    const json = JSON.stringify(v)
    assert.ok(!r.players.some((q) => json.includes(q.token)))
  }
  const aware = game(3, { aware: true })
  for (const p of aware.players) assert.equal(aware.view(p).secret.role, p.role)
})
test('Late joiners watch, cannot act, then participate after reset', () => {
  const r = game()
  const viewer = join(r, 'Watcher')
  const view = r.view(viewer)
  assert.equal(view.secret, null)
  assert.equal(view.players.find((p) => p.id === viewer.id).watch, true)
  assert.throws(() => r.act(viewer, 'chat', 'hello'), /spectate/)
  assert.throws(() => r.act(viewer, 'ready'), /invalid/)
  vote(r)
  assert.throws(() => r.act(viewer, 'vote', r.host), /invalid/)
  assert.throws(() => r.act(r.alive[0], 'vote', viewer.id), /invalid/)
  host(r, 'reset')
  assert.ok(!('secret' in r.view(viewer)))
  host(r, 'start')
  assert.ok(viewer.alive && r.view(viewer).secret)
})
test('Clue turns enforce order and reject either language of the speaker’s own secret', () => {
  const r = game()
  r.words = { cat: 0, common: ['Red bean', 'Đậu đỏ'], odd: ['Green bean', 'Đậu xanh'] }
  ready(r)
  const order = []
  while (r.turn) {
    const p = r.player(r.turn),
      other = r.alive.find((q) => q !== p)
    const [en, vi] = r.word(p)
    assert.throws(() => r.act(other, 'clue', { kind: 'voice' }), /invalid/)
    assert.throws(() => r.act(p, 'clue', { text: '  ' }), /empty/)
    for (const text of [en.toUpperCase() + '!', vi, normalize(vi)]) {
      assert.throws(() => r.act(p, 'clue', { text }), /secret/)
    }
    order.push(p.id)
    r.act(p, 'clue', { text: '  clue ' + order.length + ' ' })
  }
  assert.equal(r.phase, 'discuss')
  assert.equal(r.round, 1)
  assert.deepEqual(new Set(order), new Set(r.players.map((p) => p.id)))
  assert.equal(r.clues.length, r.players.length)
  assert.equal(r.clues[0].text, 'clue 1')
  assert.equal(r.deadline, 0)
})
test('A clue matching the other side’s word does not act as an oracle', () => {
  const r = game()
  ready(r)
  const p = r.player(r.turn)
  const other = p.role === 'spy' ? r.words.common : r.words.odd
  r.act(p, 'clue', { text: other[0] })
  assert.equal(r.clues[0].text, other[0])
})
test('The first speaker is never blank. Voice and skipped clues never retain text', () => {
  const r = game(5, { blank: true, timer: 0 })
  host(r)
  assert.notEqual(r.player(r.turn).role, 'blank')
  assert.equal(r.deadline, 0)
  assert.equal(r.timeout(), false)
  r.act(r.player(r.turn), 'clue', { kind: 'voice', text: 'ignored' })
  host(r)
  assert.deepEqual(
    r.clues.map((c) => [c.kind, c.text]),
    [
      ['voice', ''],
      ['skip', ''],
    ],
  )
})
test('A timed clue is skipped once at its deadline and moves to the next player', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 })
  const r = game(3, { timer: 20 })
  ready(r)
  const first = r.turn
  assert.equal(r.deadline, 21000)
  t.mock.timers.tick(19999)
  assert.equal(r.timeout(), false)
  t.mock.timers.tick(1)
  assert.equal(r.timeout(), true)
  assert.equal(r.clues[0].id, first)
  assert.equal(r.clues[0].kind, 'skip')
  assert.notEqual(r.turn, first)
  assert.equal(r.deadline, 41000)
  assert.equal(r.timeout(), false)
  for (let i = 0; i < 2; i++) {
    t.mock.timers.tick(20000)
    assert.ok(r.timeout())
  }
  assert.equal(r.phase, 'discuss')
  assert.equal(r.deadline, 0)
})
test('Voting is private, once per living player, and cannot target self or a missing player', () => {
  const r = game(5)
  vote(r)
  const [a, b] = r.players
  assert.throws(() => host(r), /novote/)
  for (const id of [a.id, 'unknown', null]) assert.throws(() => r.act(a, 'vote', id), /invalid/)
  r.act(a, 'vote', b.id)
  assert.throws(() => r.act(a, 'vote', b.id), /invalid/)
  assert.equal(r.view(a).secret.vote, b.id)
  const other = r.view(b)
  assert.equal(other.secret.vote, null)
  assert.equal(other.players[0].voted, true)
  assert.ok(!('vote' in other.players[0]))
  host(r)
  assert.equal(b.alive, false)
  assert.equal(r.history[0].name, b.name)
  assert.deepEqual(r.history[0].totals, [{ name: b.name, count: 1 }])
})
test('Only the host may skip discussion, voting, or a runoff and no partial results leak', () => {
  for (const when of ['discuss', 'vote', 'runoff']) {
    const r = game(4)
    assert.throws(() => host(r, 'skipVote'), /invalid/)
    discuss(r)
    if (when !== 'discuss') {
      ready(r)
      if (when === 'runoff') tiedBallot(r)
      r.act(r.players[0], 'vote', r.players[1].id)
      r.act(r.players[1], 'abstain')
      assert.throws(() => host(r, 'skipVote', 'discuss'), /invalid/)
    }
    assert.throws(() => r.act(r.players[1], 'skipVote', r.phase), /host/)
    host(r, 'skipVote')
    assert.equal(r.phase, 'recap')
    assert.equal(r.alive.length, 4)
    assert.equal(r.runoff, null)
    assert.deepEqual(r.history, [{ round: 1, skipped: true, totals: [] }])
    assert.ok(r.players.every((p) => !p.vote && !p.ready))
    assert.throws(() => host(r, 'skipVote'), /invalid/)
    host(r)
    assert.equal(r.phase, 'clues')
    assert.equal(r.round, 2)
  }
})
test('Skip votes are private and final. The Mayor also counts twice for Skip', () => {
  const r = game(4, { mayor: true })
  const mayor = role(r, 'mayor')
  const spy = role(r, 'spy')
  const [a, b] = r.players.filter((p) => p.role === 'civil')
  assert.throws(() => r.act(mayor, 'abstain'), /invalid/)
  vote(r)
  assert.throws(() => r.act(join(r, 'Watching'), 'abstain'), /invalid/)
  r.act(mayor, 'abstain')
  assert.equal(r.view(mayor).secret.vote, 'abstain')
  const visible = r.view(spy).players.find((p) => p.id === mayor.id)
  assert.equal(visible.voted, true)
  assert.ok(!('vote' in visible))
  assert.throws(() => r.act(mayor, 'abstain'), /invalid/)
  assert.throws(() => r.act(mayor, 'vote', a.id), /invalid/)
  r.act(a, 'vote', spy.id)
  assert.throws(() => r.act(a, 'abstain'), /invalid/)
  r.act(spy, 'abstain')
  r.act(b, 'abstain')
  assert.equal(r.phase, 'recap')
  assert.equal(r.history[0].abstained, 4)
  assert.equal(r.history[0].skipped, true)
  assert.ok(spy.alive)
  assert.deepEqual(r.history[0].totals, [{ name: spy.name, count: 1 }])
})
test('Skip wins a plurality over split votes, including a tie between the top suspects', () => {
  const r = game(7)
  vote(r)
  const [a, b, c, d, e, f, g] = r.alive
  for (const p of [a, b, c]) r.act(p, 'abstain')
  for (const p of [d, e]) r.act(p, 'vote', a.id)
  for (const p of [f, g]) r.act(p, 'vote', b.id)
  assert.equal(r.phase, 'recap')
  assert.equal(r.history[0].skipped, true)
  assert.equal(r.history[0].abstained, 3)
  assert.deepEqual(
    r.history[0].totals.map((v) => v.count),
    [2, 2],
  )
  assert.equal(r.alive.length, 7)
  assert.equal(r.out, undefined)
  host(r)
  assert.equal(r.round, 2)
})
test('A tie between Skip and a suspect runs off. A second tie saves everyone', () => {
  const r = game(4)
  vote(r)
  const [a, b, c, d] = r.players
  const tie = () => {
    r.act(a, 'abstain')
    r.act(b, 'vote', a.id)
    r.act(c, 'vote', a.id)
    r.act(d, 'abstain')
  }
  tie()
  assert.equal(r.phase, 'vote')
  assert.deepEqual(r.runoff, [a.id])
  assert.throws(() => r.act(b, 'vote', c.id), /invalid/)
  tie()
  assert.equal(r.phase, 'recap')
  assert.equal(r.history[0].skipped, false)
  assert.equal(r.history[0].abstained, 2)
  assert.equal(r.alive.length, 4)
})
test('A suspect with more votes than Skip is eliminated in a runoff', () => {
  const r = game(4)
  vote(r)
  const [a, b, c, d] = r.players
  tiedBallot(r)
  r.act(a, 'abstain')
  for (const p of [b, c, d]) r.act(p, 'vote', a.id)
  assert.equal(a.alive, false)
  assert.equal(r.history[0].abstained, 1)
  assert.equal(r.history[0].skipped, false)
})
test('The host closing early counts only ballots cast, including Skip', () => {
  const r = game(5)
  vote(r)
  const [a, b, c] = r.players
  r.act(a, 'vote', b.id)
  r.act(b, 'abstain')
  r.act(c, 'abstain')
  host(r)
  assert.equal(r.phase, 'recap')
  assert.equal(r.history[0].abstained, 2)
  assert.equal(r.history[0].skipped, true)
  assert.equal(r.alive.length, 5)
})
test('All abstain in a regular vote or runoff goes directly to recap without elimination', () => {
  for (const runoff of [false, true]) {
    const r = game(4)
    vote(r)
    if (runoff) tiedBallot(r)
    for (const p of r.alive) r.act(p, 'abstain')
    assert.equal(r.phase, 'recap')
    assert.equal(r.alive.length, 4)
    assert.equal(r.history[0].abstained, 4)
    assert.deepEqual(r.history[0].totals, [])
    assert.ok(!r.history[0].id && !r.history[0].name)
    host(r)
    assert.equal(r.round, 2)
    assert.ok(r.alive.every((p) => !p.vote))
  }
})
test('First tie restricts the runoff. A second tie eliminates nobody', () => {
  const r = game(4)
  vote(r)
  const [a, b, c, d] = r.players
  tiedBallot(r)
  assert.equal(r.phase, 'vote')
  assert.deepEqual(new Set(r.runoff), new Set([a.id, b.id]))
  assert.ok(r.players.every((p) => !p.vote))
  assert.throws(() => r.act(c, 'vote', d.id), /invalid/)
  tiedBallot(r)
  assert.equal(r.phase, 'recap')
  assert.equal(r.alive.length, 4)
  assert.equal(r.history.length, 1)
  assert.ok(!r.history[0].name)
  host(r)
  assert.equal(r.round, 2)
  assert.equal(r.runoff, null)
  assert.equal(r.clues.length, 4)
})
test('A decisive runoff eliminates only the winning target', () => {
  const r = game(4)
  vote(r)
  tiedBallot(r)
  const a = r.players[0]
  eject(r, a)
  assert.equal(r.alive.length, 3)
  assert.equal(a.alive, false)
  assert.equal(r.history[0].name, a.name)
})
test('A mayor’s double vote can break a tie', () => {
  const r = game(4, { mayor: true })
  vote(r)
  const mayor = role(r, 'mayor'),
    spy = role(r, 'spy')
  const [a, b] = r.alive.filter((p) => p.role === 'civil')
  for (const [voter, target] of [
    [mayor, spy],
    [a, spy],
    [spy, a],
    [b, a],
  ])
    r.act(voter, 'vote', target.id)
  assert.equal(r.winner, 'civil')
  assert.equal(r.history[0].totals.find((t) => t.name === spy.name).count, 3)
  assert.equal(mayor.points, 1)
})
test('A detective gets one private scan per game, including across rounds', () => {
  for (const targetRole of ['spy', 'blank', 'civil', 'mayor', 'jester']) {
    const r = game(8, { spies: 1, detective: true, jester: true, mayor: true, blank: true })
    const detective = role(r, 'detective'),
      target = role(r, targetRole)
    assert.throws(() => r.act(detective, 'scan', target.id), /invalid/)
    discuss(r)
    assert.throws(() => r.act(target, 'scan', detective.id), /invalid/)
    assert.throws(() => r.act(detective, 'scan', detective.id), /invalid/)
    r.act(detective, 'scan', target.id)
    assert.deepEqual(r.view(detective).secret.scan, {
      name: target.name,
      match: !['spy', 'blank'].includes(targetRole),
    })
    assert.equal(r.view(target).secret.scan, null)
    ready(r)
    eject(r, role(r, 'civil'))
    discuss(r)
    assert.throws(() => r.act(detective, 'scan', role(r, 'spy').id), /invalid/)
  }
})
test('A voted-out jester wins alone for three points', () => {
  const r = game(5, { jester: true })
  vote(r)
  const jester = role(r, 'jester')
  eject(r, jester)
  assert.equal(r.winner, 'jester')
  for (const p of r.players) assert.equal(p.score, p === jester ? 3 : 0)
})
test('Voting out the last spy immediately beats a surviving Ghost without a guess', () => {
  const r = game(5, { blank: true, mayor: true, detective: true, jester: true })
  const ghost = role(r, 'blank')
  vote(r)
  eject(r, role(r, 'spy'))
  assert.equal(r.phase, 'end')
  assert.equal(r.winner, 'civil')
  assert.equal(ghost.alive, true)
  assert.equal(r.view(ghost).guesser, null)
  assert.equal(r.deadline, 0)
  assert.throws(() => r.act(ghost, 'guess', r.words.common[0]), /invalid/)
  for (const p of r.players) assert.equal(p.score, ['mayor', 'detective'].includes(p.role) ? 1 : 0)
})
test('A surviving Ghost and one remaining spy keep the game going until the final spy is voted out', () => {
  const r = game(7, { spies: 2, blank: true })
  vote(r)
  eject(r, role(r, 'spy'))
  assert.equal(r.phase, 'recap')
  assert.equal(r.winner, null)
  vote(r)
  eject(r, role(r, 'spy'))
  assert.equal(r.phase, 'end')
  assert.equal(r.winner, 'civil')
  assert.equal(r.history.length, 2)
  for (const p of r.players) assert.equal(p.score, p.role === 'civil' ? 1 : 0)
})
test('A Jester does not give the civilians a majority over the Ghost', () => {
  const r = game(5, { blank: true, jester: true })
  const [first, last] = r.players.filter((p) => p.role === 'civil')
  first.alive = false
  role(r, 'spy').alive = false
  assert.equal(r.win(), false)
  assert.equal(r.winner, null)
  r.remove(role(r, 'jester'))
  assert.equal(last.alive, true)
  assert.equal(r.winner, 'spy')
})
test('An eliminated Ghost wins alone with either language, including a close spelling', () => {
  for (const answer of ['RED BEAN!', 'dau do', 'red bena']) {
    const r = game(5, { blank: true })
    r.words = { cat: 0, common: ['Red bean', 'Đậu đỏ'], odd: ['Green bean', 'Đậu xanh'] }
    vote(r)
    const blank = role(r, 'blank')
    eject(r, blank)
    assert.equal(r.phase, 'guess')
    assert.equal(r.view(blank).guesser, blank.id)
    assert.throws(() => r.act(r.alive[0], 'guess', answer), /invalid/)
    assert.throws(() => r.act(blank, 'guess', '   '), /empty/)
    r.act(blank, 'guess', answer)
    assert.equal(r.phase, 'end')
    assert.equal(r.winner, 'blank')
    assert.equal(r.deadline, 0)
    for (const p of r.players) assert.equal(p.score, p === blank ? 3 : 0)
    assert.throws(() => r.act(blank, 'guess', answer), /invalid/)
  }
})
test('Wrong or expired blank guesses return to normal play after 45 seconds at most', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 10000 })
  for (const expired of [false, true]) {
    const r = game(5, { blank: true })
    vote(r)
    const blank = role(r, 'blank')
    eject(r, blank)
    assert.equal(r.deadline, Date.now() + 45000)
    if (expired) {
      t.mock.timers.tick(44999)
      assert.equal(r.timeout(), false)
      t.mock.timers.tick(1)
      assert.equal(r.timeout(), true)
    } else r.act(blank, 'guess', r.words.odd[0])
    assert.equal(r.phase, 'recap')
    assert.equal(r.deadline, 0)
    assert.throws(() => r.act(blank, 'guess', r.words.common[1]), /invalid/)
  }
})
test('Only the host can reveal roles and points at game end, once per game', () => {
  const r = lobby(5)
  assert.throws(() => host(r, 'revealRoles'), /invalid/)
  for (let round = 1; round <= 2; round++) {
    const previous = r.players.map((p) => p.score)
    host(r, 'start')
    assert.throws(() => host(r, 'revealRoles'), /invalid/)
    const spy = role(r, 'spy')
    vote(r)
    eject(r, spy)
    const watcher = join(r, 'Watcher')
    assert.throws(() => r.act(r.players[1], 'revealRoles'), /host/)
    for (const p of r.players) {
      const view = r.view(p)
      assert.equal(view.rolesRevealed, false)
      assert.equal(view.winner, 'civil')
      assert.deepEqual(view.words, r.words)
      assert.equal(view.secret?.role ?? null, null)
      assert.ok(view.players.every((q) => !('role' in q) && !('points' in q)))
      assert.deepEqual(
        view.players.map((q) => q.score),
        [...previous, 0],
      )
    }
    host(r, 'revealRoles')
    host(r, 'revealRoles')
    const view = r.view(watcher)
    assert.equal(view.rolesRevealed, true)
    assert.equal(r.view(spy).secret.role, 'spy')
    for (const [i, q] of view.players.slice(0, -1).entries()) {
      assert.equal(q.role, r.player(q.id).role)
      assert.equal(q.points, q.id === spy.id ? 0 : 1)
      assert.equal(q.score, previous[i] + q.points)
    }
    r.remove(watcher)
    host(r, 'reset')
    assert.equal(r.options.autoReveal, false)
  }
})
test('Revealing eliminated roles does not reveal every role. Skipping the reveal preserves scores', () => {
  const r = game(5, { reveal: true, mayor: true })
  const mayor = role(r, 'mayor')
  vote(r)
  eject(r, role(r, 'spy'))
  const view = r.view(mayor)
  assert.equal(view.history[0].role, 'spy')
  assert.equal(view.secret.role, 'mayor')
  assert.equal(view.rolesRevealed, false)
  assert.ok(view.players.every((q) => !('role' in q) && q.score === 0))
  host(r, 'reset')
  assert.equal(r.view(mayor).players.find((q) => q.id === mayor.id).score, 1)
})
test('Eliminating the last spy awards the civilian team even if a civilian was voted out earlier', () => {
  const r = game(5, { reveal: false, autoReveal: true })
  const civilian = role(r, 'civil'),
    spy = role(r, 'spy')
  vote(r)
  eject(r, civilian)
  assert.equal(r.phase, 'recap')
  assert.equal(r.history[0].role, null)
  assert.throws(() => r.act(civilian, 'chat', 'hello'), /spectate/)
  vote(r)
  assert.throws(() => r.act(civilian, 'vote', spy.id), /invalid/)
  assert.throws(() => r.act(spy, 'vote', civilian.id), /invalid/)
  eject(r, spy)
  const view = r.view(spy)
  assert.equal(view.phase, 'end')
  assert.equal(view.rolesRevealed, true)
  assert.equal(view.winner, 'civil')
  assert.deepEqual(view.words, r.words)
  for (const p of view.players) {
    assert.equal(p.role, r.player(p.id).role)
    assert.equal(p.score, p.id === spy.id ? 0 : 1)
    assert.equal(p.score, p.points)
  }
  host(r, 'reset')
  assert.equal(r.phase, 'lobby')
  assert.equal(civilian.score, 1)
  assert.equal(civilian.role, null)
  assert.ok(!('words' in r.view(civilian)))
  host(r, 'clear')
  assert.ok(r.players.every((p) => p.score === 0))
  host(r, 'start')
  assert.equal(r.game, 2)
  assert.equal(r.used.size, 2)
  assert.deepEqual(r.history, [])
})
test('Spies and the blank share victory at parity', () => {
  const r = game(5, { blank: true })
  vote(r)
  eject(r, role(r, 'civil'))
  assert.equal(r.winner, 'spy')
  for (const p of r.players) assert.equal(p.score, ['spy', 'blank'].includes(p.role) ? 1 : 0)
})
test('Lobby chat retains the latest 60 messages, and clears when a match starts', () => {
  const r = lobby(3)
  const p = r.players[0]
  assert.throws(() => r.act(p, 'chat', '   '), /empty/)
  for (let n = 0; n < 65; n++) r.act(p, 'chat', 'message ' + n)
  assert.equal(r.chat.length, 60)
  assert.equal(r.chat[0].text, 'message 5')
  r.act(p, 'chat', 'x'.repeat(300))
  assert.equal(r.chat.at(-1).text.length, 240)
  host(r, 'start')
  assert.deepEqual(r.chat, [])
})
test('Removing a host transfers control. Removing the current speaker steps past their turn', () => {
  const r = lobby(8, { spies: 1 })
  r.remove(r.players[0])
  assert.equal(r.host, r.players[0].id)
  host(r, 'start')
  ready(r)
  const speaker = r.player(r.turn)
  const next = r.queue[0]
  r.remove(speaker)
  if (speaker.role === 'spy') assert.equal(r.winner, 'civil')
  else {
    assert.equal(r.turn, next)
    assert.equal(r.phase, 'clues')
  }
  assert.ok(r.player(r.host))
})
test('Removing a player who has received votes frees those ballots', () => {
  const r = game(6)
  vote(r)
  const target = role(r, 'civil'),
    spy = role(r, 'spy')
  r.act(spy, 'vote', target.id)
  r.remove(target)
  assert.equal(spy.vote, null)
  assert.equal(r.phase, 'vote')
  eject(r, spy)
  assert.equal(r.winner, 'civil')
})
test('Removing the eliminated blank during a final guess ends the wait immediately', () => {
  const r = game(5, { blank: true })
  vote(r)
  const blank = role(r, 'blank')
  eject(r, blank)
  assert.equal(r.phase, 'guess')
  r.remove(blank)
  assert.equal(r.phase, 'recap')
  assert.equal(r.deadline, 0)
})

test('A Saboteur replaces one spy, even in a three-player game, and counts towards parity', () => {
  const r = game(3, { guardian: true, oracle: true, saboteur: true })
  assert.deepEqual(counts(r.options, 3), { spy: 1, civil: 0 })
  const saboteur = role(r, 'saboteur')
  for (const p of r.alive) {
    const card = r.view(p).secret
    assert.equal(card.role, p.role)
    assert.deepEqual(card.word, p === saboteur ? r.words.odd : r.words.common)
  }
  vote(r)
  eject(r, role(r, 'guardian'))
  assert.equal(r.winner, 'spy')
  assert.equal(saboteur.score, 1)
  assert.throws(() => game(3, { guardian: true, gambler: true, oracle: true }), /balance/)
})

test('The Detective sees a Saboteur as a spy, and eliminating the last Saboteur beats Ghost', () => {
  const r = game(7, { spies: 2, saboteur: true, blank: true, detective: true })
  const detective = role(r, 'detective')
  const saboteur = role(r, 'saboteur')
  discuss(r)
  r.act(detective, 'scan', saboteur.id)
  assert.deepEqual(r.view(detective).secret.scan, { name: saboteur.name, match: false })
  ready(r)
  eject(r, role(r, 'spy'))
  assert.equal(r.phase, 'recap')
  vote(r)
  eject(r, saboteur)
  assert.equal(r.winner, 'civil')
  assert.ok(role(r, 'blank').alive)
})

test('Only Oracle sees a fixed civilian ally, excluding Jester, spies, Ghost and self', () => {
  const r = game(5, { oracle: true, jester: true, saboteur: true, blank: true, guardian: true })
  const oracle = role(r, 'oracle')
  const guardian = role(r, 'guardian')
  for (const p of r.alive) assert.equal(r.view(p).secret.ally, p === oracle ? guardian.name : null)
  vote(r)
  eject(r, guardian)
  assert.equal(r.view(oracle).secret.ally, guardian.name)
  const alone = game(3, { oracle: true, jester: true })
  assert.equal(alone.view(role(alone, 'oracle')).secret.ally, null)
})

test('Discussion powers are private, once per game, and only target another living player', () => {
  const r = game(7, { guardian: true, saboteur: true, gambler: true, oracle: true })
  const target = role(r, 'oracle')
  const actions = [
    [role(r, 'guardian'), 'protect'],
    [role(r, 'saboteur'), 'sabotage'],
    [role(r, 'gambler'), 'predict'],
  ]
  for (const [actor, action] of actions) {
    assert.equal(r.view(actor).secret.power, null)
    assert.throws(() => r.act(actor, action, target.id), /invalid/)
  }
  const lost = role(r, 'civil')
  vote(r)
  eject(r, lost)
  discuss(r)
  for (const [actor, action] of actions) {
    assert.throws(() => r.act(target, action, actor.id), /invalid/)
    for (const id of [actor.id, lost.id, 'missing'])
      assert.throws(() => r.act(actor, action, id), /invalid/)
    r.act(actor, action, target.id)
    assert.deepEqual(r.view(actor).secret.power, { name: target.name, round: 2 })
    assert.throws(() => r.act(actor, action, target.id), /invalid/)
  }
  const view = r.view(target)
  assert.equal(view.secret.power, null)
  for (const p of view.players) for (const key of ['power', 'targetId', 'ally']) assert.ok(!(key in p))
  host(r, 'skipVote')
  assert.equal(r.view(role(r, 'gambler')).secret.power.correct, false)
  discuss(r)
  for (const [actor, action] of actions) assert.throws(() => r.act(actor, action, target.id), /invalid/)
  host(r, 'reset')
  for (const p of r.players) assert.ok(!p.power && !p.ally && !p.targetId)
  host(r, 'start')
  for (const p of r.players) assert.equal(r.view(p).secret.power, null)
})

test('Guardian blocks Ghost and Jester before their special effects, including in a runoff', () => {
  for (const chosen of ['blank', 'jester']) {
    const r = game(5, { guardian: true, gambler: true, [chosen]: true, reveal: true })
    const guardian = role(r, 'guardian')
    const gambler = role(r, 'gambler')
    const target = role(r, chosen)
    discuss(r)
    r.act(guardian, 'protect', target.id)
    r.act(gambler, 'predict', target.id)
    ready(r)
    r.act(guardian, 'vote', target.id)
    r.act(target, 'abstain')
    host(r)
    assert.deepEqual(r.runoff, [target.id])
    assert.ok(!('correct' in r.view(gambler).secret.power))
    r.act(guardian, 'vote', target.id)
    host(r)
    assert.equal(r.phase, 'recap')
    assert.equal(r.history[0].savedName, target.name)
    for (const key of ['name', 'role', 'avatar', 'id']) assert.ok(!(key in r.history[0]))
    assert.equal(target.alive, true)
    assert.equal(r.view(gambler).secret.power.correct, false)
    vote(r)
    eject(r, target)
    assert.equal(r.phase, chosen === 'blank' ? 'guess' : 'end')
    assert.equal(r.view(gambler).secret.power.correct, false)
  }
})

test('Sabotage cancels a Mayor’s entire ballot for a round, including Skip and a runoff', () => {
  const r = game(5, { mayor: true, saboteur: true })
  const saboteur = role(r, 'saboteur')
  const mayor = role(r, 'mayor')
  const target = role(r, 'civil')
  discuss(r)
  r.act(saboteur, 'sabotage', mayor.id)
  ready(r)
  r.act(mayor, 'abstain')
  r.act(saboteur, 'vote', target.id)
  r.act(target, 'abstain')
  assert.equal(r.view(mayor).secret.vote, 'abstain')
  assert.deepEqual(r.view(target).history, [])
  host(r)
  assert.deepEqual(r.runoff, [target.id])
  r.act(mayor, 'vote', target.id)
  r.act(saboteur, 'abstain')
  host(r)
  assert.deepEqual(r.history[0], { round: 1, abstained: 1, skipped: true, sabotaged: true, totals: [] })
  vote(r)
  r.act(mayor, 'vote', target.id)
  host(r)
  assert.deepEqual(r.history[1].totals, [{ name: target.name, count: 2 }])
  assert.ok(!r.history[1].sabotaged)
})

test('Only actual canceled ballots reveal sabotage and a canceled lone ballot eliminates nobody', () => {
  for (const canceled of [false, true]) {
    const r = game(3, { saboteur: true })
    const saboteur = role(r, 'saboteur')
    const target = role(r, 'civil')
    discuss(r)
    r.act(saboteur, 'sabotage', target.id)
    ready(r)
    assert.throws(() => host(r), /novote/)
    r.act(canceled ? target : saboteur, 'abstain')
    host(r)
    assert.equal(r.phase, 'recap')
    assert.equal(r.alive.length, 3)
    assert.equal(!!r.history[0].sabotaged, canceled)
    assert.equal(r.history[0].skipped, !canceled)
    assert.deepEqual(r.history[0].totals, [])
  }
})

test('A correct Gambler prediction privately shields one vote and leaves team scoring unchanged', () => {
  for (const win of [false, true]) {
    const r = game(4, { gambler: true, reveal: true })
    const gambler = role(r, 'gambler')
    const target = role(r, 'civil')
    const spy = role(r, 'spy')
    discuss(r)
    r.act(gambler, 'predict', target.id)
    ready(r)
    eject(r, target)
    assert.equal(r.view(gambler).secret.power.correct, true)
    assert.equal(r.view(gambler).secret.power.shield, true)
    assert.equal(gambler.score, 0)
    const publicGambler = r.view(spy).players.find((p) => p.id === gambler.id)
    assert.ok(!('shield' in publicGambler) && !('power' in publicGambler))
    vote(r)
    eject(r, gambler)
    assert.equal(r.phase, 'recap')
    assert.equal(gambler.alive, true)
    assert.equal(r.view(gambler).secret.power.shield, false)
    const save = r.view(spy).history.at(-1)
    assert.equal(save.savedName, gambler.name)
    for (const key of ['name', 'role', 'avatar', 'id', 'shield', 'power']) assert.ok(!(key in save))
    vote(r)
    eject(r, win ? spy : gambler)
    assert.equal(r.phase, 'end')
    assert.equal(r.winner, win ? 'civil' : 'spy')
    assert.equal(gambler.alive, win)
    assert.equal(gambler.score, win ? 1 : 0)
    assert.equal(r.view(gambler).secret.power.correct, true)
    assert.equal(r.view(gambler).secret.power.shield, false)
  }
})

test('Guardian protection, skips and tied votes preserve a Gambler shield until it is needed', () => {
  const r = game(5, { gambler: true, guardian: true })
  const gambler = role(r, 'gambler')
  const guardian = role(r, 'guardian')
  const target = role(r, 'civil')
  discuss(r)
  r.act(gambler, 'predict', target.id)
  ready(r)
  eject(r, target)
  discuss(r)
  r.act(guardian, 'protect', gambler.id)
  ready(r)
  eject(r, gambler)
  assert.equal(r.history.at(-1).savedName, gambler.name)
  assert.equal(r.view(gambler).secret.power.shield, true)
  vote(r)
  for (const p of r.alive) r.act(p, 'abstain')
  assert.equal(r.history.at(-1).skipped, true)
  assert.equal(r.view(gambler).secret.power.shield, true)
  vote(r)
  tiedBallot(r)
  tiedBallot(r)
  assert.equal(r.phase, 'recap')
  assert.equal(r.view(gambler).secret.power.shield, true)
  vote(r)
  r.act(guardian, 'vote', gambler.id)
  r.act(gambler, 'abstain')
  host(r)
  assert.deepEqual(r.runoff, [gambler.id])
  assert.equal(r.view(gambler).secret.power.shield, true)
  r.act(guardian, 'vote', gambler.id)
  host(r)
  assert.equal(r.history.at(-1).savedName, gambler.name)
  assert.equal(r.view(gambler).secret.power.shield, false)
  assert.equal(gambler.alive, true)
})

test('Ties, skips and removals never reward a prediction', () => {
  for (const outcome of ['tie', 'skip', 'remove']) {
    const r = game(4, { gambler: true })
    const gambler = role(r, 'gambler')
    const target = role(r, 'spy')
    discuss(r)
    r.act(gambler, 'predict', target.id)
    ready(r)
    if (outcome === 'remove') r.remove(target)
    else {
      if (outcome === 'tie') {
        tiedBallot(r)
        tiedBallot(r)
      } else for (const p of r.alive) r.act(p, 'abstain')
      vote(r)
      eject(r, target)
    }
    assert.equal(r.winner, 'civil')
    assert.equal(r.view(gambler).secret.power.correct, false)
    assert.ok(!r.view(gambler).secret.power.shield)
    assert.equal(gambler.score, 1)
  }
})

test('A decisive prediction earns only the team point and spectators receive none', () => {
  const r = game(4, { gambler: true, saboteur: true })
  const gambler = role(r, 'gambler')
  const target = role(r, 'saboteur')
  const watcher = join(r, 'Watcher')
  discuss(r)
  r.act(gambler, 'predict', target.id)
  ready(r)
  eject(r, target)
  assert.equal(r.winner, 'civil')
  assert.equal(r.view(gambler).secret.power.correct, true)
  assert.ok(r.view(watcher).players.every((p) => p.score === 0 && !('points' in p)))
  host(r, 'revealRoles')
  const result = r.view(watcher)
  assert.equal(result.players.find((p) => p.id === gambler.id).points, 1)
  assert.equal(result.players.find((p) => p.id === watcher.id).points, 0)
  assert.ok(result.players.every((p) => !('power' in p)))
})
