import { randomInt, randomUUID } from 'node:crypto'
import { categories, deal, normalize } from './deck.js'
import { matchesGhostGuess } from './ghost.js'
import './public/phrases.js'
export { categories }
export function check(ok, msg = 'invalid') {
  if (!ok) throw new Error(msg)
}
export function clean(s, n) {
  return typeof s === 'string'
    ? s
        .normalize('NFC')
        .replace(/[\p{Cc}\p{Cf}]/gu, '')
        .trim()
        .slice(0, n)
    : ''
}
function cleanAvatar(avatar) {
  if (Number.isInteger(avatar) && avatar >= 0 && avatar < 48) return avatar
  const prefix = 'data:image/jpeg;base64,'
  if (typeof avatar !== 'string' || avatar.length > 24000 || !avatar.startsWith(prefix)) return 0
  const data = avatar.slice(prefix.length)
  // Only JPEGs emitted by the photo picker. No remote URLs, markup, or other image formats.
  if (data.length % 4 || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(data)) return 0
  return atob(data).endsWith('\xff\xd9') ? avatar : 0
}
function shuffle(list) {
  const copy = list.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}
const extraRoles = ['blank', 'detective', 'jester', 'mayor', 'guardian', 'oracle', 'gambler']
const powers = { guardian: 'protect', saboteur: 'sabotage', gambler: 'predict' }
const isSpy = (role) => role === 'spy' || role === 'saboteur'
const side = (role) => (isSpy(role) || role === 'blank' ? 'spy' : role === 'jester' ? 'jester' : 'civil')
function assignRole(p, role) {
  Object.assign(p, {
    role,
    alive: !!role,
    scan: null,
    power: null,
    targetId: null,
    ally: null,
    vote: null,
    ready: false,
    points: 0,
  })
}
export function counts(o, n) {
  const spies = o.spies || Math.max(1, Math.floor(n / 4))
  return {
    spy: spies,
    civil: n - spies - extraRoles.filter((role) => o[role]).length,
  }
}
export class Room {
  constructor(code) {
    this.code = code
    this.players = []
    this.host = null
    this.phase = 'lobby'
    this.rolesRevealed = false
    this.game = 0
    this.used = new Set()
    this.options = {
      cats: [],
      hideCategories: false,
      spies: 1,
      timer: 0,
      blank: false,
      detective: false,
      jester: false,
      mayor: false,
      guardian: false,
      saboteur: false,
      oracle: false,
      gambler: false,
      aware: false,
      reveal: false,
      autoReveal: false,
    }
    this.chat = []
    this.deadline = 0
    this.changed = Date.now()
  }
  get active() {
    return !['lobby', 'end'].includes(this.phase)
  }
  get alive() {
    return this.players.filter((p) => p.alive)
  }
  get online() {
    return this.players.filter((p) => p.socket)
  }
  player(id) {
    return this.players.find((p) => p.id === id)
  }
  profile(name, avatar, current) {
    name = clean(name, 18)
    check(name, 'name')
    check(
      !this.players.some((p) => p !== current && p.name.toLowerCase() === name.toLowerCase()),
      'taken',
    )
    return { name, avatar: cleanAvatar(avatar) }
  }
  join(name, avatar) {
    check(this.players.length < 20, 'full')
    const p = {
      ...this.profile(name, avatar),
      id: randomUUID(),
      token: randomUUID(),
      score: 0,
      alive: false,
    }
    this.players.push(p)
    this.host ??= p.id
    return p
  }
  transfer() {
    if (!this.player(this.host)?.socket) this.host = this.online.find((p) => !p.bot)?.id ?? null
  }
  remove(p) {
    this.players = this.players.filter((q) => q !== p)
    if (p.id === this.host) this.transfer()
    if (!this.active) return
    if (this.phase === 'guess' && this.out === p.id) return this.resolve()
    if (!p.alive) return
    if (this.win()) return
    if (this.phase === 'clues' && this.turn === p.id) this.nextClue()
    else if (this.phase === 'vote') {
      for (const q of this.alive) if (q.vote === p.id) q.vote = null
      if (this.runoff?.includes(p.id)) this.beginVote()
      else if (this.alive.every((q) => q.vote)) this.tally()
    } else if (this.phase === 'reveal' && this.alive.every((q) => q.ready)) this.roundStart()
    else if (this.phase === 'discuss' && this.alive.every((q) => q.ready)) this.beginVote()
  }
  applyDefaults(opts) {
    if (!opts) return
    // Stale settings, e.g. a removed category, must not block room creation.
    try {
      this.settings(opts)
    } catch (error) {
      if (error.message !== 'invalid') throw error
    }
  }
  settings(opts) {
    check(this.phase === 'lobby' && opts && typeof opts === 'object')
    const { spies, timer, cats } = opts
    check([0, 1, 2, 3, 4, 5, 6].includes(spies) && [0, 20, 40, 60, 90, 120].includes(timer))
    check(
      Array.isArray(cats) &&
        cats.length <= categories.length &&
        cats.every((id) => Number.isInteger(id) && categories[id]),
    )
    const o = { spies, timer, cats: [...new Set(cats)] }
    for (const key of ['hideCategories', 'aware', 'reveal', 'autoReveal', ...extraRoles, 'saboteur'])
      o[key] = !!opts[key]
    this.options = o
  }
  start() {
    check(this.phase === 'lobby')
    const n = this.online.length,
      o = this.options,
      { spy, civil } = counts(o, n)
    check(n >= 3, 'few')
    check(civil >= 0 && 2 * (spy + Number(o.blank)) < n, 'balance')
    // Keep disconnected seats and their scores. Only connected players receive this deal.
    this.game++
    this.words = deal(this)
    const roles = shuffle([
      ...Array(spy - Number(o.saboteur)).fill('spy'),
      ...(o.saboteur ? ['saboteur'] : []),
      ...Array(civil).fill('civil'),
      ...extraRoles.filter((r) => o[r]),
    ])
    this.online.forEach((p, i) => assignRole(p, roles[i]))
    const oracle = this.alive.find((p) => p.role === 'oracle')
    if (oracle) {
      const allies = this.alive.filter((p) => p !== oracle && side(p.role) === 'civil')
      if (allies.length) oracle.ally = allies[randomInt(allies.length)].name
    }
    this.phase = 'reveal'
    this.round = 0
    this.chat = []
    this.history = []
    this.clues = []
    this.winner = null
    this.out = null
    this.guess = null
    this.runoff = null
    this.deadline = 0
  }
  roundStart() {
    this.round++
    this.phase = 'clues'
    this.runoff = null
    this.out = null
    this.guess = null
    this.alive.forEach((p) => {
      p.ready = false
      p.vote = null
    })
    this.queue = shuffle(this.alive.map((p) => p.id))
    if (this.round === 1 && this.player(this.queue[0]).role === 'blank')
      this.queue.push(this.queue.shift())
    this.nextClue()
  }
  nextClue() {
    do {
      this.turn = this.queue.shift()
    } while (this.turn && !this.player(this.turn)?.alive)
    if (!this.turn) this.phase = 'discuss'
    this.deadline = this.turn && this.options.timer ? Date.now() + this.options.timer * 1000 : 0
  }
  clue(p, text, kind) {
    check(this.phase === 'clues' && p?.id === this.turn)
    if (!['skip', 'voice'].includes(kind)) {
      kind = 'text'
      text = clean(text, 90)
      check(text, 'empty')
      // Compare only the speaker's own word. Never confirm guesses about another role.
      const word = this.word(p)
      check(!word?.some((w) => normalize(w) && normalize(w) === normalize(text)), 'secret')
    }
    this.clues.push({
      name: p.name,
      id: p.id,
      avatar: p.avatar,
      text: kind === 'text' ? text : '',
      kind,
      round: this.round,
    })
    this.nextClue()
  }
  word(p) {
    return !p.role || p.role === 'blank' ? null : isSpy(p.role) ? this.words.odd : this.words.common
  }
  beginVote(runoff = null) {
    this.phase = 'vote'
    this.runoff = runoff
    this.alive.forEach((p) => {
      p.ready = false
      p.vote = null
    })
  }
  powerHolder(role) {
    // A runoff is still the same round. Keep the private card after the effect expires.
    return this.players.find((p) => p.role === role && p.power?.round === this.round)
  }
  settlePrediction(out) {
    const gambler = this.powerHolder('gambler')
    if (!gambler || gambler.power.correct != null) return
    gambler.power.correct = gambler.targetId === out?.id
    if (gambler.power.correct) gambler.power.shield = true
  }
  tally() {
    const totals = new Map()
    const blocked = this.powerHolder('saboteur')?.targetId
    let sabotaged = false
    let abstained = 0
    for (const p of this.alive) {
      if (p.id === blocked && p.vote) {
        sabotaged = true
        continue
      }
      const weight = p.role === 'mayor' ? 2 : 1
      if (p.vote === 'abstain') abstained += weight
      else if (p.vote) totals.set(p.vote, (totals.get(p.vote) || 0) + weight)
    }
    check(totals.size || abstained || sabotaged, 'novote')
    // Skip competes with each suspect individually and is always available in runoffs.
    const max = Math.max(abstained, ...totals.values())
    const leaders = [...totals.keys()].filter((id) => totals.get(id) === max)
    const tie = leaders.length > 1 || (leaders.length === 1 && abstained === max)
    if (tie && !this.runoff) return this.beginVote(leaders)
    const target = !tie && leaders.length === 1 ? this.player(leaders[0]) : null
    // Use the Guardian's round-only protection before spending a persistent shield.
    let saved = target && target.id === this.powerHolder('guardian')?.targetId
    if (!saved && target?.role === 'gambler' && target.power?.shield) {
      target.power.shield = false
      saved = true
    }
    const out = saved ? null : target
    this.settlePrediction(out)
    this.out = out?.id
    this.history.push({
      round: this.round,
      abstained,
      skipped: abstained > 0 && leaders.length === 0,
      ...(sabotaged && { sabotaged: true }),
      ...(saved && { savedName: target.name }),
      ...(out && {
        id: out.id,
        avatar: out.avatar,
        name: out.name,
        role: this.options.reveal ? out.role : null,
      }),
      totals: [...totals].map(([id, count]) => ({ name: this.player(id).name, count })),
    })
    if (out) {
      out.alive = false
      if (out.role === 'jester') return this.end('jester')
      if (out.role === 'blank') {
        this.phase = 'guess'
        this.deadline = Date.now() + 45_000
        return
      }
    }
    this.resolve()
  }
  resolve() {
    this.deadline = 0
    if (!this.win()) this.phase = 'recap'
  }
  win() {
    const alive = this.alive,
      spies = alive.filter((p) => isSpy(p.role)).length,
      ghosts = alive.filter((p) => p.role === 'blank').length,
      civilians = alive.filter((p) => side(p.role) === 'civil').length
    if (!alive.length) this.end('draw')
    else if (!spies && (!ghosts || civilians > ghosts)) this.end('civil')
    else if ((spies + ghosts) * 2 >= alive.length) this.end('spy')
    else return false
    return true
  }
  end(winner) {
    this.settlePrediction()
    this.winner = winner
    this.phase = 'end'
    this.rolesRevealed = this.options.autoReveal
    this.deadline = 0
    const award = winner === 'blank' || winner === 'jester' ? 3 : 1
    for (const p of this.players) {
      const won = p.role && (winner === 'blank' ? p.id === this.out : side(p.role) === winner)
      p.points = won ? award : 0
      p.score += p.points
    }
  }
  timeout() {
    if (!this.deadline || this.deadline > Date.now()) return false
    if (this.phase === 'clues') this.clue(this.player(this.turn), '', 'skip')
    else if (this.phase === 'guess') this.resolve()
    return true
  }
  act(p, action, d) {
    const host = p.id === this.host,
      phase = this.phase
    if (
      ['settings', 'start', 'advance', 'reset', 'transfer', 'clear', 'revealRoles', 'skipVote'].includes(
        action,
      )
    )
      check(host, 'host')
    switch (action) {
      case 'settings':
        return this.settings(d)
      case 'profile':
        check(phase === 'lobby' && this.players.includes(p))
        Object.assign(p, this.profile(d?.name, d?.avatar ?? p.avatar, p))
        break
      case 'start':
        return this.start()
      case 'revealRoles':
        check(phase === 'end')
        this.rolesRevealed = true
        break
      case 'clear':
        check(phase === 'lobby')
        this.players.forEach((q) => (q.score = 0))
        break
      case 'reset':
        this.phase = 'lobby'
        this.rolesRevealed = false
        this.deadline = 0
        this.chat = []
        this.players.forEach((q) => assignRole(q, null))
        break
      case 'transfer':
        check(this.player(d)?.socket && !this.player(d).bot)
        this.host = d
        break
      case 'ready':
        check(p.alive && ['reveal', 'discuss'].includes(phase))
        p.ready = true
        if (this.alive.every((q) => q.ready)) phase === 'reveal' ? this.roundStart() : this.beginVote()
        break
      case 'clue':
        this.clue(p, d?.text, d?.kind)
        break
      case 'skipVote':
        check(phase === d && (phase === 'discuss' || phase === 'vote'))
        this.settlePrediction()
        this.history.push({ round: this.round, skipped: true, totals: [] })
        this.runoff = null
        for (const q of this.alive) {
          q.ready = false
          q.vote = null
        }
        this.phase = 'recap'
        break
      case 'abstain':
      case 'vote':
        check(phase === 'vote' && p.alive && !p.vote)
        if (action === 'vote')
          check(p.id !== d && this.player(d)?.alive && (!this.runoff || this.runoff.includes(d)))
        p.vote = action === 'abstain' ? 'abstain' : d
        if (this.alive.every((q) => q.vote)) this.tally()
        break
      case 'guess': {
        check(phase === 'guess' && this.out === p.id)
        const guess = clean(d, 80)
        check(guess, 'empty')
        this.guess = guess
        if (matchesGhostGuess(guess, this.words)) this.end('blank')
        else this.resolve()
        break
      }
      case 'protect':
      case 'sabotage':
      case 'predict': {
        const target = this.player(d)
        check(
          phase === 'discuss' &&
            p.alive &&
            powers[p.role] === action &&
            !p.power &&
            target?.alive &&
            target !== p,
        )
        p.targetId = target.id
        p.power = { name: target.name, round: this.round }
        break
      }
      case 'scan':
        check(
          phase === 'discuss' &&
            p.alive &&
            p.role === 'detective' &&
            !p.scan &&
            this.player(d)?.alive &&
            p.id !== d,
        )
        p.scan = { name: this.player(d).name, match: side(this.player(d).role) !== 'spy' }
        break
      case 'advance':
        check(phase === d)
        if (phase === 'reveal') this.roundStart()
        else if (phase === 'clues') this.clue(this.player(this.turn), '', 'skip')
        else if (phase === 'discuss') this.beginVote()
        else if (phase === 'vote') this.tally()
        else if (phase === 'recap') this.roundStart()
        else check(false)
        break
      case 'chat': {
        check(!this.active || p.alive, 'spectate')
        const phrase = d?.phrase
        if (typeof d !== 'string')
          check(typeof phrase === 'string' && Object.hasOwn(globalThis.quickPhrases, phrase))
        // Older clients can still show the English fallback. Never echo
        // custom labels or translations supplied by a sender.
        const text = phrase ? globalThis.quickPhrases[phrase][0] : clean(d, 240)
        check(text, 'empty')
        this.chat.push({
          name: p.name,
          id: p.id,
          avatar: p.avatar,
          text,
          ...(phrase && { phrase }),
          at: Date.now(),
        })
        this.chat = this.chat.slice(-60)
        break
      }
      default:
        check(false)
    }
  }
  view(p) {
    const end = this.phase === 'end',
      rolesRevealed = end && this.rolesRevealed,
      playing = this.phase !== 'lobby'
    const hideSelection = this.options.hideCategories && (p.id !== this.host || this.active)
    const personal =
      extraRoles.includes(p.role) || p.role === 'saboteur' || this.options.aware || rolesRevealed
    return {
      code: this.code,
      host: this.host,
      me: p.id,
      phase: this.phase,
      game: this.game,
      options: hideSelection ? { ...this.options, cats: [] } : this.options,
      players: this.players.map((q) => ({
        id: q.id,
        name: q.name,
        avatar: q.avatar,
        online: !!q.socket,
        // Updated totals would give away the winning players before the host reveals them.
        score: end && !rolesRevealed ? q.score - (q.points ?? 0) : q.score,
        alive: q.alive,
        ready: !!q.ready,
        voted: !!q.vote,
        watch: playing && !q.role,
        ...(rolesRevealed && { role: q.role, points: q.points }),
      })),
      ...(playing && {
        round: this.round,
        ...((!this.options.hideCategories || end) && { cat: this.words.cat }),
        history: this.history,
        clues: this.clues,
        turn: this.phase === 'clues' ? this.turn : null,
        runoff: this.phase === 'vote' ? this.runoff : null,
        secret: p.role
          ? {
              role: personal ? p.role : null,
              word: this.word(p),
              scan: p.scan,
              vote: p.vote,
              power: p.power,
              ally: p.ally,
            }
          : null,
        guesser: this.phase === 'guess' ? this.out : null,
        guess: this.guess,
        ...(end && { words: this.words, winner: this.winner, rolesRevealed }),
      }),
      deadline: this.deadline,
      now: Date.now(),
    }
  }
}
