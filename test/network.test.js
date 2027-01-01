import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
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
  assert.ok(Number(port), line.toString())
  url = 'http://127.0.0.1:' + port
})
after(async () => {
  if (server?.exitCode === null && !server.signalCode) {
    const closed = once(server, 'exit')
    server.kill()
    await closed
  }
})

// Actions and state broadcasts travel separately. Wait for the relevant
// snapshot on each device, including when the server acks before broadcasting.
async function client(t) {
  const socket = io(url, { forceNew: true, reconnection: false })
  t.after(() => {
    socket.disconnect()
  })
  const player = {
    socket,
    request: (action, data = null) => socket.timeout(4000).emitWithAck('do', action, data),
    async act(action, data) {
      assert.deepEqual(await player.request(action, data), {}, action)
    },
    async enter(action, data) {
      player.state = null
      const reply = await player.request(action, data)
      assert.ok(reply.token, action + ' ' + reply.error)
      player.session = reply
      await player.wait((s) => s.code === reply.code)
      player.id = player.state.me
      return player
    },
    wait(predicate) {
      if (player.state && predicate(player.state)) return Promise.resolve()
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          socket.off('state', check)
          reject(new Error('State did not match ' + predicate + ', last phase ' + player.state?.phase))
        }, 4000)
        function check(state) {
          if (!predicate(state)) return
          socket.off('state', check)
          clearTimeout(timeout)
          resolve()
        }
        socket.on('state', check)
      })
    },
  }
  socket.on('state', (data) => {
    player.state = data
  })
  socket.on('chat', (data) => {
    player.chat = data
  })
  await once(socket, 'connect', { signal: AbortSignal.timeout(5000) })
  return player
}

async function group(t, count) {
  const host = await (await client(t)).enter('create', { name: 'Bảo', avatar: 3 })
  const code = host.session.code
  const guests = await Promise.all(
    Array.from({ length: count - 1 }, async (_, i) =>
      (await client(t)).enter('join', { name: 'Guest ' + i, code, avatar: i }),
    ),
  )
  await host.wait((s) => s.players.length === count)
  return [host, ...guests]
}

const phase = (players, name) => Promise.all(players.map((p) => p.wait((s) => s.phase === name)))
const event = (player, key) => once(player.socket, key, { signal: AbortSignal.timeout(4000) })

test('public routes expose categories and valid room invitations, not word files', async (t) => {
  assert.equal(await (await fetch(url + '/healthz')).text(), 'ok')
  const cats = await (await fetch(url + '/categories')).json()
  assert.ok(cats.length > 0)
  for (const { id, count, name, ...rest } of cats) {
    assert.ok(Number.isInteger(id) && count > 0)
    assert.equal(name.length, 2)
    assert.deepEqual(Object.keys(rest), ['group'])
  }
  assert.equal((await fetch(url + '/data/world.txt')).status, 404)
  const [host] = await group(t, 1)
  assert.match(host.session.code, /^[A-HJ-NP-Z2-9]{5}$/)
  const invite = url + '/invite.svg?code=' + host.session.code
  const response = await fetch(invite)
  assert.match(response.headers.get('content-type'), /image\/svg\+xml/)
  assert.match(await response.text(), /<svg/)
  await host.act('leave')
  assert.equal((await fetch(invite)).status, 404)
})

test('room membership, private chat, host handover and removal', async (t) => {
  const [host, guest] = await group(t, 2)
  const { code } = host.session
  const visitor = await client(t)
  assert.equal((await visitor.request('join', { code: '00000', name: 'An' })).error, 'missing')
  assert.equal((await visitor.request('join', { code, name: '  BẢO ' })).error, 'taken')
  assert.equal((await visitor.request('resume', { code, token: host.id })).error, 'expired')
  await visitor.enter('create', { name: 'An' })
  assert.equal((await guest.request('start')).error, 'host')
  assert.equal((await host.request('start')).error, 'few')
  const incoming = event(guest, 'chat')
  await host.act('chat', ' Xin chào! ')
  const [messages] = await incoming
  assert.equal(messages[0].text, 'Xin chào!')
  assert.equal(messages[0].id, host.id)
  await visitor.act('chat', 'Hello')
  assert.deepEqual(
    visitor.chat.map((m) => m.text),
    ['Hello'],
  )
  await host.act('transfer', guest.id)
  await guest.wait((s) => s.host === guest.id)
  assert.equal((await host.request('kick', guest.id)).error, 'host')
  const exit = event(host, 'exit')
  await guest.act('kick', host.id)
  assert.deepEqual(await exit, ['removed'])
  assert.equal((await host.request('resume', host.session)).error, 'expired')
  await host.enter('join', { code, name: 'Mai' })
  await guest.act('leave')
  await host.wait((s) => s.host === s.me && s.players.length === 1)
})

test('private bilingual deal survives reconnection and only the host can reveal roles to the room', async (t) => {
  const players = await group(t, 4)
  const [host, guest] = players
  assert.equal(host.state.options.autoReveal, false)
  await host.act('settings', { ...host.state.options, cats: [0], timer: 0 })
  await host.act('start')
  await phase(players, 'reveal')
  assert.equal((await host.request('revealRoles')).error, 'invalid')
  for (const { state } of players) {
    assert.equal(state.cat, 0)
    assert.equal(state.secret.role, null)
    assert.equal(state.secret.word.length, 2)
    assert.equal(state.words, undefined)
    for (const p of state.players) {
      for (const key of ['token', 'word', 'role', 'secret', 'vote']) assert.ok(!(key in p))
    }
  }
  const words = players.map((p) => p.state.secret.word[0])
  assert.equal(new Set(words).size, 2)
  const spy = players.find((p) => words.filter((w) => w === p.state.secret.word[0]).length === 1)
  assert.ok(spy)
  const { code } = host.session
  const watcher = await (await client(t)).enter('join', { name: 'Kiên', code })
  assert.equal(watcher.state.secret, null)
  assert.equal(watcher.state.words, undefined)
  assert.ok(watcher.state.players.find((p) => p.id === watcher.id).watch)
  assert.equal((await watcher.request('chat', 'Hint')).error, 'spectate')
  assert.equal((await watcher.request('ready')).error, 'invalid')

  guest.socket.disconnect()
  await host.wait((s) => s.players.some((p) => p.id === guest.id && !p.online))
  const rejoined = await (await client(t)).enter('resume', guest.session)
  assert.equal(rejoined.id, guest.id)
  assert.deepEqual(rejoined.state.secret, guest.state.secret)
  // Opening a second tab does not evict the first or create a second seat.
  players[1] = await (await client(t)).enter('resume', guest.session)
  assert.equal(players[1].id, rejoined.id)
  await rejoined.act('ready')
  await players[1].wait((s) => s.players.find((q) => q.id === guest.id).ready)
  assert.equal(players[1].state.players.length, players.length + 1)
  rejoined.socket.disconnect()
  await Promise.all(players.map((p) => p.act('ready')))
  await phase(players, 'clues')
  const wrong = players.find((p) => p.id !== host.state.turn)
  assert.equal((await wrong.request('clue', { kind: 'voice' })).error, 'invalid')
  for (let i = 0; i < players.length; i++) {
    await phase(players, 'clues')
    const speaker = players.find((p) => p.id === host.state.turn)
    assert.equal((await speaker.request('clue', { text: speaker.state.secret.word[1] })).error, 'secret')
    await speaker.act('clue', i === 1 ? { kind: 'voice' } : { text: 'Clue ' + i })
    await host.wait((s) => s.clues.length === i + 1)
  }
  await phase(players, 'discuss')
  assert.equal(host.state.clues[1].kind, 'voice')
  await Promise.all(players.map((p) => p.act('ready')))
  await phase(players, 'vote')
  const voters = players.filter((p) => p.id !== spy.id)
  await voters[0].act('vote', spy.id)
  await watcher.wait((s) => s.players.some((p) => p.voted))
  assert.equal(voters[0].state.secret.vote, spy.id)
  assert.ok(watcher.state.players.every((p) => !('vote' in p)))
  assert.equal((await voters[0].request('vote', spy.id)).error, 'invalid')
  await players.find((p) => p.id === spy.id).act('vote', voters[0].id)
  await Promise.all(voters.slice(1).map((p) => p.act('vote', spy.id)))
  const room = [...players, watcher]
  await phase(room, 'end')
  assert.equal(watcher.state.winner, 'civil')
  assert.deepEqual(watcher.state.words.odd, spy.state.secret.word)
  for (const { state } of room) {
    assert.equal(state.rolesRevealed, false)
    for (const p of state.players) {
      assert.ok(!('role' in p) && !('points' in p))
      assert.equal(p.score, 0)
    }
  }
  assert.equal((await players[1].request('revealRoles')).error, 'host')
  assert.equal((await watcher.request('revealRoles')).error, 'host')
  await host.act('revealRoles')
  await Promise.all(room.map((p) => p.wait((s) => s.rolesRevealed)))
  for (const { state } of room) {
    assert.equal(state.players.find((p) => p.id === spy.id).role, 'spy')
    assert.equal(state.players.find((p) => p.id === voters[0].id).points, 1)
    assert.equal(state.players.filter((p) => p.role).length, players.length)
  }
  assert.equal(voters[0].state.players.find((p) => p.id === voters[0].id).score, 1)
  await host.act('reset')
  await phase(room, 'lobby')
  assert.equal(watcher.state.words, undefined)
  assert.equal(host.state.secret, undefined)
})

test('private detective scan, exclusive blank guess and automatic role reveal on win', async (t) => {
  const players = await group(t, 6)
  const [host] = players
  await host.act('settings', {
    ...host.state.options,
    blank: true,
    detective: true,
    aware: true,
    autoReveal: true,
  })
  await host.act('start')
  await phase(players, 'reveal')
  const byRole = (role) => players.find((p) => p.state.secret.role === role)
  const blank = byRole('blank'),
    detective = byRole('detective'),
    spy = byRole('spy')
  assert.equal(blank.state.secret.word, null)
  await host.act('advance', 'reveal')
  await phase(players, 'clues')
  assert.notEqual(host.state.turn, blank.id)
  for (let i = 0; i < players.length; i++) {
    const speaker = players.find((p) => p.id === host.state.turn)
    await speaker.act('clue', { kind: 'voice' })
    await host.wait((s) => s.clues.length === i + 1)
  }
  await phase(players, 'discuss')
  await detective.act('scan', spy.id)
  assert.equal(detective.state.secret.scan.match, false)
  assert.equal((await detective.request('scan', blank.id)).error, 'invalid')
  await host.act('advance', 'discuss')
  await phase(players, 'vote')
  for (const p of players.filter((p) => p !== detective)) assert.equal(p.state.secret.scan, null)
  await Promise.all(players.map((p) => p.act('vote', p === blank ? spy.id : blank.id)))
  await phase(players, 'guess')
  assert.ok(host.state.players.every((p) => !('role' in p)))
  assert.equal((await spy.request('guess', 'secret')).error, 'invalid')
  await blank.act('guess', detective.state.secret.word[1])
  await phase(players, 'end')
  assert.equal(host.state.winner, 'blank')
  for (const { state } of players) {
    assert.equal(state.rolesRevealed, true)
    assert.equal(state.players.find((p) => p.id === blank.id).points, 3)
    assert.equal(state.players.find((p) => p.id === detective.id).role, 'detective')
  }
})

test('role powers and Oracle ally stay private across spectators and reconnects', async (t) => {
  const players = await group(t, 5)
  const [host] = players
  await host.act('settings', {
    ...host.state.options,
    spies: 1,
    guardian: true,
    saboteur: true,
    oracle: true,
    gambler: true,
    aware: true,
  })
  await host.act('start')
  await phase(players, 'reveal')
  const byRole = Object.fromEntries(players.map((p) => [p.state.secret.role, p]))
  assert.deepEqual(Object.keys(byRole).sort(), ['civil', 'gambler', 'guardian', 'oracle', 'saboteur'])
  const { civil, gambler, guardian, oracle, saboteur } = byRole
  const name = (player) => host.state.players.find((p) => p.id === player.id).name
  const ally = oracle.state.secret.ally
  assert.ok([civil, gambler, guardian].some((p) => name(p) === ally))

  const watcher = await (await client(t)).enter('join', { name: 'Kiên', code: host.session.code })
  await host.act('advance', 'reveal')
  for (let i = 0; i < players.length; i++) await host.act('advance', 'clues')
  await phase([...players, watcher], 'discuss')
  assert.equal((await watcher.request('protect', civil.id)).error, 'invalid')
  const privateUpdates = []
  watcher.socket.on('state', (s) => {
    if (s.phase === 'discuss') privateUpdates.push(s)
  })
  const powers = new Map()
  for (const [actor, action, target] of [
    [guardian, 'protect', oracle],
    [saboteur, 'sabotage', civil],
    [gambler, 'predict', saboteur],
  ]) {
    assert.equal(actor.state.secret.power, null)
    await actor.act(action, target.id)
    await actor.wait((s) => s.secret.power?.name === name(target))
    powers.set(actor.id, { name: name(target), round: 1 })
    assert.equal((await actor.request(action, target.id)).error, 'invalid')
  }
  await host.act('advance', 'discuss')
  await phase([...players, watcher], 'vote')
  assert.deepEqual(privateUpdates, [])
  assert.equal(watcher.state.secret, null)
  for (const p of [...players, watcher]) {
    if (p !== watcher) {
      assert.deepEqual(p.state.secret.power, powers.get(p.id) ?? null)
      assert.equal(p.state.secret.ally, p === oracle ? ally : null)
    }
    for (const q of p.state.players)
      for (const key of ['role', 'secret', 'power', 'ally']) assert.ok(!(key in q))
  }
  gambler.socket.disconnect()
  await watcher.wait((s) => s.players.some((p) => p.id === gambler.id && !p.online))
  const resumed = await (await client(t)).enter('resume', gambler.session)
  assert.deepEqual(resumed.state.secret, gambler.state.secret)
})

test('discussion reactions are public in one room, transient and rate limited per seat', async (t) => {
  const players = await group(t, 3)
  const [host, sender, recipient] = players
  const [outsider] = await group(t, 1)
  const received = []
  outsider.socket.on('quirk', (d) => received.push(d))
  assert.equal((await sender.request('quirk', 'eyes')).error, 'invalid')
  await host.act('start')
  await host.act('advance', 'reveal')
  for (const _ of players) await host.act('advance', 'clues')
  await phase(players, 'discuss')
  const watcher = await (await client(t)).enter('join', { code: host.session.code, name: 'Watcher' })
  const twin = await (await client(t)).enter('resume', sender.session)
  assert.equal((await watcher.request('quirk', 'eyes')).error, 'invalid')
  assert.equal((await sender.request('quirk', 'unknown')).error, 'invalid')
  const reactions = [sender, recipient, watcher, twin].map((p) => event(p, 'quirk'))
  await sender.act('quirk', 'laugh')
  for (const [data] of await Promise.all(reactions))
    assert.deepEqual(data, { id: sender.id, kind: 'laugh' })
  assert.equal((await twin.request('quirk', 'laugh')).error, 'slow')
  await host.act('advance', 'discuss')
  await phase(players, 'vote')
  assert.equal((await recipient.request('quirk', 'eyes')).error, 'invalid')
  assert.deepEqual(received, [])
  assert.deepEqual(recipient.chat, [])
})

test('only living listeners can react while a clue is in progress', async (t) => {
  const players = await group(t, 7)
  const [host] = players
  await host.act('start')
  await host.act('advance', 'reveal')
  await phase(players, 'clues')
  const speaker = players.find((p) => p.id === host.state.turn)
  const listeners = players.filter((p) => p !== speaker)
  const watcher = await (await client(t)).enter('join', { code: host.session.code, name: 'Watcher' })
  assert.equal((await watcher.request('quirk', 'popcorn')).error, 'invalid')
  assert.equal((await speaker.request('quirk', 'applause')).error, 'invalid')
  const kinds = ['hype', 'popcorn', 'applause', 'dizzy', 'sweat', 'mindblown']
  for (const [i, sender] of listeners.entries()) {
    const kind = kinds[i]
    const received = event(speaker, 'quirk')
    const publicView = event(watcher, 'quirk')
    await sender.act('quirk', kind)
    assert.deepEqual(await received, [{ id: sender.id, kind }])
    assert.deepEqual(await publicView, [{ id: sender.id, kind }])
  }
  assert.deepEqual(speaker.chat, [])
  assert.equal(speaker.state.turn, speaker.id)
  assert.equal(speaker.state.clues.length, 0)
  await speaker.act('clue', { kind: 'voice' })
  await speaker.wait((s) => s.turn !== speaker.id)
  await speaker.act('quirk', 'hype')
})

test('tosses target other living players and share the reaction cooldown across tabs', async (t) => {
  const players = await group(t, 7)
  const [host] = players
  const [outsider] = await group(t, 1)
  const leaked = []
  outsider.socket.on('toss', (effect) => leaked.push(effect))
  const item = (p, kind = 'tomato') => ({ target: p.id, kind })
  assert.equal((await host.request('toss', item(players[1]))).error, 'invalid')
  await host.act('start')
  await host.act('advance', 'reveal')
  await phase(players, 'clues')
  const speaker = players.find((p) => p.id === host.state.turn)
  const [listener, ...rest] = players.filter((p) => p !== speaker)
  const watcher = await (await client(t)).enter('join', { code: host.session.code, name: 'Watcher' })
  const twin = await (await client(t)).enter('resume', speaker.session)
  const room = [...players, watcher, twin]
  await phase(room, 'clues')
  assert.equal((await watcher.request('toss', item(speaker))).error, 'invalid')
  for (const bad of [null, item(outsider), item(speaker), item(watcher), item(listener, 'unknown')])
    assert.equal((await speaker.request('toss', bad)).error, 'invalid')
  const broadcast = async (from, to, kind) => {
    const receipts = room.map((p) => event(p, 'toss'))
    await from.act('toss', { ...item(to, kind), id: outsider.id, text: 'ignore this' })
    for (const [payload] of await Promise.all(receipts))
      assert.deepEqual(payload, { id: from.id, target: to.id, kind })
  }
  await listener.act('quirk', 'popcorn')
  assert.equal((await listener.request('toss', item(speaker))).error, 'slow')
  const before = listener.state
  await broadcast(speaker, listener, 'tomato')
  assert.equal(listener.state, before)
  assert.equal((await twin.request('toss', item(listener))).error, 'slow')
  for (const _ of players) {
    const active = players.find((p) => p.id === host.state.turn)
    const turn = active.id
    await active.act('clue', { kind: 'voice' })
    await host.wait((s) => s.turn !== turn)
  }
  await phase(room, 'discuss')
  assert.equal((await twin.request('quirk', 'eyes')).error, 'slow')
  const kinds = ['heart', 'snowball', 'pie', 'rose', 'paper']
  for (const [i, sender] of rest.entries()) await broadcast(sender, speaker, kinds[i])
  await host.act('advance', 'discuss')
  await phase(room, 'vote')
  assert.equal((await speaker.request('toss', item(listener))).error, 'invalid')
  assert.deepEqual(leaked, [])
  assert.deepEqual(listener.chat, [])
})

test('A single five-character invitation and seat recovery select the right game for all four new modes', async (t) => {
  for (const mode of ['midnight-manor', 'double-trouble', 'werewolf', 'starfall-crew']) {
    const host = await (await client(t)).enter('create', { name: 'Việt', avatar: 6, mode })
    const { code } = host.session
    const page = await (await fetch(url + '/?room=' + code.toLowerCase())).text()
    assert.ok(page.includes('data-mode="' + mode + '"'))
    assert.ok(page.includes('https://partygames.us.com/' + mode + '"'))
    assert.ok(!page.includes(host.session.token))
    assert.equal((await fetch(url + '/' + mode + '/')).url, url + '/' + mode)
    assert.equal((await fetch(url + '/party/' + mode + '.webp')).status, 200)
    const guest = await (
      await client(t)
    ).enter('join', { name: 'Ava', avatar: 3, mode: 'oddword', code })
    assert.equal(guest.state.mode, mode)
    assert.equal(guest.session.mode, mode)
    assert.equal(guest.state.players.length, 2)
    const next = await (await client(t)).enter('resume', guest.session)
    assert.equal(next.state.mode, mode)
    assert.equal(next.id, guest.id)
    assert.equal(next.state.players.length, 2)
    assert.equal((await guest.request('start')).error, 'host')
    await guest.act('leave')
    await host.act('leave')
  }
})
test('Invalid game selection is refused, existing create calls still open Oddword', async (t) => {
  const person = await client(t)
  for (const mode of ['unfinished', 'toString', true, []])
    assert.deepEqual(await person.request('create', { name: 'Minh', mode }), { error: 'invalid' })
  await person.enter('create', { name: 'Minh' })
  assert.equal(person.state.options.spies, 1)
  assert.equal(person.state.options.timer, 0)
  await person.act('leave')
})

test('one party can visit all games, preserving every tab, profile, score, invite and preset', async (t) => {
  const [host, guest, offline, ...others] = await group(t, 6)
  const twin = await (await client(t)).enter('resume', host.session)
  const live = [host, twin, guest, ...others]
  const change = async (mode) => {
    await host.act('switchGame', { from: host.state.mode || 'oddword', mode })
    await Promise.all(
      live.map((c) => c.wait((s) => s.phase === 'lobby' && (s.mode || 'oddword') === mode)),
    )
    for (const c of live) {
      assert.equal(c.id, c.state.me)
      assert.equal(c.state.code, host.session.code)
      assert.equal(c.state.host, host.id)
      assert.equal(c.state.players.length, 6)
      assert.ok(!c.state.secret && !c.state.history?.length)
      assert.ok(c.state.players.every((p) => !p.role && !p.alive && !p.voted && !p.ready))
    }
    const invite = await fetch(url + '/invite.svg?code=' + host.session.code, { method: 'HEAD' })
    assert.equal(invite.headers.get('X-Party-Game'), mode)
  }
  offline.socket.disconnect()
  await host.wait((s) => s.players.some((p) => p.id === offline.id && !p.online))
  const move = { from: 'oddword', mode: 'werewolf' }
  assert.equal((await guest.request('switchGame', move)).error, 'host')
  assert.equal((await host.request('switchGame', { ...move, mode: 'no-such-game' })).error, 'invalid')
  await host.act('settings', { ...host.state.options, timer: 60, cats: [1], aware: true })
  await host.act('chat', 'Meet you in the woods')
  await change('werewolf')
  assert.equal((await twin.request('switchGame', move)).error, 'invalid')
  assert.equal(guest.chat.at(-1).text, 'Meet you in the woods')
  await change('starfall-crew')
  const stale = await twin.socket.timeout(4000).emitWithAck('do', 'settings', { timer: 60 }, 'oddword')
  assert.equal(stale.error, 'invalid')
  assert.equal(host.state.options.timer, 0)
  const manual = await (
    await client(t)
  ).enter('join', { ...guest.session, name: 'Duplicate', avatar: 3 })
  assert.equal(manual.id, guest.id)
  assert.equal(manual.state.mode, 'starfall-crew')
  manual.socket.disconnect()
  await change('midnight-manor')
  await change('double-trouble')
  const back = await (await client(t)).enter('resume', offline.session)
  assert.equal(back.state.mode, 'double-trouble')
  assert.equal(back.id, offline.id)
  assert.equal(back.chat.at(-1).text, 'Meet you in the woods')
  live.push(back)
  await change('oddword')
  assert.deepEqual(host.state.options.cats, [1])
  assert.equal(host.state.options.timer, 60)
  await twin.act('start')
  await phase(live, 'reveal')
  assert.equal((await host.request('switchGame', move)).error, 'invalid')
  await twin.act('advance', 'reveal')
  await phase(live, 'clues')
  while (twin.state.phase === 'clues') await twin.act('advance', 'clues')
  await phase(live, 'discuss')
  const enemy = live.find((c) => c.state.secret.role === 'spy')
  await twin.act('advance', 'discuss')
  await phase(live, 'vote')
  for (const c of live.filter((c) => c !== twin && c !== enemy)) await c.act('vote', enemy.id)
  await enemy.act('abstain')
  await phase(live, 'end')
  await twin.act('revealRoles')
  await host.wait((s) => s.rolesRevealed)
  const scores = host.state.players.map((p) => p.score)
  assert.ok(scores.some(Boolean))
  await change('werewolf')
  assert.deepEqual(
    host.state.players.map((p) => p.score),
    scores,
  )
  await twin.act('transfer', guest.id)
  await guest.wait((s) => s.host === guest.id)
  await guest.act('switchGame', { from: 'werewolf', mode: 'starfall-crew' })
  await host.wait((s) => s.mode === 'starfall-crew')
  assert.equal(host.state.host, guest.id)
})

test('Late host skip or vote cannot advance a different prompt', async (t) => {
  const players = await group(t, 4)
  const [host, a, b, c] = players
  const tap = (action, d, prompt) =>
    host.socket.timeout(4000).emitWithAck('do', action, d, 'oddword', prompt)
  await host.act('start')
  await phase(players, 'reveal')
  await host.act('advance', 'reveal')
  await phase(players, 'clues')
  const first = host.state.prompt
  assert.ok(first)
  assert.deepEqual(await tap('advance', 'clues', first), {})
  await host.wait((s) => s.clues.length === 1)
  assert.deepEqual(await tap('advance', 'clues', first), { error: 'stale' })
  assert.equal(host.state.clues.length, 1)
  for (let i = 0; i < 3; i++) await host.act('advance', 'clues')
  await host.act('advance', 'discuss')
  await phase(players, 'vote')
  const votePrompt = host.state.prompt
  await a.act('vote', b.id)
  await b.act('vote', a.id)
  await c.act('vote', a.id)
  await host.wait((s) => s.players.filter((p) => p.voted).length === 3)
  assert.deepEqual(await tap('vote', b.id, votePrompt), {})
  await host.wait((s) => s.runoff)
  assert.deepEqual(await tap('vote', b.id, votePrompt), { error: 'stale' })
  assert.equal(host.state.secret.vote, null)
})

test('The shared home lobby has no hidden deal, rejects game actions and follows its leader', async (t) => {
  const host = await (await client(t)).enter('create', { mode: 'hub', name: 'Bình' })
  const { code } = host.session
  const friend = await (await client(t)).enter('join', { code, name: 'Mai' })
  const hub = await (await fetch(url + '/?room=' + code)).text()
  assert.match(hub, /<html lang="en" data-mode="hub">/)
  for (const member of [host, friend]) {
    assert.equal(member.state.mode, 'hub')
    assert.equal(member.state.secret, undefined)
    assert.deepEqual(member.state.options, {})
  }
  assert.equal((await host.request('start')).error, 'invalid')
  const first = { from: 'hub', mode: 'oddword' }
  assert.equal((await friend.request('switchGame', first)).error, 'host')
  await friend.act('profile', { name: 'Hà', avatar: 46 })
  await host.act('transfer', friend.id)
  await friend.wait((s) => s.host === friend.id)
  await friend.act('switchGame', first)
  await host.wait((s) => !s.mode)
  assert.equal(host.state.host, friend.id)
  await friend.act('settings', { ...host.state.options, cats: [4], timer: 40 })
  await friend.act('switchGame', { from: 'oddword', mode: 'hub' })
  await host.wait((s) => s.mode === 'hub')
  assert.equal(host.state.players.find((p) => p.id === friend.id).avatar, 46)
  assert.deepEqual(host.state.options, {})
  await friend.act('switchGame', first)
  await host.wait((s) => !s.mode)
  assert.deepEqual(host.state.options.cats, [4])
  assert.equal(host.state.options.timer, 40)
})

test('Rapid role edits from two host tabs merge and keep the room’s other preferences', async (t) => {
  const [host, guest] = await group(t, 4)
  await host.act('switchGame', { from: 'oddword', mode: 'midnight-manor' })
  await guest.wait((s) => s.mode === 'midnight-manor')
  const mirror = await (await client(t)).enter('resume', host.session)
  assert.equal((await guest.request('editOptions', { forger: true })).error, 'host')
  await Promise.all([
    host.act('editOptions', { forger: true }),
    mirror.act('editOptions', { dayTimer: 120, guard: false }),
    host.act('editOptions', { coroner: true }),
  ])
  await guest.wait(
    (s) => s.options.forger && s.options.coroner && !s.options.guard && s.options.dayTimer === 120,
  )
  assert.equal(guest.state.options.nightTimer, 45)
  for (const invalid of [{ forger: 'no' }, { scout: true }, { enemies: 30 }, [], null])
    assert.equal((await host.request('editOptions', invalid)).error, 'invalid')
  await host.act('start')
  await phase([host, guest, mirror], 'reveal')
  assert.equal((await mirror.request('editOptions', { guard: true })).error, 'invalid')
  assert.equal(host.state.options.guard, false)
})

test('Double Trouble equipment results sync only to the owner, including after a reload', async (t) => {
  const players = await group(t, 5)
  const [host] = players
  await host.act('switchGame', { from: 'oddword', mode: 'double-trouble' })
  await host.act('editOptions', { scout: true, relay: true, analyst: true, jammer: true })
  await host.act('start')
  await phase(players, 'reveal')
  await host.act('advance', 'reveal')
  for (let i = 0; i < 5; i++) await host.act('advance', 'clues')
  await phase(players, 'discuss')
  const scout = players.find((p) => p.state.secret.special === 'scout')
  const analyst = players.find((p) => p.state.secret.special === 'analyst')
  const same = await (await client(t)).enter('resume', scout.session)
  const action = { role: 'scout', targets: [] }
  assert.equal((await analyst.request('doublePower', action)).error, 'invalid')
  let others = 0
  for (const q of players.filter((q) => q !== scout)) q.socket.once('state', () => others++)
  await scout.act('doublePower', action)
  await same.wait((s) => s.secret.ability)
  assert.deepEqual(same.state.secret.ability, scout.state.secret.ability)
  assert.equal((await scout.request('doublePower', action)).error, 'invalid')
  assert.equal(others, 0)
  const resumed = await (await client(t)).enter('resume', scout.session)
  assert.deepEqual(resumed.state.secret.ability, scout.state.secret.ability)
  assert.equal(analyst.state.secret.ability, null)
  assert.ok(analyst.state.players.every((p) => !p.ability && !p.special && !p.role))
})
