import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mixes } from '../mixes.js'
import { NightRoom } from '../night.js'
import { StarRoom } from '../star.js'
import { DoubleRoom } from '../double.js'
import { games } from '../catalog.js'

function setup(mode, n) {
  const room =
    mode === 'double-trouble'
      ? new DoubleRoom('CODES')
      : mode === 'starfall-crew'
        ? new StarRoom('CODES')
        : new NightRoom('CODES', mode)
  for (let i = 1; i <= n; i++) room.join('Guest ' + i, i).socket = true
  return room
}
// Play through normal actions on shuffled deals. Only choices available to
// the acting seat are used. A stalled phase or a leaked score fails the run.
function playMatch(room) {
  let steps = 0
  const host = room.player(room.host)
  while (room.phase !== 'end') {
    assert.ok(++steps < 200, room.mode + ' stalled in ' + room.phase)
    const seats = room.alive
    switch (room.phase) {
      case 'reveal':
      case 'recap':
        room.act(host, 'advance', room.phase)
        break
      case 'night':
        for (const p of seats) room.act(p, 'night', room.targets(p)[0] || 'skip')
        break
      case 'clues':
        while (room.phase === 'clues') room.act(room.player(room.turn), 'clue', { kind: 'voice' })
        break
      case 'discuss':
        if (room.mode === 'starfall-crew') {
          room.act(
            room.player(room.captain),
            'propose',
            seats.slice(0, room.route[room.round - 1]).map((p) => p.id),
          )
        } else {
          if (room.mode === 'double-trouble') {
            for (const [i, p] of seats.entries()) room.act(p, 'signal', seats[(i + 1) % seats.length].id)
          }
          room.act(host, 'advance', 'discuss')
        }
        break
      case 'vote': {
        const target = room.runoff?.[0] || seats.at(-1).id
        for (const p of seats) {
          if (p.id === target) room.act(p, 'abstain')
          else room.act(p, 'vote', target)
        }
        break
      }
      case 'ballot':
        for (const p of seats) room.act(p, 'ballot', p.role === 'envoy' && !p.spent ? 'boost' : 'yes')
        break
      case 'mission':
        for (const id of room.team) {
          const p = room.player(id)
          const card =
            p.role === 'navigator' && !p.spent ? 'scan' : room.view(p).secret.raider ? 'sabotage' : 'fly'
          room.act(p, 'mission', card)
        }
        break
      default:
        assert.fail('unexpected phase ' + room.phase)
    }
  }
  assert.ok(room.winner)
  assert.ok(room.view(host).players.every((p) => p.score === 0 && !p.role))
  room.act(host, 'revealRoles')
  const revealed = room.view(host).players
  assert.ok(revealed.every((p) => p.role && Number.isInteger(p.points) && p.points === p.score))
  room.act(host, 'reset')
  assert.equal(room.phase, 'lobby')
  assert.deepEqual(
    room.view(host).players.map((p) => p.score),
    revealed.map((p) => p.score),
  )
  assert.ok(!room.view(host).secret)
  room.act(host, 'start')
  assert.equal(room.phase, 'reveal')
  assert.equal(room.game, 2)
}
for (const [mode, list] of Object.entries(mixes)) {
  test(mode + ' starts with its existing Classic lineup', () => {
    const room = setup(mode, games[mode].min)
    for (const [key, value] of Object.entries(list[0].options))
      assert.equal(room.options[key], value, key)
  })
  for (const mix of list)
    test(mode + ' · ' + mix.name[0] + ' finishes and replays at every advertised party size', () => {
      const aliases =
        mode === 'werewolf'
          ? { investigator: 'seer', guard: 'protector', extra: 'hunter' }
          : { investigator: 'detective', guard: 'doctor', extra: 'witness' }
      assert.ok(mix.min >= games[mode].min && mix.min <= 20)
      for (let n = mix.min; n <= 20; n++) {
        const room = setup(mode, n)
        room.settings({ ...room.options, ...mix.options })
        room.start()
        assert.equal(room.alive.length, n)
        const names = room.players.map((p) => p.special || p.role)
        for (const [k, v] of Object.entries(mix.options)) {
          if (k === 'enemies') continue
          const count = names.filter((role) => role === (aliases[k] || k)).length
          assert.equal(count, v ? (k === 'twins' ? 2 : 1) : 0, n + ' seats ' + k)
        }
        const viewer = room.players[0]
        assert.ok(room.view(viewer).players.every((q) => !q.special && !q.role))
        playMatch(room)
      }
      if (mix.min > games[mode].min) {
        const room = setup(mode, mix.min - 1)
        room.settings({ ...room.options, ...mix.options })
        assert.throws(() => room.start(), /balance/)
      }
    })
}
