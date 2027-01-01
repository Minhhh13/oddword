import { randomInt } from 'node:crypto'
import { Room, check } from './game.js'

// Both games use a single simultaneous night. Even a regular villager has a
// private prediction to make, so playing on a phone never gives away a role.
const teams = {
  'midnight-manor': ['murderer', 'detective', 'doctor', 'witness', 'civil'],
  werewolf: ['wolf', 'seer', 'protector', 'hunter', 'villager'],
}
// Named attackers replace regular attackers. Twins take two village seats.
const packRoles = ['alpha', 'cub', 'mistwolf', 'direwolf']
const villageRoles = [
  'witch',
  'elder',
  'fool',
  'tracker',
  'twins',
  'ranger',
  'medium',
  'drunk',
  'mayor',
  'blacksmith',
  'oracle',
  'bard',
]
const killers = ['forger', 'prowler', 'mastermind']
const guestRoles = ['locksmith', 'coroner', 'barrister', 'valet', 'concierge', 'courier', 'inspector']
const expansion = {
  'midnight-manor': { enemies: killers, allies: guestRoles },
  werewolf: { enemies: packRoles, allies: villageRoles },
}
const optionalRoles = (mode) => [...expansion[mode].enemies, ...expansion[mode].allies]
const evil = (p) =>
  p.role === 'murderer' || p.role === 'wolf' || packRoles.includes(p.role) || killers.includes(p.role)
const guard = (p) => p.role === 'doctor' || p.role === 'protector'
const team = (p) => (evil(p) ? 'evil' : 'good')

function dealRoles(mode, options, n) {
  const [enemy, investigator, defender, extra, ordinary] = teams[mode]
  const deck = expansion[mode].enemies.filter((role) => options[role])
  const special = expansion[mode].allies.filter((role) => options[role])
  if (options.investigator) special.push(investigator)
  if (options.guard) special.push(defender)
  if (options.extra) special.push(extra)
  if (mode === 'werewolf' && options.twins) special.push('twins')
  // At the room limit, keep all enabled roles by reducing only generic enemies.
  const count =
    options.enemies || Math.max(1, deck.length, Math.min(Math.floor(n / 4), 20 - special.length))
  check(count >= deck.length && count * 2 < n && count + special.length <= n, 'balance')
  while (deck.length < count) deck.push(enemy)
  deck.push(...special)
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
    packPick: null,
    previous: null,
    selfUsed: false,
    spent: false,
    ward: false,
    alibi: false,
    lastVisit: null,
    lastBallot: null,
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
      nightTimer: mode === 'werewolf' ? 60 : 45,
      dayTimer: 0,
      investigator: true,
      guard: true,
      extra: false,
      reveal: false,
      autoReveal: false,
    }
    for (const role of optionalRoles(mode)) this.options[role] = false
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
    // A preset from before the expansion has none of these fields.
    for (const role of optionalRoles(this.mode)) {
      check(opts[role] === undefined || typeof opts[role] === 'boolean')
      result[role] = !!opts[role]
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
    this.furyRound = null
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
    for (const p of this.players) {
      p.target = null
      p.packPick = null
      p.alibi = false
    }
    this.transition('night', this.options.nightTimer)
  }

  targets(p) {
    if (!p.alive || this.phase !== 'night') return []
    if (p.role === 'inspector' && this.round === 1) return []
    if (p.role === 'medium' || p.role === 'coroner')
      return this.players.filter((q) => !q.alive && q.role).map((q) => q.id)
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

  // A draft is visible to the living pack only. Reuse exactly the same
  // counting and tie-break rules for the live preview and the real attack.
  attackVotes(blocked, preview = false) {
    const pick = (q) => q.target || (preview ? q.packPick : null)
    const choices = this.alive.filter((q) => q !== blocked && evil(q) && pick(q) && pick(q) !== 'skip')
    const { leaders } = countTargets(choices.map(pick))
    const chief = choices.find((q) => q.role === 'alpha' || q.role === 'mastermind')
    const winner =
      leaders.length === 1 ? leaders[0] : chief && leaders.includes(pick(chief)) ? pick(chief) : null
    return { leaders, winner }
  }

  packBallot(p) {
    if (this.mode !== 'werewolf' || this.phase !== 'night' || !p.alive || !evil(p)) return null
    const wolves = this.alive.filter(evil)
    if (wolves.length < 2) return null
    return {
      members: wolves.map((q) => ({
        id: q.id,
        name: q.name,
        pick: q.target || q.packPick,
        locked: !!q.target,
      })),
      alpha: wolves.find((q) => q.role === 'alpha')?.id ?? null,
      ...this.attackVotes(null, true),
    }
  }

  attack(blocked) {
    const { leaders, winner } = this.attackVotes(blocked)
    if (winner) return this.player(winner)
    return leaders.length ? this.player(leaders[randomInt(leaders.length)]) : null
  }

  // Build the night's visits before resolving any deaths or consuming powers.
  // Predictions leave no trace. Pack voters travel to the pack's final choice.
  visit(p, attacked) {
    if (!p.target || p.target === 'skip') return null
    if (evil(p)) return attacked
    if (
      guard(p) ||
      [
        'detective',
        'seer',
        'hunter',
        'tracker',
        'ranger',
        'valet',
        'oracle',
        'concierge',
        'bard',
      ].includes(p.role) ||
      (!p.spent && ['blacksmith', 'witch', 'locksmith', 'barrister', 'courier'].includes(p.role))
    )
      return this.player(p.target)
    return null
  }

  report(p, night) {
    if (p === night.blocked) {
      p.reports.push({ round: this.round, kind: 'locked' })
      return
    }
    const target = evil(p) ? night.attacked : this.player(p.target)
    if (!target) return
    const result = { round: this.round, kind: p.role, name: target.name }
    if (evil(p)) {
      result.success = target === night.victim
      if (p.role === 'direwolf' && result.success && night.visits.get(p)) result.role = target.role
      if (p.role === 'prowler' && night.visits.get(p))
        result.visitors = this.alive
          .filter((q) => !evil(q) && night.visits.get(q) === target)
          .map((q) => q.name)
    } else if (p.role === 'detective') {
      const disguise = target.role === 'forger' && !target.spent
      if (disguise) target.spent = true
      result.evil = evil(target) && !disguise
    } else if (p.role === 'coroner') {
      result.role = target.role
      result.destination = target.lastVisit
    } else if (p.role === 'valet') result.success = p === night.victim && target === night.attacked
    else if (p.role === 'oracle') {
      // Resolve against the same living seats as all other simultaneous actions.
      const seats = this.alive
      const i = seats.indexOf(target)
      const neighbors = [seats[(i + seats.length - 1) % seats.length], seats[(i + 1) % seats.length]]
      result.neighbors = neighbors.map((q) => q.name)
      result.evil = neighbors.some(evil)
    } else if (p.role === 'seer') result.role = target.role === 'drunk' ? 'wolf' : target.role
    else if (p.role === 'medium') result.role = target.role
    else if (guard(p)) result.success = night.protected
    else if (p.role === 'witness' || p.role === 'ranger') {
      result.visitors = this.alive
        .filter((q) => q !== p && q.role !== 'mistwolf' && night.visits.get(q) === target)
        .map((q) => q.name)
    } else if (p.role === 'inspector') {
      result.ballot = target.lastBallot
    } else if (p.role === 'bard') {
      result.active = target.role !== 'mistwolf' && !!night.visits.get(target)
    } else if (p.role === 'tracker' || p.role === 'concierge') {
      const visit = target.role === 'mistwolf' ? null : night.visits.get(target)
      result.visitors = visit ? [visit.name] : []
    } else if (p.role !== 'hunter') {
      if (!p.spent && ['witch', 'blacksmith', 'locksmith', 'barrister', 'courier'].includes(p.role)) {
        result.success = true
        p.spent = true
        if (p.role === 'courier')
          target.reports.push({ round: this.round, kind: 'letter', name: p.name })
      } else {
        result.kind = this.mode === 'werewolf' ? 'villager' : 'civil'
        result.success = target === night.victim || target === night.poison
      }
    }
    p.reports.push(result)
  }

  dawn() {
    const actors = this.alive
    // If the clock expires (or the host calls dawn), honor the last marked vote.
    for (const p of actors) {
      if (!p.target && p.packPick && evil(p)) p.target = p.packPick
      p.packPick = null
    }
    const visits = new Map()
    // A lock traps one person, never the rest of the attackers. A cancelled
    // ability does not spend its charge or create a visit for the Witness.
    const locksmith = actors.find((p) => p.role === 'locksmith' && !p.spent)
    const blocked = locksmith ? this.player(locksmith.target) : null
    const attacked = this.attack(blocked)
    for (const actor of actors) {
      const visit = actor === blocked ? null : this.visit(actor, attacked)
      visits.set(actor, visit)
      if (this.options.coroner) actor.lastVisit = visit?.name ?? null
    }
    const alibi = visits.get(actors.find((p) => p.role === 'barrister'))
    if (alibi) alibi.alibi = true
    const valet = actors.find((p) => p.role === 'valet')
    const poison = visits.get(actors.find((p) => p.role === 'witch'))
    const ward = visits.get(actors.find((p) => p.role === 'blacksmith'))
    if (ward) ward.ward = true
    // Protector, then ward, then Elder. Preserve any unused layer of defence.
    // A slain cub empowers only the next hunt, never the poison.
    const protectedByGuard =
      !!attacked && this.furyRound !== this.round && visits.get(actors.find(guard)) === attacked
    let victim = protectedByGuard ? null : attacked
    if (victim && visits.get(valet) === victim) victim = valet
    if (victim?.ward) {
      victim.ward = false
      victim = null
    } else if (victim?.role === 'elder' && !victim.spent) {
      victim.spent = true
      victim = null
    }
    const night = { attacked, victim, protected: protectedByGuard, poison, visits, blocked }
    for (const p of actors) {
      this.report(p, night)
      if (guard(p)) {
        p.previous = visits.get(p)?.id ?? null
        if (p.previous === p.id) p.selfUsed = true
      }
    }
    const event = { type: 'night', round: this.round, totals: [] }
    // Do not identify the source of either death by the order of the names.
    const victims = [...new Set([victim, poison].filter(Boolean))]
    if (victims.length === 2 && randomInt(2)) victims.reverse()
    this.eliminate(event, victims)
    this.history.push(event)
    if (!this.win()) this.transition('discuss', this.options.dayTimer)
  }

  eliminate(event, victims) {
    if (!victims.length) return
    const out = (p) => {
      p.alive = false
      if (p.role === 'cub') this.furyRound = this.round + 1
      return { id: p.id, name: p.name, role: this.options.reveal ? p.role : null }
    }
    Object.assign(event, out(victims[0]), { avatar: victims[0].avatar })
    if (victims[1]) event.second = out(victims[1])
    this.stalemate = 0
    // Resolve all deaths before checking parity. No duplicate shot if the mark
    // was killed by the other night action. Kicks and disconnects do not trigger it.
    const hunter = victims.find((p) => p.role === 'hunter')
    if (hunter) {
      const mark = this.player(hunter.target)
      if (mark?.alive) event.shot = out(mark)
    }
  }

  beginVote(runoff = null) {
    this.transition('vote', 60)
    this.runoff = runoff
  }

  tally(skip = false) {
    const ballots = skip
      ? []
      : this.alive.flatMap((p) => (!p.vote ? [] : p.role === 'mayor' ? [p.vote, p.vote] : [p.vote]))
    const abstained = ballots.filter((id) => id === 'abstain').length
    const { totals, max, leaders } = countTargets(ballots.filter((id) => id !== 'abstain'))
    const tie = max > 0 && max >= abstained && (leaders.length > 1 || max === abstained)
    if (tie && !this.runoff) return this.beginVote(leaders)
    // Record only the completed ballot, never a replaced vote or a host-skipped round.
    if (this.options.inspector)
      for (const p of this.alive) {
        p.lastBallot =
          skip || !p.vote
            ? null
            : p.vote === 'abstain'
              ? { abstain: true }
              : { name: this.player(p.vote).name }
      }
    const event = {
      type: 'vote',
      round: this.round,
      abstained,
      skipped: !ballots.length || abstained > max,
      tie,
      totals: [...totals].map(([id, count]) => ({ name: this.player(id).name, count })),
    }
    if (!tie && !event.skipped) {
      const target = this.player(leaders[0])
      if (target.alibi || (target.role === 'fool' && !target.spent)) {
        if (!target.alibi) target.spent = true
        event.saved = { id: target.id, name: target.name }
      } else this.eliminate(event, [target])
    }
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
    // The Medium or Coroner may have selected someone who leaves after elimination.
    if (this.phase === 'night') {
      for (const q of this.alive) {
        if (q.target === p.id) q.target = null
        if (q.packPick === p.id) q.packPick = null
      }
      if (evil(p) && this.alive.filter(evil).length < 2) for (const q of this.alive) q.packPick = null
    }
    if (!this.active || !p.alive) return
    this.stalemate = 0
    if (this.win()) return
    if (this.phase === 'night') {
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
      case 'packPick':
        check(this.packBallot(p) && !p.target)
        check(d === 'skip' || this.targets(p).includes(d))
        p.packPick = d
        break
      case 'night':
        check(this.phase === 'night' && p.alive && !p.target)
        check(d === 'skip' || this.targets(p).includes(d))
        if (!p.bot && p.packPick) check(p.packPick === d, 'stale')
        p.target = d
        p.packPick = null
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
        this.furyRound = null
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
    const pack = this.packBallot(p)
    const choice = (q) => (this.phase === 'night' ? q.target : null)
    const twin = p.role === 'twins' && this.players.find((q) => q !== p && q.role === 'twins')
    const allies = p.alive && evil(p) ? this.alive.filter((q) => q !== p && evil(q)) : []
    return {
      role: p.role,
      team: team(p),
      vote: p.vote,
      target: choice(p),
      targets: this.targets(p),
      previous: p.previous,
      selfUsed: p.selfUsed,
      spent: p.spent,
      ...(this.mode === 'werewolf' && {
        twin: twin ? { id: twin.id, name: twin.name } : null,
        empowered: evil(p) && p.alive && this.phase === 'night' && this.furyRound === this.round,
      }),
      ...(pack && { pack }),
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
