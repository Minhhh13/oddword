import test from 'node:test'
import assert from 'node:assert/strict'
import { Room } from '../game.js'
import { NightRoom } from '../night.js'
import { DoubleRoom } from '../double.js'
import { StarRoom } from '../star.js'

test('Every preset has two short labels and only the canonical fallback reaches history', () => {
  const r = new Room('QC123')
  const p = r.join('Thu', 8)
  assert.deepEqual(globalThis.quickPhrases.ready, ["I'm ready!", 'Sẵn sàng!'])
  for (const [phrase, labels] of Object.entries(globalThis.quickPhrases)) {
    assert.equal(labels.length, 2)
    for (const label of labels) assert.ok(label.trim() && label.length <= 24)
    r.act(p, 'chat', { phrase, text: 'Spoof', name: 'Host', avatar: 2, id: 'fake' })
    const { at, ...message } = r.chat.at(-1)
    assert.ok(Number.isFinite(at))
    assert.deepEqual(message, { name: p.name, id: p.id, avatar: p.avatar, phrase, text: labels[0] })
  }
  r.act(p, 'chat', ' ready ')
  assert.equal(r.chat.at(-1).text, 'ready')
  assert.ok(!('phrase' in r.chat.at(-1)))
})

test('Malformed and unknown phrase codes never appear in the room', () => {
  const r = new Room('QC123')
  const p = r.join('Lan', 0)
  for (const phrase of ['constructor', '__proto__', 'toString', '', 'unknown', ['ready'], null, 1, {}])
    assert.throws(() => r.act(p, 'chat', { phrase, text: 'hello' }), /invalid/)
  assert.deepEqual(r.chat, [])
})

test('All five games share history rules and block spectators, eliminated players and muted nights', () => {
  for (const r of [
    new Room('QC123'),
    new DoubleRoom('QC123'),
    new StarRoom('QC123'),
    new NightRoom('QC123', 'midnight-manor'),
    new NightRoom('QC123', 'werewolf'),
  ]) {
    for (let i = 0; i < 5; i++) r.join('Player ' + i, i).socket = true
    const [host, guest] = r.players
    const say = (p) => r.act(p, 'chat', { phrase: 'ready' })
    say(guest)
    r.act(host, 'chat', 'Hi!')
    assert.deepEqual(
      r.chat.map((m) => m.text),
      ["I'm ready!", 'Hi!'],
    )
    r.act(host, 'start')
    assert.deepEqual(r.chat, [])
    if (r instanceof NightRoom) assert.throws(() => say(guest), /invalid/)
    for (const p of r.alive) r.act(p, 'ready')
    if (r instanceof NightRoom) {
      assert.equal(r.phase, 'night')
      for (const p of r.alive) assert.throws(() => say(p), /invalid/)
      for (const p of r.alive) r.act(p, 'night', 'skip')
      assert.equal(r.phase, 'discuss')
    }
    say(guest)
    assert.throws(() => say(r.join('Viewer', 8)), /spectate/)
    guest.alive = false
    assert.throws(() => say(guest), /spectate/)
    assert.equal(r.chat.length, 1)
    r.act(host, 'reset')
    assert.deepEqual(r.chat, [])
  }
})
