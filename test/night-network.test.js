import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { io } from 'socket.io-client'

let server, url
before(async () => {
  server = spawn(process.execPath, ['server.js'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const [line] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(10000) })
  const port = line.toString().match(/listening on (\d+)/)?.[1]
  assert.ok(Number(port))
  url = 'http://127.0.0.1:' + port
})
after(async () => {
  if (server?.exitCode === null && !server.signalCode) {
    const closed = once(server, 'exit')
    server.kill()
    await closed
  }
})

async function seat(t, action, data) {
  const socket = io(url, { forceNew: true, reconnection: false, transports: ['websocket'] })
  t.after(() => socket.disconnect())
  const snapshots = []
  const send = (key, value = null) => socket.timeout(5000).emitWithAck('do', key, value)
  socket.on('state', (s) => snapshots.push(s))
  async function wait(predicate) {
    const signal = AbortSignal.timeout(5000)
    while (!predicate(snapshots.at(-1))) await once(socket, 'state', { signal })
  }
  await once(socket, 'connect', { signal: AbortSignal.timeout(5000) })
  const session = await send(action, data)
  assert.ok(session.token)
  await wait(Boolean)
  return {
    session,
    id: snapshots.at(-1).me,
    get state() {
      return snapshots.at(-1)
    },
    snapshots,
    send,
    wait,
    async act(key, value) {
      assert.deepEqual(await send(key, value), {}, key)
    },
  }
}

for (const mode of ['midnight-manor', 'werewolf']) {
  test(
    mode + ' room codes, private socket routing, second devices and the dawn broadcast',
    async (t) => {
      const host = await seat(t, 'create', { name: 'Minh', mode })
      const code = host.session.code
      const guests = await Promise.all(
        Array.from({ length: 7 }, (_, i) => seat(t, 'join', { name: 'Guest ' + i, code })),
      )
      const players = [host, ...guests]
      await host.act('start')
      const watcher = await seat(t, 'join', { name: 'Lan', code })
      const all = [...players, watcher]
      const until = (predicate) => Promise.all(all.map((c) => c.wait(predicate)))
      await host.act('advance', 'reveal')
      await until((s) => s.phase === 'night')
      for (const c of all) {
        assert.equal(c.state.mode, mode)
        assert.equal(c.state.muted, true)
        c.snapshots.splice(0, c.snapshots.length - 1)
      }
      assert.equal(watcher.state.secret, null)
      const [enemy, ally] = players.filter((p) => p.state.secret.team === 'evil')
      const inspector = players.find((p) => ['detective', 'seer'].includes(p.state.secret.role))
      const victim = players.find((p) => ['civil', 'villager'].includes(p.state.secret.role))
      assert.ok((await victim.send('chat', 'outing a secret')).error)
      assert.ok((await watcher.send('night', 'skip')).error)
      await inspector.act('night', enemy.id)
      await enemy.act('night', victim.id)

      // Socket.IO orders packets per connection. A host transfer gives everyone
      // a public marker after the two secret actions, without timing sleeps.
      const next = guests[0]
      await host.act('transfer', next.id)
      await until((s) => s.host === next.id)
      for (const c of all) {
        const informed = [inspector, enemy, ally].includes(c)
        assert.equal(c.snapshots.length, informed ? 3 : 2)
        assert.ok(
          c.state.players.every((p) => !p.voted && !p.ready && !('role' in p) && !('target' in p)),
        )
        assert.deepEqual(c.state.history, [])
      }
      assert.equal(ally.state.secret.allies[0].target, victim.id)
      assert.equal(victim.state.secret.allies.length, 0)
      const duplicate = await seat(t, 'resume', inspector.session)
      assert.equal(duplicate.id, inspector.id)
      assert.equal(duplicate.state.secret.target, enemy.id)
      assert.ok((await duplicate.send('night', 'skip')).error)

      // The final private action must broadcast the public result to everyone.
      for (const p of players) if (p !== inspector && p !== enemy) await p.act('night', 'skip')
      await until((s) => s.phase === 'discuss')
      await duplicate.wait((s) => s.phase === 'discuss')
      assert.deepEqual(duplicate.state.secret, inspector.state.secret)
      const report = inspector.state.secret.reports[0]
      if (mode === 'werewolf') assert.equal(report.role, 'wolf')
      else assert.equal(report.evil, true)
      assert.deepEqual(watcher.state.history, victim.state.history)
      assert.equal(watcher.state.history[0].id, victim.id)
      assert.equal(watcher.state.history[0].role, null)
      assert.equal(watcher.state.secret, null)
      assert.equal((await victim.send('chat', 'lost')).error, 'spectate')
      await next.act('reset')
      await until((s) => s.phase === 'lobby')
      assert.ok(all.every((p) => !p.state.secret))
    },
  )
}
