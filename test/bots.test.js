import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Room } from '../game.js'
import { DoubleRoom } from '../double.js'
import { StarRoom } from '../star.js'
import { NightRoom } from '../night.js'
import { changeBots, runBots } from '../bots.js'
import { mixes } from '../mixes.js'
function create(mode, size, opts) {
  const r =
    mode === 'starfall-crew'
      ? new StarRoom('SOLO')
      : mode === 'double-trouble'
        ? new DoubleRoom('SOLO')
        : mode === 'oddword'
          ? new Room('SOLO')
          : new NightRoom('SOLO', mode)
  const host = r.join('Mochi', 26)
  host.socket = new Set()
  changeBots(r, host, size - 1)
  r.settings({ ...r.options, ...opts })
  return r
}
const prompt = (r) =>
  [r.game, r.round, r.phase, r.turn, r.history?.length, r.runoff?.join(',')].join('/')
function human(r, h) {
  if (r.phase === 'recap') return r.act(h, 'advance', 'recap')
  if (r.phase === 'guess' && r.out === h.id) return r.act(h, 'guess', 'unknown')
  if (!h.alive) return
  if (r.phase === 'reveal' || (r.phase === 'discuss' && r.mode !== 'starfall-crew')) {
    if (!h.ready) r.act(h, 'ready')
  } else if (r.phase === 'night' && !h.target) r.act(h, 'night', r.targets(h)[0] || 'skip')
  else if (r.phase === 'clues' && r.turn === h.id) r.act(h, 'clue', { kind: 'voice' })
  else if (r.phase === 'vote' && !h.vote) {
    const option = r.alive.find((p) => p !== h && (!r.runoff || r.runoff.includes(p.id)))
    r.act(h, option ? 'vote' : 'abstain', option?.id)
  } else if (r.phase === 'discuss' && r.captain === h.id)
    r.act(
      h,
      'propose',
      r.alive.slice(0, r.route[r.round - 1]).map((p) => p.id),
    )
  else if (r.phase === 'ballot' && !h.vote) r.act(h, 'ballot', 'yes')
  else if (r.phase === 'mission' && r.team.includes(h.id) && !r.cards.has(h.id))
    r.act(h, 'mission', 'fly')
}
function match(r) {
  const h = r.player(r.host)
  r.act(h, 'start')
  const notify = (room, recipients) => {
    if (!recipients) return
    for (const q of recipients) assert.equal(room.secret(q).team, 'evil')
  }
  for (let i = 0; i < 1600 && r.phase !== 'end'; i++) {
    human(r, h)
    runBots(r, i * 5000, prompt(r), notify)
  }
  assert.equal(r.phase, 'end', 'stalled in ' + r.phase + ' round ' + r.round)
  assert.ok(r.winner)
  for (const clue of r.clues || [])
    if (clue.id !== h.id) {
      assert.ok(clue.text && clue.translation)
      assert.equal(clue.kind, 'text')
    }
  assert.ok(r.view(h).players.every((p) => !p.role))
  r.act(h, 'revealRoles')
  assert.ok(r.view(h).players.every((p) => p.role))
  r.act(h, 'reset')
  assert.equal(r.host, h.id)
}
for (const mode of ['oddword', ...Object.keys(mixes)]) {
  test('solo host and bots complete ' + mode + ' at minimum and full tables', () => {
    for (const mix of mixes[mode] || [{ min: 3, options: {} }]) {
      for (const size of [mix.min, 20]) match(create(mode, size, mix.options))
    }
    const full = create(mode, 20, {})
    for (const key in full.options)
      if (typeof full.options[key] === 'boolean' && !['autoReveal', 'reveal'].includes(key))
        full.options[key] = true
    full.settings({ ...full.options })
    match(full)
    match(full)
  })
}
test('adding and removing bots preserves human seats and unique profiles, even at capacity', () => {
  const room = create('oddword', 20, {})
  const [h, bot] = room.players
  assert.equal(new Set(room.players.map((p) => p.name)).size, 20)
  assert.equal(new Set(room.players.map((p) => p.avatar)).size, 20)
  assert.throws(() => room.act(h, 'transfer', bot.id), /invalid/)
  assert.throws(() => changeBots(room, bot, 0), /host/)
  assert.throws(() => changeBots(room, h, 1), /full/)
  assert.throws(() => changeBots(room, h, -1), /invalid/)
  room.start()
  assert.throws(() => changeBots(room, h, 0), /invalid/)
  h.socket = null
  runBots(room, 1000, prompt(room), assert.fail)
  runBots(room, 6000, prompt(room), assert.fail)
  assert.ok(room.players.every((p) => !p.ready))
  room.act(h, 'reset')
  changeBots(room, h, 0)
  assert.deepEqual(room.players, [h])
})

test('A wolf bot shows a private vote before locking and can follow its partner', () => {
  const room = create('werewolf', 8, {})
  room.start()
  const human = room.player(room.host)
  const wolves = room.players.filter((q) => q.role === 'wolf')
  if (!wolves.includes(human)) {
    const other = wolves[0]
    ;[other.role, human.role] = [human.role, other.role]
  }
  const mate = room.players.find((q) => q !== human && q.role === 'wolf')
  room.advance()
  const notify = (r, recipients) => assert.deepEqual(recipients, [human])
  runBots(room, 0, prompt(room), assert.fail)
  runBots(room, 1800, prompt(room), assert.fail)
  runBots(room, 3900, prompt(room), notify)
  const preview = room.secret(human).pack.members.find((m) => m.id === mate.id)
  assert.equal(preview.locked, false)
  assert.ok(room.targets(human).includes(preview.pick))
  const alternate = room.targets(human).find((id) => id !== preview.pick)
  room.act(human, 'packPick', alternate)
  runBots(room, 7900, prompt(room), notify)
  assert.equal(mate.target, alternate)
  assert.equal(room.phase, 'night')
  assert.equal(room.secret(human).pack.winner, alternate)
})
