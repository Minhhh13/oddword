import { randomInt } from 'node:crypto'
import { check } from './game.js'
import { botClue, ghostGuess, clueMatches } from './bot-hints.js'

const names = [
  'Mochi',
  'Miso',
  'Kiwi',
  'Gấu',
  'Mango',
  'Chilli',
  'Coco',
  'Bắp',
  'Pixel',
  'Boba',
  'Bean',
  'Mèo',
  'Luna',
  'Sunny',
  'Koi',
  'Bơ',
  'Toast',
  'Pip',
  'Kem',
  'Bamboo',
  'Mây',
  'Nori',
  'Ziggy',
  'Mint',
]
const pick = (xs) => (xs.length ? xs[randomInt(xs.length)] : null)
const chance = (pct) => randomInt(100) < pct
const openTable = (room) => room.players.some((p) => !p.bot && p.socket)

export function changeBots(room, host, count) {
  check(room.host === host.id, 'host')
  check(room.phase === 'lobby' && Number.isInteger(count) && count >= 0 && count < 20)
  if (!count) {
    for (const seat of [...room.players]) if (seat.bot) room.remove(seat)
    return
  }
  check(room.players.length + count <= 20, 'full')
  const available = names.filter(
    (name) => !room.players.some((q) => q.name.toLowerCase() === name.toLowerCase()),
  )
  const faces = Array.from({ length: 48 }, (_, i) => i).filter(
    (id) => !room.players.some((q) => q.avatar === id),
  )
  for (let i = 0; i < count; i++) {
    const p = room.join(
      available.splice(randomInt(available.length), 1)[0],
      faces.splice(randomInt(faces.length), 1)[0],
    )
    // A connected game seat with zero client transports. Never a resumable account.
    p.bot = true
    p.socket = new Set()
    delete p.token
  }
}

function suspicion(state, p) {
  const s = state.secret
  if (s.allies?.some((a) => a.id === p.id) || s.twin?.id === p.id || s.ally === p.name) return -10
  const report = s.reports?.findLast((r) => r.name === p.name && ['seer', 'detective'].includes(r.kind))
  if (report)
    return report.evil || ['wolf', 'alpha', 'cub', 'mistwolf', 'direwolf'].includes(report.role)
      ? 10
      : -9
  if (s.scan?.name === p.name) return s.scan.match ? -9 : 10
  if (s.role === 'spy' && state.mode === 'double-trouble' && s.echo?.hit && s.echo.name === p.name)
    return -10
  if (s.special === 'analyst' && s.ability?.names.includes(p.name) && !s.ability.same) return 2
  const lastVote = state.history.findLast((r) => r.totals?.length)
  const votes = lastVote?.totals.find((v) => v.name === p.name)?.count || 0
  const clue = state.clues?.findLast((c) => c.id === p.id)
  if (clue && clueMatches(state, clue)) return -1.2
  return (clue?.kind === 'skip' ? 1 : 0) + Math.min(1, votes / 3)
}
const others = (state) => state.players.filter((p) => p.alive && p.id !== state.me)
function suspect(state, candidates = others(state)) {
  const ranked = candidates
    .map((p) => ({ p, value: suspicion(state, p) + Math.random() * 3 }))
    .sort((a, b) => b.value - a.value)
  return ranked[0]?.p
}

// These decisions only see the same public state and secret as a human in this seat.
function nightChoice(state) {
  const s = state.secret
  const targets = state.players.filter((p) => s.targets.includes(p.id))
  if (!targets.length) return 'skip'
  if (s.pack) {
    // Support a partner's leading vote. Keep the earlier mark in a split unless an Alpha breaks it.
    const own = s.pack.members.find((q) => q.id === state.me)
    const partners = s.pack.members.filter((q) => q.id !== state.me && s.targets.includes(q.pick))
    if (s.pack.winner && partners.some((q) => q.pick === s.pack.winner)) return s.pack.winner
    if (partners.length === 1 && !s.pack.winner) return partners[0].pick
    if (own?.pick && s.targets.includes(own.pick)) return own.pick
  }
  if (s.team === 'evil') {
    const ally = pick(s.allies.filter((a) => s.targets.includes(a.target)))
    if (ally && chance(83)) return ally.target
  }
  if (['detective', 'seer', 'coroner', 'medium'].includes(s.role)) {
    const fresh = targets.filter((p) => !s.reports.some((r) => r.name === p.name))
    if (fresh.length) return pick(fresh).id
  }
  if (s.role === 'witch' && !s.spent && state.round === 1 && chance(75)) return 'skip'
  if (['hunter', 'witch', 'locksmith'].includes(s.role)) return suspect(state, targets).id
  return pick(targets).id
}

function signal(state, act) {
  const s = state.secret
  if (s.signalLocked || state.runoff) return
  const pool = others(state)
  const power = (targets) => act('doublePower', { role: s.special, targets })
  if (s.special === 'scout' && !s.ability) power([])
  // A Scout can rule out a civilian. A Relay must choose two different targets.
  if (!s.signal) {
    const known = s.echo?.hit && pool.find((p) => p.name === s.echo.name)
    const viable = pool.filter(
      (p) =>
        p.id !== s.ability?.target &&
        p.name !== s.echo?.name &&
        !(s.special === 'scout' && s.ability?.names.includes(p.name)),
    )
    const similar = viable.filter((q) => state.clues.some((c) => c.id === q.id && clueMatches(state, c)))
    const partner =
      known || pick(similar) || pick(viable) || pick(pool.filter((p) => p.id !== s.ability?.target))
    act('signal', (s.role === 'spy' ? partner : suspect(state))?.id || 'pass')
  }
  if (!s.special || s.ability || s.special === 'scout') return
  if (s.special === 'analyst') {
    if (pool.length >= 2) power(pool.slice(0, 2).map((p) => p.id))
    return
  }
  const target = pick(s.special === 'relay' ? pool.filter((p) => p.id !== s.signal) : pool)
  if (target && (s.special !== 'relay' || s.signal !== 'pass')) power([target.id])
}
function flightChoice(state, act) {
  const s = state.secret
  const raiderAboard = state.team.some((id) => id === state.me || s.intel?.includes(id))
  if (state.phase === 'discuss') {
    const seats = others(state)
      .map((p) => {
        const danger = state.history.filter((h) => h.hits > 0 && h.team.includes(p.id)).length
        const ally = s.raider && s.intel.includes(p.id)
        return {
          id: p.id,
          rank: Math.random() + (p.online ? 1 : 0) - (s.raider ? (ally ? 0.6 : 0) : danger * 0.45),
        }
      })
      .sort((a, b) => b.rank - a.rank)
    return act('propose', [
      state.me,
      ...seats.slice(0, state.route[state.round - 1] - 1).map((p) => p.id),
    ])
  }
  if (state.phase === 'ballot') {
    const flying = state.team.includes(state.me)
    const danger = state.history.some((h) => h.hits > 0 && h.team.every((id) => state.team.includes(id)))
    const yes = s.raider
      ? raiderAboard || chance(22)
      : flying || state.rejections >= 2 || chance(danger ? 22 : 61)
    const power = {
      envoy: yes && 'boost',
      analyst: !yes && 'audit',
      jammer: !yes && 'jam',
      hijacker: !yes && state.captain !== state.me && 'hijack',
    }[s.role]
    return act('ballot', (!s.spent && power) || (yes ? 'yes' : 'no'))
  }
  const card = s.canAmbush
    ? 'ambush'
    : s.raider
      ? state.team.length === 2 && state.round === 1 && chance(23)
        ? 'fly'
        : 'sabotage'
      : !s.spent && s.role === 'navigator'
        ? 'scan'
        : !s.spent && s.role === 'engineer' && (state.round > 1 || chance(50))
          ? 'rescue'
          : 'fly'
  act('mission', card)
}
// One public opinion per discussion, stable across reloads and other players' private actions.
// The speaker reasons from its seat, and only public player IDs and a line of dialogue are shared.
const opinions = new WeakMap()
export function botOpinion(room) {
  if (room.phase !== 'discuss' || room.mode === 'starfall-crew') return
  const last = opinions.get(room)
  if (
    last &&
    last.game === room.game &&
    last.round === room.round &&
    room.player(last.speaker)?.alive &&
    room.player(last.suspect)?.alive
  )
    return last
  const p = pick(room.alive.filter((q) => q.bot))
  if (!p) return
  const state = room.view(p)
  const choice = suspect(state)
  if (!choice || suspicion(state, choice) < -3) return
  const passed = state.clues.some(
    (c) => c.round === state.round && c.id === choice.id && c.kind === 'skip',
  )
  const line = passed
    ? 'pass'
    : state.clues.length
      ? pick(['clue', 'watch', 'vote'])
      : pick(['watch', 'vote', 'night'])
  const note = { game: state.game, round: state.round, speaker: p.id, suspect: choice.id, line }
  opinions.set(room, note)
  return note
}
function play(room, p) {
  // Snapshot the seat after each optional private action, before making another choice.
  const state = room.view(p)
  const act = (action, data) => {
    room.act(p, action, data)
    if (['signal', 'doublePower', 'scan'].includes(action))
      Object.assign(state.secret, room.view(p).secret)
  }
  const s = state.secret
  switch (state.phase) {
    case 'reveal':
      return act('ready')
    case 'night':
      return act('night', nightChoice(state))
    case 'guess':
      return act('guess', ghostGuess(state))
    case 'clues': {
      const [text, translation] = botClue(state)
      act('clue', { text })
      room.clues.at(-1).translation = translation
      return
    }
    case 'vote': {
      if (state.mode === 'double-trouble') signal(state, act)
      const options = others(state).filter((q) => !state.runoff || state.runoff.includes(q.id))
      const note = opinions.get(room)
      const announced =
        note?.speaker === p.id &&
        note.game === state.game &&
        note.round === state.round &&
        options.find((q) => q.id === note.suspect)
      const choice = announced || suspect(state, options)
      if (!choice || suspicion(state, choice) < -3) return act('abstain')
      return act('vote', choice.id)
    }
    case 'discuss': {
      if (state.mode === 'starfall-crew') return flightChoice(state, act)
      if (state.mode === 'double-trouble') signal(state, act)
      else if (!state.mode && others(state).length) {
        const power = {
          guardian: 'protect',
          saboteur: 'sabotage',
          gambler: 'predict',
          detective: 'scan',
        }[s.role]
        if (power && !s.power && !s.scan) act(power, suspect(state).id)
      }
      return act('ready')
    }
    case 'ballot':
    case 'mission':
      return flightChoice(state, act)
  }
}

function pending(room, p) {
  if (room.phase === 'guess') return room.out === p.id
  if (!p.alive) return false
  switch (room.phase) {
    case 'reveal':
      return !p.ready
    case 'clues':
      return room.turn === p.id
    case 'discuss':
      return room.mode === 'starfall-crew' ? room.captain === p.id : !p.ready
    case 'night':
      return !p.target
    case 'ballot':
    case 'vote':
      return !p.vote
    case 'mission':
      return room.team.includes(p.id) && !room.cards.has(p.id)
    default:
      return false
  }
}

const jobs = new WeakMap()
// Concurrent phases run in parallel. Clues are sequential, so give readers
// a complete beat for each one before the next speaker takes the table.
const delays = {
  clues: [2300, 3200],
  night: [5100, 7300],
  discuss: [5400, 8000],
  captain: [3200, 5100],
  guess: [3500, 5500],
  ballot: [2300, 4200],
  vote: [2300, 4200],
  mission: [3000, 4900],
  reveal: [1600, 3000],
}
// One bounded queue per active room. No per-seat timers survive a reset, switch or departure.
export function runBots(room, now, prompt, notify) {
  if (!room.active || !openTable(room) || !room.players.some((p) => p.bot)) return
  let batch = jobs.get(room)
  if (!batch || batch.prompt !== prompt) {
    batch = { prompt, due: new Map(), markAt: new Map() }
    jobs.set(room, batch)
  }
  const stage = room.phase,
    runoff = room.runoff
  let publicUpdate = false
  for (const p of room.players) {
    if (!p.bot || !pending(room, p)) continue
    if (!batch.due.has(p)) {
      const [min, max] = delays[stage === 'discuss' && room.mode === 'starfall-crew' ? 'captain' : stage]
      batch.due.set(p, now + randomInt(min, max))
      // Mark before locking. All roles have the same night completion window.
      if (stage === 'night' && room.packBallot(p)) batch.markAt.set(p, now + randomInt(2100, 3400))
    }
    if (batch.markAt.get(p) <= now) {
      batch.markAt.delete(p)
      if (room.packBallot(p) && batch.due.get(p) > now) {
        room.act(p, 'packPick', nightChoice(room.view(p)))
        const recipients = room.nightRecipients(p).filter((q) => !q.bot)
        if (recipients.length) notify(room, recipients)
      }
    }
    if (batch.due.get(p) > now) continue
    batch.due.delete(p)
    play(room, p)
    if (stage === 'night' && room.phase === 'night') {
      const allies = room.nightRecipients(p).filter((q) => !q.bot)
      if (allies.length) notify(room, allies)
    } else publicUpdate = true
    if (room.phase !== stage || stage === 'clues' || room.runoff !== runoff) break
  }
  if (publicUpdate) notify(room)
}
