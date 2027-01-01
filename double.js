import { Room, check } from './game.js'

// A signal is private. The vote is a separate action with public, anonymous totals.
// Neither the spies nor anyone watching can inspect the other spy's signal.
export class DoubleRoom extends Room {
  constructor(code) {
    super(code)
    this.mode = 'double-trouble'
    Object.assign(this.options, { spies: 2, aware: true, rounds: 3, echo: true })
  }

  settings(opts) {
    check(opts && [2, 3, 4, 5].includes(opts.rounds))
    // Whitelist common settings so an Oddword preset cannot add extra roles.
    const { cats, hideCategories, timer, reveal, autoReveal, rounds, echo } = opts
    super.settings({ cats, hideCategories, timer, reveal, autoReveal, spies: 2, aware: true })
    Object.assign(this.options, { rounds, echo: !!echo })
  }

  start() {
    check(this.phase === 'lobby')
    check(this.online.length >= 5, 'few')
    super.start()
    this.reason = null
    this.transmissions = []
    for (const p of this.players) {
      p.signal = null
      p.echo = null
      p.signalLocked = false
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

  act(p, action, data) {
    if (action === 'signal') {
      check(
        p.alive &&
          this.players.includes(p) &&
          !p.signalLocked &&
          (this.phase === 'discuss' || (this.phase === 'vote' && !this.runoff && !p.vote)),
      )
      check(data === 'pass' || (data !== p.id && this.player(data)?.alive))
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
      for (const q of this.alive) if (q.signal === p.id) q.signal = null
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
    const picks = spies.map((spy) => {
      const target = this.player(spy.signal)
      const hit = target?.role === 'spy'
      if (this.options.echo && target) spy.echo = { round: this.round, name: target.name, hit }
      return { name: spy.name, target: target?.name ?? null, hit }
    })
    this.transmissions.push({ round: this.round, picks })
    const out = this.player(this.out)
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
    }
    if (state.phase === 'end') {
      state.reason = this.reason
      if (state.rolesRevealed) state.transmissions = this.transmissions
    }
    return state
  }
}
