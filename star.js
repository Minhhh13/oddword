import { randomInt } from 'node:crypto'
import { Room, check } from './game.js'

const raiderRoles = ['jammer', 'corsair', 'hijacker']
const crewRoles = ['engineer', 'scout', 'navigator', 'envoy', 'analyst']
const raider = (p) => p.role === 'raider' || raiderRoles.includes(p.role)
const shuffle = (items) => {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function manifest(n) {
  const size = Math.min(6, Math.max(2, Math.ceil(n / 3)))
  return {
    enemies: Math.max(2, Math.floor(n / 3)),
    route: [size, size + 1, size, size + 2, size + 1],
  }
}

// All departures, votes, hidden cards and scoring live on the server.
// The public flight log only records totals from completed missions.
export class StarRoom extends Room {
  constructor(code) {
    super(code)
    this.mode = 'starfall-crew'
    this.options = {
      timer: 0,
      engineer: true,
      scout: true,
      autoReveal: false,
      navigator: false,
      envoy: false,
      jammer: false,
      corsair: false,
      analyst: false,
      hijacker: false,
    }
  }
  settings(o) {
    check(this.phase === 'lobby' && [0, 30, 60, 90, 120].includes(o?.timer))
    const next = { timer: o.timer }
    for (const key of [...crewRoles, ...raiderRoles, 'autoReveal']) {
      // Missing keys in an older saved flight plan are simply off.
      check(o[key] === undefined || typeof o[key] === 'boolean')
      next[key] = !!o[key]
    }
    this.options = next
  }
  start() {
    check(this.phase === 'lobby')
    const seats = this.online
    check(seats.length >= 5, 'few')
    const { enemies, route } = manifest(seats.length)
    const raiders = raiderRoles.filter((role) => this.options[role])
    const specialists = crewRoles.filter((role) => this.options[role])
    check(raiders.length <= enemies && enemies + specialists.length <= seats.length, 'balance')
    this.game++
    this.route = route
    this.round = 1
    this.rejections = 0
    this.nextCaptain = null
    this.history = []
    this.successes = 0
    this.failures = 0
    this.rolesRevealed = false
    this.chat = []
    const roles = [...raiders, ...Array(enemies - raiders.length).fill('raider'), ...specialists]
    for (const p of this.players) {
      Object.assign(p, {
        role: null,
        alive: false,
        ready: false,
        points: 0,
        spent: false,
        beacon: null,
        reading: null,
      })
    }
    const crew = shuffle(seats)
    crew.forEach((p, i) => Object.assign(p, { role: roles[i] || 'pilot', alive: true }))
    const scout = crew.find((p) => p.role === 'scout')
    if (scout) {
      const loyal = crew.filter((q) => q !== scout && !raider(q))
      scout.beacon = shuffle([crew[randomInt(enemies)].id, loyal[randomInt(loyal.length)].id])
    }
    this.captain = seats[randomInt(seats.length)].id
    this.team = []
    this.move('reveal')
  }
  move(phase) {
    this.phase = phase
    this.deadline =
      ['reveal', 'discuss', 'ballot', 'mission'].includes(phase) && this.options.timer
        ? Date.now() + this.options.timer * 1000
        : 0
    this.players.forEach((p) => {
      p.ready = false
      p.vote = null
    })
    this.cards = new Map()
    if (phase === 'discuss') this.team = []
  }
  rotate() {
    if (this.nextCaptain) {
      this.captain = this.nextCaptain
      this.nextCaptain = null
      return
    }
    const seats = this.alive
    this.captain = seats[(seats.findIndex((p) => p.id === this.captain) + 1) % seats.length].id
  }
  propose(ids) {
    check(
      Array.isArray(ids) &&
        ids.length === this.route[this.round - 1] &&
        new Set(ids).size === ids.length &&
        ids.every((id) => this.player(id)?.alive),
    )
    this.team = [...ids]
    this.move('ballot')
  }
  ballot() {
    // Publish ordinary votes and the combined adjustment, never the actor.
    const votes = this.alive.map((p) => ({ id: p.id, yes: p.vote === 'yes' || p.vote === 'boost' }))
    const yes = votes.filter((v) => v.yes).length
    const shift =
      Number(this.alive.some((p) => p.vote === 'boost')) -
      Number(yes > 0 && this.alive.some((p) => p.vote === 'jam'))
    const approved = yes + shift > votes.length / 2
    // Count actual people, before any signal adjustment. Only the Analyst
    // receives this reading. The ballot index distinguishes repeated attempts.
    const analyst = this.alive.find((p) => p.vote === 'audit')
    if (analyst) {
      analyst.reading = {
        ballot: this.history.length + 1,
        count: votes.filter((v) => v.yes && raider(this.player(v.id))).length,
      }
    }
    this.history.push({
      round: this.round,
      captain: this.captain,
      team: this.team,
      votes,
      approved,
      ...(shift && { shift }),
    })
    if (approved) return this.move('mission')
    if (this.options.hijacker) {
      // Every rejection uses the lottery, so the normal seat order cannot
      // single out a Hijacker. The winner becomes public only on rotation.
      const eligible = this.alive.filter((p) => p.id !== this.captain)
      const takeover = eligible.find((p) => p.vote === 'hijack')
      this.nextCaptain = (takeover || eligible[randomInt(eligible.length)]).id
    }
    this.rejections++
    if (this.rejections === 3) return this.finish({ grounded: true, success: false })
    this.move('recap')
  }
  land() {
    // Resolve all cards together. Aborted flights don't spend one-use cards.
    const passengers = this.team.map((id) => this.player(id))
    let hits = 0
    let rescued = false
    for (const p of passengers) {
      const card = this.cards.get(p.id)
      if (card === 'sabotage') hits++
      if (card === 'ambush') hits += 2
      if (card === 'rescue') rescued = true
      if (card === 'scan') p.reading = { round: this.round, count: passengers.filter(raider).length }
      if (['scan', 'ambush', 'rescue'].includes(card)) p.spent = true
    }
    this.finish({ hits, rescued, success: hits <= Number(rescued) })
  }
  canAmbush(p) {
    return (
      p.role === 'corsair' &&
      !p.spent &&
      this.phase === 'mission' &&
      this.team.length >= 3 &&
      this.team.includes(p.id) &&
      this.team.every((id) => id === p.id || !raider(this.player(id)))
    )
  }
  finish(outcome) {
    Object.assign(this.history.at(-1), outcome)
    if (outcome.success) this.successes++
    else this.failures++
    if (Math.max(this.successes, this.failures) < 3) return this.move('recap')
    this.winner = this.successes === 3 ? 'crew' : 'raider'
    this.rolesRevealed = this.options.autoReveal
    for (const p of this.alive) {
      p.points = Number(raider(p) === (this.winner === 'raider'))
      p.score += p.points
    }
    this.move('end')
  }
  advance() {
    switch (this.phase) {
      case 'reveal':
        return this.move('discuss')
      case 'discuss':
        return this.propose(
          // Keep a random order within each group. A disconnected captain
          // should not strand the replacement team when others can fly.
          shuffle(this.alive)
            .sort((a, b) => Number(!!b.socket) - Number(!!a.socket))
            .slice(0, this.route[this.round - 1])
            .map((p) => p.id),
        )
      case 'ballot':
        return this.ballot()
      case 'mission':
        // Never let a host force a successful flight before everyone has played.
        if (this.cards.size < this.team.length) {
          this.rejections++
          this.history.at(-1).aborted = true
          if (this.rejections === 3) return this.finish({ grounded: true, success: false })
          return this.move('recap')
        }
        return this.land()
      case 'recap':
        if ('success' in this.history.at(-1)) {
          this.round++
          this.rejections = 0
        }
        this.rotate()
        return this.move('discuss')
      default:
        check(false)
    }
  }
  timeout() {
    if (!this.deadline || this.deadline > Date.now()) return false
    this.advance()
    return true
  }
  remove(p) {
    // A terminal departure would unbalance a hidden fixed team. Disconnects keep seats.
    if (this.active && p.alive) {
      this.cancelled = p.name
      this.act(this.player(this.host), 'reset')
    }
    super.remove(p)
  }
  act(p, action, d) {
    check(this.players.includes(p))
    switch (action) {
      case 'start':
        check(p.id === this.host, 'host')
        this.start()
        this.cancelled = null
        return
      case 'ready':
        check(p.alive && this.phase === 'reveal')
        p.ready = true
        if (this.alive.every((q) => q.ready)) this.advance()
        return
      case 'propose':
        check(p.alive && p.id === this.captain && this.phase === 'discuss')
        return this.propose(d)
      case 'ballot':
        check(p.alive && this.phase === 'ballot' && !p.vote)
        if (d !== 'yes' && d !== 'no') {
          check(
            !p.spent &&
              ((p.role === 'envoy' && d === 'boost') ||
                (p.role === 'jammer' && d === 'jam') ||
                (p.role === 'analyst' && d === 'audit') ||
                (p.role === 'hijacker' && d === 'hijack' && p.id !== this.captain)),
          )
          p.spent = true
        }
        p.vote = d
        if (this.alive.every((q) => q.vote)) this.ballot()
        return
      case 'mission':
        check(this.phase === 'mission' && p.alive && this.team.includes(p.id) && !this.cards.has(p.id))
        check(
          d === 'fly' ||
            (d === 'sabotage' && raider(p)) ||
            (d === 'rescue' && p.role === 'engineer' && !p.spent) ||
            (d === 'scan' && p.role === 'navigator' && !p.spent) ||
            (d === 'ambush' && this.canAmbush(p)),
        )
        this.cards.set(p.id, d)
        if (this.cards.size === this.team.length) this.land()
        return
      case 'advance':
        check(this.host === p.id, 'host')
        check(d === this.phase)
        if (this.phase === 'discuss') check(!this.player(this.captain)?.socket)
        if (this.phase === 'ballot') check(this.alive.some((q) => !q.vote && !q.socket))
        if (this.phase === 'mission')
          check(this.team.some((id) => !this.cards.has(id) && !this.player(id)?.socket))
        return this.advance()
      case 'reset':
        super.act(p, action, d)
        this.cards?.clear()
        this.nextCaptain = null
        this.history = []
        for (const q of this.players) Object.assign(q, { reading: null, spent: false, beacon: null })
        return
      case 'transfer':
      case 'settings':
      case 'chat':
      case 'clear':
      case 'profile':
      case 'revealRoles':
        return super.act(p, action, d)
      default:
        check(false)
    }
  }
  view(p) {
    const end = this.phase === 'end'
    const shown = end && this.rolesRevealed
    const playing = this.phase !== 'lobby'
    const seats = playing ? this.alive : this.online
    return {
      mode: this.mode,
      phase: this.phase,
      code: this.code,
      host: this.host,
      me: p.id,
      game: this.game,
      options: this.options,
      now: Date.now(),
      deadline: this.deadline,
      rolesRevealed: shown,
      cancelled: this.cancelled,
      enemies: manifest(seats.length).enemies,
      players: this.players.map((q) => ({
        id: q.id,
        name: q.name,
        avatar: q.avatar,
        online: !!q.socket,
        alive: q.alive,
        ready: !!q.ready,
        voted: !!q.vote,
        watch: playing && !q.role,
        score: end && !shown ? q.score - (q.points || 0) : q.score,
        ...(shown && { role: q.role, points: q.points }),
      })),
      ...(playing && {
        round: this.round,
        captain: this.captain,
        team: this.team,
        route: this.route,
        rejections: this.rejections,
        successes: this.successes,
        failures: this.failures,
        history: this.history,
        submitted: this.cards.size,
        abortable:
          this.phase === 'mission' &&
          this.team.some((id) => !this.cards.has(id) && !this.player(id)?.socket),
        secret: p.role
          ? {
              role: p.role,
              raider: raider(p),
              spent: p.spent,
              ...(['navigator', 'analyst'].includes(p.role) && { reading: p.reading }),
              ...(p.role === 'corsair' && { canAmbush: this.canAmbush(p) }),
              vote: p.vote,
              card: this.cards.get(p.id),
              intel: raider(p)
                ? this.alive.filter((q) => raider(q) && q !== p).map((q) => q.id)
                : p.beacon,
            }
          : null,
        ...(end && { winner: this.winner }),
      }),
    }
  }
}
