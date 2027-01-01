import { randomInt } from 'node:crypto'
import { Room, check } from './game.js'

const specialists = {
  relay: 'spy',
  scout: 'spy',
  jammer: 'civil',
  analyst: 'civil',
  tracker: 'civil',
  warden: 'civil',
}
const selected = (opts) =>
  Object.fromEntries(Object.keys(specialists).map((key) => [key, opts[key] === true]))

// A signal is private. The vote is a separate action with public, anonymous totals.
// Neither the spies nor anyone watching can inspect the other spy's signal.
export class DoubleRoom extends Room {
  constructor(code) {
    super(code)
    this.mode = 'double-trouble'
    Object.assign(this.options, { spies: 2, aware: true, rounds: 3, echo: true }, selected({}))
  }

  settings(opts) {
    check(opts && [2, 3, 4, 5].includes(opts.rounds))
    // Whitelist common settings so an Oddword preset cannot add extra roles.
    const { cats, hideCategories, timer, reveal, autoReveal, rounds, echo } = opts
    super.settings({ cats, hideCategories, timer, reveal, autoReveal, spies: 2, aware: true })
    Object.assign(this.options, { rounds, echo: !!echo }, selected(opts))
  }

  minimum() {
    return Math.max(
      5,
      2 +
        Object.keys(specialists).filter((key) => specialists[key] === 'civil' && this.options[key])
          .length,
    )
  }

  start() {
    check(this.phase === 'lobby')
    check(this.online.length >= this.minimum(), 'few')
    super.start()
    this.reason = null
    this.transmissions = []
    for (const p of this.players) {
      p.signal = null
      p.echo = null
      p.signalLocked = false
      p.special = null
      p.ability = null
    }
    // Deal a second, private identity within each team. Seat order must not reveal it.
    for (const [key, side] of Object.entries(specialists)) {
      if (!this.options[key]) continue
      const pool = this.alive.filter((p) => p.role === side && !p.special)
      pool[randomInt(pool.length)].special = key
    }
  }

  roundStart() {
    for (const p of this.players) {
      p.signal = null
      p.signalLocked = false
    }
    super.roundStart()
  }

  beginVote(runoff = null) {
    // A departing candidate can restart a ballot. Keep the first lock intact.
    if (runoff) for (const p of this.alive) p.signalLocked = true
    super.beginVote(runoff)
  }

  // A specialist may use their equipment once per game, before sealing a ballot.
  activate(p, data) {
    check(p.special && p.special === data?.role && !p.ability)
    const targets = data.targets
    const count = p.special === 'scout' ? 0 : p.special === 'analyst' ? 2 : 1
    check(Array.isArray(targets) && targets.length === count && new Set(targets).size === count)
    const people = targets.map((id) => this.player(id))
    check(people.every((q) => q?.alive && q !== p))
    const result = { round: this.round, names: people.map((q) => q.name) }
    if (p.special === 'scout') {
      const pool = this.alive.filter((q) => q.role === 'civil')
      check(pool.length)
      result.names.push(pool[randomInt(pool.length)].name)
    } else if (p.special === 'analyst') {
      result.same = people[0].role === people[1].role
    } else {
      if (p.special === 'relay') check(this.player(p.signal)?.alive && p.signal !== targets[0])
      result.target = targets[0]
    }
    p.ability = result
  }

  currentTarget(p) {
    return p?.ability?.round === this.round ? p.ability.target : null
  }

  // Reuse the normal ballot and runoff rules. A Warden can never save a spy.
  powerHolder(role) {
    if (role !== 'guardian') return super.powerHolder(role)
    const targetId = this.currentTarget(this.players.find((p) => p.special === 'warden'))
    if (this.player(targetId)?.role === 'civil') return { targetId }
  }

  act(p, action, data) {
    if (action === 'signal' || action === 'doublePower') {
      check(
        p.alive &&
          this.players.includes(p) &&
          !p.signalLocked &&
          (this.phase === 'discuss' || (this.phase === 'vote' && !this.runoff && !p.vote)),
      )
      if (action === 'doublePower') return this.activate(p, data)
      check(data === 'pass' || (data !== p.id && this.player(data)?.alive))
      if (p.special === 'relay') check(data !== this.currentTarget(p))
      p.signal = data
      return
    }
    super.act(p, action, data)
    if (action === 'vote' || action === 'abstain') p.signalLocked = true
    if (action === 'skipVote') this.resolve()
  }

  remove(p) {
    // Leaving a room is distinct from a temporary dropped connection.
    if (this.active) {
      for (const q of this.alive) {
        if (q.signal === p.id) q.signal = null
        // Refund unspent equipment only if its target actually leaves before resolution.
        if (['discuss', 'vote'].includes(this.phase) && this.currentTarget(q) === p.id) q.ability = null
      }
    }
    super.remove(p)
  }

  // Called by Room.remove. A head count alone never grants a spy victory.
  win() {
    if (!this.alive.some((p) => p.role === 'civil')) this.finish('draw', 'empty')
    else if (this.alive.filter((p) => p.role === 'spy').length < 2) this.finish('civil', 'left')
    else return false
    return true
  }

  resolve() {
    // Include a spy just voted out. A runoff has not reached resolve yet.
    const spies = this.players.filter((p) => p.role === 'spy')
    const jammed = this.currentTarget(this.players.find((p) => p.special === 'jammer'))
    const tracker = this.players.find((p) => p.special === 'tracker')
    const watched = this.currentTarget(tracker)
    let arrivals = 0
    const picks = spies.map((spy) => {
      const target = this.player(spy.signal)
      const backup = spy.special === 'relay' && this.player(this.currentTarget(spy))
      const blocked = jammed === spy.id
      if (watched && !blocked && (target?.id === watched || backup?.id === watched)) arrivals++
      const hit = !blocked && (target?.role === 'spy' || backup?.role === 'spy')
      const reached = backup?.role === 'spy' ? backup : target || backup
      if (this.options.echo && reached)
        spy.echo = blocked
          ? { round: this.round, blocked: true }
          : { round: this.round, name: reached.name, hit }
      return {
        name: spy.name,
        target: target?.name ?? null,
        hit,
        ...(backup && { backup: backup.name, backupHit: !blocked && backup.role === 'spy' }),
        ...(blocked && { blocked: true }),
      }
    })
    this.transmissions.push({ round: this.round, picks })
    // Reveal counts only after the last ballot, never sender identities.
    if (watched) tracker.ability.arrivals = arrivals
    const warden = this.players.find((p) => p.special === 'warden')
    if (this.currentTarget(warden)) warden.ability.saved = !!this.history.at(-1).savedName
    const out = this.player(this.out)
    if (this.options.reveal && out?.special) this.history.at(-1).role = out.special
    if (out?.role === 'spy') return this.finish('civil', 'caught')
    if (picks.length === 2 && picks.every((pick) => pick.hit)) return this.finish('spy', 'linked')
    if (this.round >= this.options.rounds) return this.finish('civil', 'timeout')
    if (!this.alive.some((p) => p.role === 'civil')) return this.finish('civil', 'cover')
    this.deadline = 0
    this.phase = 'recap'
  }

  finish(winner, reason) {
    this.reason = reason
    super.end(winner)
    for (const p of this.players) {
      // A civilian's trace only counts on the deciding ballot, not past rounds.
      if (
        (winner === 'spy' && p.role === 'spy') ||
        (reason === 'caught' && p.role === 'civil' && this.out === p.signal)
      ) {
        p.points++
        p.score++
      }
    }
  }

  view(p) {
    const state = super.view(p)
    state.mode = this.mode
    if (state.secret) {
      state.secret.signal = p.signal
      state.secret.signalLocked = p.signalLocked
      state.secret.echo = p.echo
      if (p.special) Object.assign(state.secret, { special: p.special, ability: p.ability })
    }
    if (state.phase === 'end') {
      state.reason = this.reason
      if (state.rolesRevealed) {
        state.transmissions = this.transmissions
        for (const q of state.players) q.role = this.player(q.id).special || q.role
      }
    }
    return state
  }
}
