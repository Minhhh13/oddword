import { randomInt } from 'node:crypto'
import { Room, check } from './game.js'

// Both games use a single simultaneous night. Even a regular villager has a
// private prediction to make, so playing on a phone never gives away a role.
const teams = {
  'midnight-manor': ['murderer', 'detective', 'doctor', 'witness', 'civil'],
  werewolf: ['wolf', 'seer', 'protector', 'hunter', 'villager'],
}
const evil = (p) => p.role === 'murderer' || p.role === 'wolf'
const guard = (p) => p.role === 'doctor' || p.role === 'protector'
const team = (p) => (evil(p) ? 'evil' : 'good')

function dealRoles(mode, options, n) {
  const [enemy, investigator, defender, extra, ordinary] = teams[mode]
  const count = options.enemies || Math.floor(n / 4)
  const deck = Array(count).fill(enemy)
  if (options.investigator) deck.push(investigator)
  if (options.guard) deck.push(defender)
  if (options.extra) deck.push(extra)
  check(count * 2 < n && deck.length <= n, 'balance')
  while (deck.length < n) deck.push(ordinary)
  for (let i = n - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

function assign(p, role) {
  Object.assign(p, {
    role,
    alive: !!role,
    ready: false,
    vote: null,
    target: null,
    previous: null,
    selfUsed: false,
    reports: [],
    points: 0,
  })
}

function countTargets(ids) {
  const totals = new Map()
  for (const id of ids) totals.set(id, (totals.get(id) || 0) + 1)
  const max = Math.max(0, ...totals.values())
  const leaders = [...totals.keys()].filter((id) => totals.get(id) === max)
  return { totals, max, leaders }
}

export class NightRoom extends Room {
  constructor(code, mode) {
    super(code)
    check(typeof mode === 'string' && Object.hasOwn(teams, mode))
    this.mode = mode
    this.options = {
      enemies: 0,
      nightTimer: 45,
      dayTimer: 0,
      investigator: true,
      guard: true,
      extra: false,
      reveal: false,
      autoReveal: false,
    }
  }

  settings(opts) {
    check(this.phase === 'lobby' && opts && typeof opts === 'object')
    const { enemies, nightTimer, dayTimer } = opts
    check(Number.isInteger(enemies) && enemies >= 0 && enemies <= 6)
    check([20, 30, 45, 60, 90].includes(nightTimer))
    check([0, 30, 60, 90, 120, 180].includes(dayTimer))
    const result = { enemies, nightTimer, dayTimer }
    for (const key of ['investigator', 'guard', 'extra', 'reveal', 'autoReveal']) {
      check(typeof opts[key] === 'boolean')
      result[key] = opts[key]
    }
    this.options = result
  }

  start() {
    check(this.phase === 'lobby')
    const n = this.online.length
    check(n >= 4, 'few')
    const deck = dealRoles(this.mode, this.options, n)
    for (const p of this.players) assign(p, p.socket ? deck.pop() : null)
    this.game++
    this.round = 0
    this.stalemate = 0
    this.rolesRevealed = false
    this.chat = []
    this.history = []
    this.winner = null
    this.transition('reveal', 60)
  }

  transition(phase, seconds = 0) {
    this.phase = phase
    this.deadline = seconds ? Date.now() + seconds * 1000 : 0
    this.runoff = null
    for (const p of this.players) {
      p.ready = false
      p.vote = null
    }
  }

  roundStart() {
    this.round++
    this.roundSize = this.alive.length
    for (const p of this.players) p.target = null
    this.transition('night', this.options.nightTimer)
  }

  targets(p) {
    if (!p.alive || this.phase !== 'night') return []
    return this.alive
      .filter((q) => {
        if (evil(p)) return !evil(q)
        if (guard(p) && q.id === p.previous) return false
        if (q === p) return p.role === 'doctor' && !p.selfUsed
        return true
      })
      .map((q) => q.id)
  }

  // The Socket.IO layer sends a private update, not an observable broadcast
  // for each turn. Teammates can coordinate by seeing each other's choices.
  nightRecipients(p) {
    if (this.phase !== 'night') return this.online
    return evil(p) ? this.online.filter((q) => q.alive && evil(q)) : [p]
  }

  attack() {
    const choices = this.alive.filter((p) => evil(p) && p.target && p.target !== 'skip')
    const { leaders } = countTargets(choices.map((p) => p.target))
    return leaders.length ? this.player(leaders[randomInt(leaders.length)]) : null
  }

  report(p, attacked, victim) {
    const target = evil(p) ? attacked : this.player(p.target)
    if (!target) return
    const result = { round: this.round, kind: p.role, name: target.name }
    if (evil(p)) result.success = !!victim
    else if (p.role === 'detective') result.evil = evil(target)
    else if (p.role === 'seer') result.role = target.role
    else if (guard(p)) result.success = target === attacked
    else if (p.role === 'witness') {
      result.visitors = this.alive
        .filter((q) => {
          if (evil(q)) return target === attacked && q.target && q.target !== 'skip'
          return (guard(q) || q.role === 'detective') && q.target === target.id
        })
        .map((q) => q.name)
    } else if (p.role !== 'hunter') result.success = target === victim
    p.reports.push(result)
  }

  dawn() {
    const attacked = this.attack()
    const defender = this.alive.find(guard)
    const victim = attacked && defender?.target === attacked.id ? null : attacked
    // Read all choices against the same snapshot, even when the actor will die.
    for (const p of this.alive) {
      this.report(p, attacked, victim)
      if (guard(p)) {
        p.previous = this.player(p.target)?.id ?? null
        if (p.previous === p.id) p.selfUsed = true
      }
    }
    const event = { type: 'night', round: this.round, totals: [] }
    this.eliminate(event, victim)
    this.history.push(event)
    if (!this.win()) this.transition('discuss', this.options.dayTimer)
  }

  eliminate(event, victim) {
    if (!victim) return
    const out = (p) => {
      p.alive = false
      return { id: p.id, name: p.name, avatar: p.avatar, role: this.options.reveal ? p.role : null }
    }
    Object.assign(event, out(victim))
    this.stalemate = 0
    // Resolve both deaths before checking parity. The hunter's current mark
    // expires at the next sunset and does not trigger on a kick or disconnect.
    if (victim.role === 'hunter') {
      const mark = this.player(victim.target)
      if (mark?.alive) {
        // Only top-level history portraits go through the per-connection
        // photo cache. The follow-up line needs no second image payload.
        const { id, name, role } = out(mark)
        event.shot = { id, name, role }
      }
    }
  }

  beginVote(runoff = null) {
    this.transition('vote', 60)
    this.runoff = runoff
  }

  tally(skip = false) {
    const ballots = skip ? [] : this.alive.map((p) => p.vote).filter(Boolean)
    const abstained = ballots.filter((id) => id === 'abstain').length
    const { totals, max, leaders } = countTargets(ballots.filter((id) => id !== 'abstain'))
    const tie = max > 0 && max >= abstained && (leaders.length > 1 || max === abstained)
    if (tie && !this.runoff) return this.beginVote(leaders)
    const event = {
      type: 'vote',
      round: this.round,
      abstained,
      skipped: !ballots.length || abstained > max,
      tie,
      totals: [...totals].map(([id, count]) => ({ name: this.player(id).name, count })),
    }
    if (!tie && !event.skipped) this.eliminate(event, this.player(leaders[0]))
    this.history.push(event)
    this.stalemate = this.alive.length === this.roundSize ? this.stalemate + 1 : 0
    if (!this.win()) this.transition('recap', 20)
  }

  win() {
    const alive = this.alive
    const enemies = alive.filter(evil).length
    if (!alive.length) this.end('draw')
    else if (!enemies) this.end('good')
    else if (2 * enemies >= alive.length) this.end('evil')
    else if (this.stalemate >= 3) this.end('draw')
    else return false
    return true
  }

  end(winner) {
    this.winner = winner
    this.rolesRevealed = this.options.autoReveal
    this.transition('end')
    for (const p of this.players) {
      p.points = p.role && team(p) === winner ? 1 : 0
      p.score += p.points
    }
  }

  remove(p) {
    this.players = this.players.filter((q) => q !== p)
    if (p.id === this.host) this.transfer()
    if (!p.alive || !this.active) return
    this.stalemate = 0
    if (this.win()) return
    if (this.phase === 'night') {
      for (const q of this.alive) if (q.target === p.id) q.target = null
      if (this.alive.every((q) => q.target)) this.dawn()
    } else if (this.phase === 'vote') {
      for (const q of this.alive) if (q.vote === p.id) q.vote = null
      if (this.runoff?.includes(p.id)) this.beginVote()
      else if (this.alive.every((q) => q.vote)) this.tally()
    } else if (['reveal', 'discuss'].includes(this.phase) && this.alive.every((q) => q.ready)) {
      this.advance()
    }
  }

  advance() {
    switch (this.phase) {
      case 'reveal':
      case 'recap':
        return this.roundStart()
      case 'night':
        return this.dawn()
      case 'discuss':
        return this.beginVote()
      case 'vote':
        return this.tally()
      default:
        check(false)
    }
  }

  timeout() {
    if (!this.deadline || this.deadline > Date.now()) return false
    this.advance()
    return true
  }

  get muted() {
    return this.phase === 'reveal' || this.phase === 'night'
  }

  act(p, action, d) {
    check(this.players.includes(p))
    switch (action) {
      case 'night':
        check(this.phase === 'night' && p.alive && !p.target)
        check(d === 'skip' || this.targets(p).includes(d))
        p.target = d
        if (this.alive.every((q) => q.target)) this.dawn()
        break
      case 'advance':
      case 'skipVote':
        check(p.id === this.host, 'host')
        check(d === this.phase)
        if (action === 'advance') return this.advance()
        check(d === 'vote' || d === 'discuss')
        return this.tally(true)
      case 'reset':
        super.act(p, action, d)
        for (const q of this.players) assign(q, null)
        this.history = []
        this.stalemate = 0
        break
      case 'chat':
        check(!this.muted)
        return super.act(p, action, d)
      case 'start':
      case 'settings':
      case 'ready':
      case 'vote':
      case 'abstain':
      case 'profile':
      case 'transfer':
      case 'clear':
      case 'revealRoles':
        return super.act(p, action, d)
      default:
        check(false)
    }
  }

  secret(p) {
    if (!p.role) return null
    const choice = (q) => (this.phase === 'night' ? q.target : null)
    const allies = p.alive && evil(p) ? this.alive.filter((q) => q !== p && evil(q)) : []
    return {
      role: p.role,
      team: team(p),
      vote: p.vote,
      target: choice(p),
      targets: this.targets(p),
      previous: p.previous,
      selfUsed: p.selfUsed,
      allies: allies.map((q) => ({ id: q.id, name: q.name, target: choice(q) })),
      reports: p.reports,
    }
  }

  view(p) {
    const playing = this.phase !== 'lobby'
    const end = this.phase === 'end'
    const show = end && this.rolesRevealed
    return {
      mode: this.mode,
      code: this.code,
      host: this.host,
      me: p.id,
      phase: this.phase,
      game: this.game,
      options: this.options,
      muted: this.muted,
      players: this.players.map((q) => ({
        id: q.id,
        name: q.name,
        avatar: q.avatar,
        online: !!q.socket,
        score: end && !show ? q.score - (q.points ?? 0) : q.score,
        alive: q.alive,
        ready: !!q.ready,
        voted: !!q.vote,
        watch: playing && !q.role,
        ...(show && { role: q.role, points: q.points }),
      })),
      ...(playing && {
        round: this.round,
        history: this.history,
        stalemate: this.stalemate,
        runoff: this.runoff,
        secret: this.secret(p),
        turn: null,
        clues: [],
        ...(end && { winner: this.winner, rolesRevealed: show }),
      }),
      deadline: this.deadline,
      now: Date.now(),
    }
  }
}
