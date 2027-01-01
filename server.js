import { readFileSync, existsSync } from 'node:fs'
import express from 'express'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { randomInt } from 'node:crypto'
import QRCode from 'qrcode'
import { Room, categories, check, clean } from './game.js'
import { NightRoom } from './night.js'
import { DoubleRoom } from './double.js'
import { StarRoom } from './star.js'
import { changeBots, runBots, botOpinion } from './bots.js'
import { sprite } from './assets.js'
import { domainRoutes } from './domain.js'
const app = express(),
  server = createServer(app)
const io = new Server(server, {
  maxHttpBufferSize: 32768,
  allowRequest: (req, cb) => {
    try {
      cb(null, !req.headers.origin || new URL(req.headers.origin).host === req.headers.host)
    } catch {
      cb(null, false)
    }
  },
})
const rooms = new Map()
const tosses = new Set(['tomato', 'heart', 'snowball', 'pie', 'rose', 'paper'])
const quirks = new Set([
  'eyes',
  'laugh',
  'shush',
  'shock',
  'think',
  'bluff',
  'hype',
  'popcorn',
  'applause',
  'dizzy',
  'sweat',
  'mindblown',
])
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const partyName = (s) => clean(s, 32).toWellFormed().replace(/\s+/gu, ' ').trim()
const newCode = () => Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join('')
app.use((_req, res, next) => {
  res.set({
    'Content-Security-Policy':
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'",
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  })
  next()
})
domainRoutes(app, fetch, (code) => rooms.get(code)?.mode || (rooms.has(code) ? 'oddword' : null))
// The hub has seats, host rights and chat, but no deal or game settings.
class PartyHub extends Room {
  mode = 'hub'
  options = {}
  act(p, action, data) {
    check(['profile', 'chat', 'transfer', 'clear'].includes(action))
    super.act(p, action, data)
  }
  view(p) {
    return { ...super.view(p), mode: this.mode }
  }
  applyDefaults() {}
}
function makeRoom(code, mode = 'oddword') {
  switch (mode) {
    case 'hub':
      return new PartyHub(code)
    case 'oddword':
      return new Room(code)
    case 'midnight-manor':
    case 'werewolf':
      return new NightRoom(code, mode)
    case 'double-trouble':
      return new DoubleRoom(code)
    case 'starfall-crew':
      return new StarRoom(code)
    default:
      throw new Error('invalid')
  }
}
// A party has one active game. Only the party's seats, messages, scores and
// per-title preferences cross this boundary. Never copy a deal or private role.
function switchGame(room, p, request) {
  check(room.host === p.id, 'host')
  const from = room.mode || 'oddword'
  check(!room.active && request?.from === from && request.mode && request.mode !== from)
  const next = makeRoom(room.code, request.mode)
  const presets = room.presets || new Map()
  next.applyDefaults(presets.get(request.mode) || request.defaults)
  presets.set(from, room.options)
  next.presets = presets
  next.host = room.host
  next.partyName = room.partyName
  next.chat = room.chat
  next.game = room.game
  next.used = room.used
  next.players = room.players.map(
    ({ id, token, name, avatar, score, offline, socket, bot, roomAlias }) => ({
      id,
      token,
      name,
      avatar,
      score,
      offline,
      socket,
      bot,
      roomAlias,
      alive: false,
    }),
  )
  rooms.set(next.code, next)
  for (const seat of next.online) {
    for (const peer of seat.socket) Object.assign(peer.data, { room: next, p: seat })
  }
  send(next)
}
app.get('/categories', (_, res) => res.json(categories))
app.get('/invite.svg', async (req, res) => {
  const { code } = req.query
  if (!rooms.has(code) || !req.headers.host || req.headers.host.length > 180) return res.sendStatus(404)
  res.set('X-Party-Game', rooms.get(code).mode || 'oddword')
  if (req.method === 'HEAD') return res.set('Cache-Control', 'no-store').type('svg').end()
  const scheme = req.hostname === 'localhost' || req.hostname === '127.0.0.1' ? 'http' : 'https'
  res
    .set('Cache-Control', 'no-store')
    .type('svg')
    .send(
      await QRCode.toString(scheme + '://' + req.headers.host + '/?room=' + code, {
        type: 'svg',
        margin: 1,
      }),
    )
})
for (const font of ['nunito', 'baloo-2']) {
  for (const lang of ['latin', 'latin-ext', 'vietnamese']) {
    const path = font + '-' + lang + '-wght-normal.woff2'
    app.get('/' + path, (_req, res) =>
      res.sendFile(path, { root: 'node_modules/@fontsource-variable/' + font + '/files' }),
    )
  }
}
app.get('/lilita.woff2', (_, res) =>
  res.sendFile('lilita-one-latin-400-normal.woff2', {
    root: 'node_modules/@fontsource/lilita-one/files',
  }),
)
app.get('/icons.svg', (_, res) => res.type('svg').send(sprite))
if (existsSync('public/pass.html')) {
  const localGame = readFileSync('public/pass.html', 'utf8')
  const hash = localGame.match(/name="script-hash" content="([^"]+)"/)[1]
  app.get('/pass.html', (_, res) => {
    res.set(
      'Content-Security-Policy',
      `default-src 'none'; script-src 'sha256-${hash}'; img-src data:; font-src data:; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'self'`,
    )
    res.send(localGame)
  })
}
app.use(express.static('public'))
// Send a photo once per connection rather than copying it into every ballot, clue and chat.
function sendList(socket, entries) {
  return entries.map((entry) => {
    if (typeof entry.avatar !== 'string') return entry
    const { id, avatar } = entry
    const cache = socket.data.photos
    if (cache.get(id) !== avatar) {
      socket.emit('photo', { id, avatar })
      cache.set(id, avatar)
    }
    return { ...entry, avatar: '@' + id }
  })
}
// Shared by every seat. Include public turn boundaries only, so a private
// action can't change the prompt identifier on someone else's device.
function promptId(room) {
  if (!room.active) return [room.game, room.phase].join('/')
  return [
    room.game,
    room.phase,
    room.round,
    room.phase === 'clues' ? room.turn : '',
    room.runoff?.join(',') || '',
    room.history.length,
  ].join('/')
}
function send(room, recipients = room.online, optionsOnly = false) {
  room.changed = Date.now()
  const opinion = botOpinion(room)
  for (const p of recipients) {
    if (p.bot) continue
    const state = room.view(p)
    for (const item of state.players) {
      const seat = room.player(item.id)
      if (seat.bot) item.bot = true
      if (seat.roomAlias && seat === p) item.roomAlias = true
    }
    for (const socket of p.socket) {
      socket.emit('state', {
        ...state,
        ...(room.partyName && { partyName: room.partyName }),
        ...(opinion && { opinion }),
        ...(optionsOnly && { optionsOnly: true }),
        prompt: promptId(room),
        players: sendList(socket, state.players),
        clues: state.clues && sendList(socket, state.clues),
        history: state.history && sendList(socket, state.history),
      })
    }
  }
}
function drop(room, p, reason) {
  if (reason === 'removed') {
    for (const q of room.online)
      for (const socket of q.socket) socket.emit('kicked', { id: p.id, name: p.name, avatar: p.avatar })
  }
  for (const socket of p.socket || []) {
    socket.emit('exit', reason)
    socket.data = {}
  }
  p.socket = null
  room.remove(p)
  if (!room.players.some((q) => !q.bot)) rooms.delete(room.code)
  else {
    if (room.cancelled && room.phase === 'lobby') {
      for (const q of room.online)
        for (const peer of q.socket) peer.emit('chat', sendList(peer, room.chat))
    }
    send(room)
  }
}
io.on('connection', (socket) => {
  let last = Date.now(),
    tokens = 16
  socket.on('do', (action, d, sourceMode, prompt, ack) => {
    if (typeof prompt === 'function') {
      ack = prompt
      prompt = null
    }
    if (typeof sourceMode === 'function') {
      ack = sourceMode
      sourceMode = null
      prompt = null
    }
    if (typeof ack !== 'function') return
    try {
      const now = Date.now()
      tokens = Math.min(16, tokens + (now - last) / 200)
      last = now
      check(tokens >= 1, 'slow')
      tokens--
      let { room, p } = socket.data
      if (!room) {
        check(['join', 'create', 'resume'].includes(action) && d)
        if (action === 'create') {
          check(rooms.size < 500, 'full')
          let code = newCode()
          while (rooms.has(code)) code = newCode()
          room = makeRoom(code, d.mode)
          room.partyName = partyName(d.partyName)
          room.applyDefaults(d.defaults)
        } else room = rooms.get(d.code)
        check(room, 'missing')
        // Manual codes and QR scans can reach a saved party from a different game.
        const saved =
          action !== 'create' && d.token && room.players.find((q) => !q.bot && q.token === d.token)
        if (action === 'resume') check(saved, 'expired')
        p = saved || room.join(d.name, d.avatar)
        // All tabs for this seat share a single vote, score and role.
        p.socket ??= new Set()
        p.socket.add(socket)
        socket.data = { room, p, photos: new Map() }
        if (!room.host) room.host = p.id
        rooms.set(room.code, room)
        ack({
          code: room.code,
          token: p.token,
          ...(saved && action === 'join' && { restored: true }),
          ...(room.mode && { mode: room.mode }),
        })
        socket.emit('chat', sendList(socket, room.chat))
        send(room)
        return
      }
      check(p.socket?.has(socket) && rooms.get(room.code) === room)
      // A second host tab may still be displaying controls for the previous title.
      if (sourceMode && action !== 'leave') check((room.mode || 'oddword') === sourceMode)
      // Resolve an elapsed timer even between sweeps. A late tap should
      // never skip the next speaker or count as a vote in a new ballot.
      if (room.timeout()) send(room)
      if (prompt != null) check(prompt === promptId(room), 'stale')
      if (action === 'switchGame') switchGame(room, p, d)
      else if (action === 'leave') drop(room, p, 'left')
      else if (action === 'quirk' || action === 'toss') {
        check(p.alive && (room.phase === 'clues' || room.phase === 'discuss'))
        let payload
        if (action === 'toss') {
          const target = room.player(d?.target)
          check(target?.alive && target !== p && tosses.has(d.kind))
          payload = { id: p.id, target: target.id, kind: d.kind }
        } else {
          check((room.phase !== 'clues' || room.turn !== p.id) && quirks.has(d))
          payload = { id: p.id, kind: d }
        }
        check(now >= (p.nextQuirk ?? 0), 'slow')
        p.nextQuirk = now + 1500
        // The roster already holds each player's public name and avatar.
        for (const q of room.online) for (const peer of q.socket) peer.emit(action, payload)
      } else if (action === 'kick') {
        check(room.host === p.id && d !== p.id && room.player(d), 'host')
        drop(room, room.player(d), 'removed')
      } else {
        if (action === 'addBots') changeBots(room, p, d)
        else if (action === 'renameParty') {
          check(room.host === p.id, 'host')
          check(room.phase === 'lobby' && typeof d === 'string')
          room.partyName = partyName(d)
        } else if (action === 'renameSeat') {
          check(room.host === p.id, 'host')
          const seat = room.player(d?.id)
          check(room.phase === 'lobby' && seat && seat !== p)
          seat.name = room.profile(d.name, seat.avatar, seat).name
          seat.roomAlias = true
        } else if (action === 'editOptions') {
          // Merge only the keys the host touched. Another tap (or another host
          // tab) can arrive before the first settings snapshot reaches the phone.
          check(d && typeof d === 'object' && !Array.isArray(d))
          check(Object.keys(d).every((key) => Object.hasOwn(room.options, key)))
          room.act(p, 'settings', { ...room.options, ...d })
        } else room.act(p, action, d)
        if (action === 'profile') delete p.roomAlias
        if (['chat', 'start', 'reset'].includes(action)) {
          for (const q of room.online)
            for (const peer of q.socket) peer.emit('chat', sendList(peer, room.chat), action === 'chat')
        }
        // A private action should not interrupt other players or disclose its timing.
        if (action === 'night' || action === 'packPick') send(room, room.nightRecipients(p))
        else if (['scan', 'protect', 'sabotage', 'predict', 'signal', 'doublePower'].includes(action))
          send(room, [p])
        else if (action !== 'chat') send(room, room.online, action === 'editOptions')
      }
      ack({})
    } catch (e) {
      ack({ error: /^[a-z]+$/.test(e.message) ? e.message : 'invalid' })
    }
  })
  socket.on('disconnect', () => {
    const { room, p } = socket.data
    if (!p?.socket?.delete(socket) || p.socket.size) return
    p.socket = null
    p.offline = Date.now()
    send(room)
  })
})
setInterval(() => {
  const now = Date.now()
  for (const [code, r] of rooms) {
    const connected = r.online.some((p) => !p.bot)
    if (!connected && now - r.changed > 30 * 60_000) {
      rooms.delete(code)
      continue
    }
    let update = r.timeout()
    const host = r.player(r.host)
    if (host && !host.socket && now - host.offline > 15_000 && connected) {
      r.transfer()
      update = true
    }
    if (!r.active && connected)
      for (const p of [...r.players])
        if (!p.socket && now - p.offline > 30 * 60_000) {
          r.remove(p)
          update = true
        }
    if (update) send(r)
    if (r.active && connected && r.players.some((p) => p.bot)) {
      try {
        runBots(r, now, promptId(r), send)
      } catch (err) {
        console.error('Bot action failed', r.mode || 'oddword', r.phase, err.message)
      }
    }
  }
}, 500).unref()
server.listen(process.env.PORT || 3000, '0.0.0.0', () =>
  console.log('Oddword listening on ' + server.address().port),
)
process.on('SIGTERM', () => io.close(() => process.exit(0)))
