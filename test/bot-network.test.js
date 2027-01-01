import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { after, before, describe, test } from 'node:test'
import { io } from 'socket.io-client'

let server, url
before(async () => {
  server = spawn(process.execPath, ['server.js'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const [line] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(15000) })
  const port = line.toString().match(/listening on (\d+)/)?.[1]
  assert.ok(Number(port), line.toString())
  url = 'http://127.0.0.1:' + port
})
after(async () => {
  if (server?.exitCode === null && !server.signalCode) {
    const exit = once(server, 'exit')
    server.kill()
    await exit
  }
})

// Separate transports let us check the real recipient of every private update.
async function device(t) {
  const socket = io(url, { forceNew: true, reconnection: false, transports: ['websocket'] })
  t.after(() => {
    socket.disconnect()
  })
  const states = []
  socket.on('state', (s) => states.push(s))
  await once(socket, 'connect', { signal: AbortSignal.timeout(5000) })
  const request = (action, data = null) => socket.timeout(5000).emitWithAck('do', action, data)
  return {
    socket,
    states,
    request,
    get state() {
      return states.at(-1)
    },
    async enter(action, data) {
      this.seat = await request(action, data)
      assert.ok(this.seat.token, action + ' ' + this.seat.error)
      await this.wait((s) => s.code === this.seat.code)
      this.id = this.state.me
      return this
    },
    async act(action, data, error) {
      assert.deepEqual(await request(action, data), error ? { error } : {}, action)
    },
    async wait(match, ms = 12000) {
      const signal = AbortSignal.timeout(ms)
      while (!this.state || !match(this.state)) {
        await once(socket, 'state', { signal })
      }
    },
  }
}
const create = async (t, mode = 'hub') =>
  (await device(t)).enter('create', { mode, name: 'Mochi', avatar: 1 })
const join = async (t, host, name = 'Mai') =>
  (await device(t)).enter('join', { code: host.seat.code, name, avatar: 2 })
const bots = (state) => state.players.filter((p) => p.bot)
const find = (s, id) => s.players.find((p) => p.id === id)

function privateSeats(s) {
  for (const p of s.players) {
    for (const key of [
      'socket',
      'token',
      'word',
      'role',
      'secret',
      'vote',
      'target',
      'reports',
      'power',
    ])
      assert.ok(!(key in p), 'Unexpected ' + key + ' on ' + p.name)
  }
}

// Rooms are independent. Run normal turns during the real host disconnect grace period.
describe('Bot rooms over Socket.IO', { concurrency: true }, () => {
  test('only hosts can add, kick and clear bots or assign a room nickname', async (t) => {
    const host = await create(t)
    const guest = await join(t, host)
    await guest.act('addBots', 2, 'host')
    await host.act('addBots', 2)
    await guest.wait((s) => bots(s).length === 2)
    const [a, b] = bots(guest.state)
    assert.ok(a.online && b.online)
    privateSeats(guest.state)
    assert.equal(new Set(guest.state.players.map((p) => p.name.toLowerCase())).size, 4)
    assert.equal(new Set(guest.state.players.map((p) => p.avatar)).size, 4)
    await guest.act('addBots', 0, 'host')
    await guest.act('kick', a.id, 'host')
    await guest.act('renameSeat', { id: a.id, name: 'Cat' }, 'host')
    await host.act('renameSeat', { id: a.id, name: ' MAI ' }, 'taken')
    await host.act('renameSeat', { id: a.id, name: '  ' }, 'name')
    await host.act('renameSeat', { id: host.id, name: 'New' }, 'invalid')
    await host.act('renameSeat', { id: a.id, name: '  Cún  ' })
    await guest.wait((s) => find(s, a.id)?.name === 'Cún')
    assert.equal(find(guest.state, a.id).bot, true)
    await host.act('renameSeat', { id: guest.id, name: 'Mai Anh' })
    await guest.wait((s) => find(s, guest.id).roomAlias)
    assert.equal(find(guest.state, guest.id).name, 'Mai Anh')
    assert.equal(find(host.state, guest.id).roomAlias, undefined)
    await guest.act('profile', { name: 'Bảo', avatar: 5 })
    await host.wait((s) => find(s, guest.id).name === 'Bảo')
    assert.equal(find(guest.state, guest.id).roomAlias, undefined)
    await host.act('kick', a.id)
    await guest.wait((s) => !find(s, a.id))
    assert.deepEqual(
      bots(guest.state).map((p) => p.id),
      [b.id],
    )
    await host.act('addBots', 0)
    await guest.wait((s) => !bots(s).length)
    assert.deepEqual(
      guest.state.players.map((p) => p.id),
      [host.id, guest.id],
    )
  })

  test('bot limits include reserved human seats, and bots cannot be resumed or inherit a room', async (t) => {
    const host = await create(t)
    const { code } = host.seat
    for (const bad of [-1, 20, 1.5, '2', null]) await host.act('addBots', bad, 'invalid')
    const guest = await join(t, host)
    guest.socket.disconnect()
    await host.wait((s) => find(s, guest.id)?.online === false)
    await host.act('addBots', 19, 'full')
    await host.act('addBots', 18)
    assert.equal(host.state.players.length, 20)
    const bot = bots(host.state)[0]
    const other = await device(t)
    await other.act('resume', { code, token: bot.id }, 'expired')
    await other.act('join', { code, name: 'Too many' }, 'full')
    const back = await other.enter('resume', guest.seat)
    assert.equal(back.id, guest.id)
    assert.equal(back.state.players.length, 20)
    await back.act('leave')
    await host.act('leave')
    await other.act('join', { code, name: 'Empty' }, 'missing')
  })

  test('bots keep their seats and names through all games but cannot receive host rights', async (t) => {
    const host = await create(t)
    await host.act('addBots', 3)
    const bot = bots(host.state)[0]
    await host.act('renameSeat', { id: bot.id, name: 'Đậu' })
    const seats = bots(host.state)
    const guest = await join(t, host)
    for (const mode of [
      'starfall-crew',
      'werewolf',
      'double-trouble',
      'midnight-manor',
      'oddword',
      'hub',
    ]) {
      await host.act('switchGame', { from: host.state.mode || 'oddword', mode })
      await guest.wait((s) => (s.mode || 'oddword') === mode)
      await host.act('transfer', bot.id, 'invalid')
      assert.equal(guest.state.host, host.id)
      assert.equal(guest.state.code, host.seat.code)
      assert.equal(guest.state.secret, undefined)
      assert.deepEqual(bots(guest.state), seats)
      privateSeats(guest.state)
    }
    await host.act('leave')
    await guest.wait((s) => s.host === guest.id)
    await guest.act('addBots', 0)
    assert.equal(guest.state.players.length, 1)
  })

  test('the disconnect grace period passes control to the next human and keeps both seats resumable', async (t) => {
    const host = await create(t)
    await host.act('addBots', 2)
    const guest = await join(t, host)
    await host.act('renameSeat', { id: guest.id, name: 'Cá Mập' })
    await guest.wait((s) => find(s, guest.id).roomAlias)
    guest.socket.disconnect()
    await host.wait((s) => find(s, guest.id)?.online === false)
    await host.act('switchGame', { from: 'hub', mode: 'werewolf' })
    const next = await (await device(t)).enter('resume', guest.seat)
    assert.equal(next.id, guest.id)
    assert.equal(next.state.mode, 'werewolf')
    assert.equal(find(next.state, guest.id).roomAlias, true)
    assert.equal(find(next.state, guest.id).name, 'Cá Mập')
    host.socket.disconnect()
    await next.wait((s) => !find(s, host.id).online)
    assert.equal(next.state.host, host.id)
    await next.wait((s) => s.host === guest.id, 25000)
    assert.ok(next.states.every((s) => !find(s, s.host)?.bot))
    const back = await (await device(t)).enter('resume', host.seat)
    assert.equal(back.id, host.id)
    assert.equal(back.state.host, guest.id)
    assert.equal(back.state.players.length, 4)
    await back.act('addBots', 1, 'host')
    await next.act('addBots', 0)
    await back.wait((s) => !bots(s).length)
  })

  test('bots ready up and give bilingual clues without exposing hands to a new spectator', async (t) => {
    const host = await create(t, 'oddword')
    await host.act('addBots', 2)
    const ids = bots(host.state).map((p) => p.id)
    await host.act('start')
    const observer = await join(t, host)
    await host.act('addBots', 0, 'invalid')
    await host.act('renameSeat', { id: ids[0], name: 'Late' }, 'invalid')
    await host.wait((s) => bots(s).every((p) => p.ready))
    await host.act('ready')
    await host.wait((s) => s.turn === host.id)
    await host.act('clue', { kind: 'voice' })
    await observer.wait((s) => s.phase === 'discuss')
    const clues = observer.state.clues.filter((c) => ids.includes(c.id))
    assert.deepEqual(new Set(clues.map((c) => c.id)), new Set(ids))
    for (const clue of clues) {
      assert.equal(clue.kind, 'text')
      assert.ok(clue.text?.trim() && clue.translation?.trim())
    }
    for (const s of observer.states) {
      assert.equal(s.secret, null)
      assert.equal(s.words, undefined)
      privateSeats(s)
    }
  })

  test('secret bot moves at night resolve without intermediate updates to spectators', async (t) => {
    const host = await create(t, 'midnight-manor')
    await host.act('addBots', 3)
    await host.act('start')
    const watcher = await join(t, host)
    await host.act('advance', 'reveal')
    await watcher.wait((s) => s.phase === 'night')
    await host.act('night', 'skip')
    await watcher.wait((s) => s.phase === 'discuss')
    assert.equal(watcher.states.filter((s) => s.phase === 'night').length, 1)
    assert.equal(watcher.state.history.length, 1)
    assert.equal(watcher.state.history[0].type, 'night')
    for (const s of watcher.states) {
      assert.equal(s.secret, null)
      privateSeats(s)
    }
  })
})
