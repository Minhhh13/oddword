// Positions are based only on public information. Keep your seat facing the speaker.
const tossItems = new Map([
  ['tomato', ['🍅', 'Tomato', 'Cà chua', '#ff6253']],
  ['heart', ['💖', 'Heart', 'Trái tim', '#ff6ba3']],
  ['snowball', ['❄️', 'Snowball', 'Bóng tuyết', '#9ae8ff']],
  ['pie', ['🥧', 'Pie', 'Bánh', '#ffbc60']],
  ['rose', ['🌹', 'Rose', 'Hoa hồng', '#f1486a']],
  ['paper', ['✈️', 'Plane', 'Máy bay', '#ffe177']],
])
let aimedAt = ''
function seatsAround(count) {
  // Large groups get straighter sides and additional rows instead of smaller hit areas.
  if (count === 2)
    return [
      [17, 0.78],
      [83, 0.22],
    ]
  if (count === 5)
    return [
      [50, 1],
      [13, 0.63],
      [17, 0.07],
      [83, 0.07],
      [87, 0.63],
    ]
  if (count === 7)
    return [
      [50, 1],
      [18, 0.84],
      [12, 0.42],
      [29, 0],
      [71, 0],
      [88, 0.42],
      [82, 0.84],
    ]
  if (count < 8) {
    return Array.from({ length: count }, (_, i) => {
      const angle = (2 * Math.PI * i) / count
      return [50 - Math.sin(angle) * 38, (1 + Math.cos(angle)) / 2]
    })
  }
  const across = count <= 12 ? 3 : 5
  const left = Math.floor((count - 2 * across) / 2)
  const right = count - 2 * across - left
  const edge = across === 3 ? 12 : 10
  const row = (y) =>
    Array.from({ length: across }, (_, i) => [edge + ((100 - 2 * edge) * i) / (across - 1), y])
  const side = (x, n) => Array.from({ length: n }, (_, i) => [x, (i + 1) / (n + 1)])
  const path = [
    ...row(1).reverse(),
    ...side(edge, left).reverse(),
    ...row(0),
    ...side(100 - edge, right),
  ]
  const middle = Math.floor(across / 2)
  return [...path.slice(middle), ...path.slice(0, middle)]
}
function tossTools() {
  const recipient = player(aimedAt)
  if (!recipient?.alive) {
    aimedAt = ''
    return `<span class="tossTip">${icon('pointer', 16)}${t('Tap a player to toss something', 'Chạm vào người chơi để ném đồ')}</span>`
  }
  return `<div class="tossChoice"><div class="row"><b class="grow">${t('Toss to ', 'Ném cho ')}${esc(recipient.name)}</b>
   ${button('aim', icon('x', 17), 'close', '', tip(t('Cancel', 'Hủy')))}</div>
   <div class="tossItems">${[...tossItems].map(([key, [emoji, en, vi]]) => button('toss', emoji, '', key, tip(t(en, vi)))).join('')}</div></div>`
}
function turnTitle(turn, mine, clockHtml) {
  const label = mine ? t('Your turn!', 'Đến lượt bạn!') : esc(turn.name) + t(' is up', ' đang gợi ý')
  return `<div role="status" class="turnTitle speaker ${mine ? 'mine' : ''}"><span class="voiceBars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><h3>${label}</h3>${clockHtml}</div>${S.deadline ? '<div class="timeBar"><i></i></div>' : ''}`
}
function meetingTable() {
  const speaking = player(S.turn)
  const others = S.players.filter((p) => p.alive && p.id !== S.turn)
  const myIndex = shared ? -1 : others.findIndex((p) => p.id === S.me)
  if (myIndex > 0) others.push(...others.splice(0, myIndex))
  const n = others.length
  const seats = seatsAround(n)
  const rows = n < 8 ? 3 : Math.max(3, Math.ceil((n - (n <= 12 ? 6 : 10)) / 2) + 2)
  const canToss = shared || me?.alive
  function seat(p, [x, y], center = false) {
    const mine = !shared && p.id === S.me
    const label = mine ? t('You', 'Bạn') : esc(p.name)
    const action = canToss && !mine
    const desc = action ? t('Toss to ', 'Ném cho ') + p.name : mine ? t('You', 'Bạn') : p.name
    const classes = [
      'seat',
      center ? 'centerSeat' : '',
      mine ? 'mySeat' : '',
      aimedAt === p.id ? 'aimed' : '',
    ].join(' ')
    return button(
      'aim',
      `<span class="seatFace">${face(p.avatar, center ? 65 : 48)}${center ? '<span class="micBadge">' + icon('mic', 14) + '</span>' : ''}</span><span class="seatName">${label}</span>`,
      classes,
      p.id,
      `style="--x:${x}%;--y:${y}" ${tip(desc)} ${action ? 'aria-pressed="' + (aimedAt === p.id) + '"' : 'disabled'}`,
    )
  }
  return `<div class="tableStage${n >= 8 ? ' largeTable' : ''}${n >= 13 ? ' fullTable' : ''}">
    <div class="meetingTable" style="--rows:${rows}" role="group" aria-label="${t('Meeting table', 'Bàn thảo luận')}">
    <div class="felt" aria-hidden="true"></div>
    ${others.map((p, i) => seat(p, seats[i])).join('')}
    ${
      speaking
        ? seat(speaking, [50, 0.5], true)
        : `<div class="tableMark">${gameMode() === 'werewolf' ? window.WolfUI.fire : maskArt()}<b>${t('Discuss', 'Thảo luận')}</b></div>`
    }
    </div>
    ${canToss ? '<div class="tossTools">' + tossTools() + '</div>' : ''}
  </div>`
}
function aimAt(id) {
  const tools = $('.tossTools')
  if (!tools) return
  aimedAt = id && id !== aimedAt && player(id)?.alive && (shared || S.me !== id) ? id : ''
  for (const seat of document.querySelectorAll('.seat:enabled')) {
    const selected = seat.dataset.v === aimedAt
    seat.classList.toggle('aimed', selected)
    seat.setAttribute('aria-pressed', String(selected))
  }
  tools.innerHTML = tossTools()
  if (aimedAt) {
    if (tools.getBoundingClientRect().bottom > innerHeight) tools.scrollIntoView({ block: 'nearest' })
    if (document.activeElement?.matches('.seat:focus-visible'))
      $('.tossItems button')?.focus({ preventScroll: true })
  }
}
function tossTo(kind) {
  if (!aimedAt || !tossItems.has(kind) || !quirkPhase()) return
  if (Date.now() < nextQuirk) return toast(t('One moment…', 'Chờ chút nhé…'))
  const target = aimedAt
  aimAt('')
  nextQuirk = Date.now() + (shared ? 450 : 1600)
  if (shared) return showToss({ target, kind })
  if (me?.alive) doAction('toss', { target, kind })
}
function showToss({ id, target, kind }) {
  const board = $('.meetingTable')
  if (!board || !tossItems.has(kind) || document.hidden) return
  const seat = (v) => [...board.querySelectorAll('.seat')].find((b) => b.dataset.v === v)
  const sender = seat(id),
    recipient = seat(target)
  if (!recipient || (!shared && !sender)) return
  const [emoji, en, vi, color] = tossItems.get(kind)
  const rect = board.getBoundingClientRect()
  const position = (el) => {
    if (!el) return [rect.width / 2, rect.height]
    const a = el.querySelector('.seatFace').getBoundingClientRect()
    return [a.left - rect.left + a.width / 2, a.top - rect.top + a.height / 2]
  }
  const [x, y] = position(sender),
    [tx, ty] = position(recipient)
  const item = document.createElement('span')
  item.className = 'tossFlight'
  item.dataset.kind = kind
  item.setAttribute('role', 'status')
  item.setAttribute(
    'aria-label',
    [player(id)?.name, t(en, vi), player(target)?.name].filter(Boolean).join(' · '),
  )
  item.style.setProperty('--popColor', color)
  item.textContent = emoji
  if (board.querySelectorAll('.tossFlight').length >= 5) board.querySelector('.tossFlight').remove()
  board.append(item)
  const landing = 'translate(' + tx + 'px,' + ty + 'px)'
  item.style.transform = landing
  setTimeout(() => item.remove(), 1100)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    item.style.transform += ' translateY(-20px)'
    return
  }
  // Sample a parabolic arc inside this board. The sender may be in a different
  // position on each phone because every player sees their own seat at the bottom.
  const height = Math.min(Math.hypot(tx - x, ty - y) * 0.46, 95, Math.min(y, ty) + 30)
  const frames = Array.from({ length: 21 }, (_, i) => {
    const u = i / 20
    const dx = x + (tx - x) * u
    const dy = y + (ty - y) * u - 4 * height * u * (1 - u)
    return {
      transform:
        'translate(' +
        dx +
        'px,' +
        dy +
        'px) rotate(' +
        (u - 1) * 320 +
        'deg) scale(' +
        (0.85 + Math.sin(Math.PI * u) * 0.38) +
        ')',
    }
  })
  const flight = item.animate(frames, { duration: 635 })
  sender
    ?.querySelector('.avatar')
    .animate(
      [{ transform: 'rotate(-14deg)' }, { transform: 'rotate(12deg)' }, { transform: 'none' }],
      300,
    )
  flight.onfinish = () => {
    if (!item.isConnected) return
    item.classList.add('landed')
    item.animate(
      [
        { transform: landing + ' scale(1.3)' },
        { transform: landing + ' translateY(-9px) scale(.6)', opacity: 0 },
      ],
      { duration: 445, fill: 'forwards' },
    )
    recipient
      .querySelector('.avatar')
      .animate(
        [
          { transform: 'scale(1.18,.78)' },
          { transform: 'translateY(-6px) rotate(11deg)' },
          { transform: 'none' },
        ],
        370,
      )
  }
}
