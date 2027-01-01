// Starfall Crew uses the normal lobby, seating, invites, chat and reconnection.
window.StarUI = (() => {
  let picks = new Set()
  let draft = ''
  // One swept-wing shuttle, also used as the little ship on the flight recorder.
  const shuttle = `<svg class="sfShuttle" viewBox="0 0 120 56" fill="none" aria-hidden="true">
    <path d="M55 25 8 28l47 3M44 13l-30 2 30 1M44 40l-30 1 30 2" fill="currentColor" class="sfJets"/>
    <path d="M80 21 53 4H38l9 17M80 35 53 52H38l9-17" fill="#376488" stroke="#95e4ff"/>
    <path d="M54 5h-7l9 14h18ZM54 51h-7l9-14h18Z" fill="var(--sun)"/>
    <path d="M62 21H37l-8-5h-4l4 12-4 12h4l8-5h25Z" fill="#275075" stroke="#b9efff"/>
    <path d="m42 19 45 1q12 0 26 8-14 8-26 8l-45 1-7-4V23Z" fill="#e9f6fd" stroke="#bdddf0"/>
    <path d="M35 28h78q-14 8-26 8l-45 1-7-4Z" fill="#94bad7"/>
    <path d="M92 27c-3-5-9-6-15-6l-5 7 5 7c6 0 12-1 15-6Z" fill="#092039" stroke="currentColor"/>
    <path d="M50 20v16m5-16v16m10-15v14" stroke="#275075"/>
    <path d="M59 20h4v16h-4Zm40 3 14 5-14 5Z" fill="var(--sun)"/>
    <path d="M34 23v10m10-21v6m0 20v6" stroke="currentColor" stroke-width="3"/>
  </svg>`
  const title = 'Starfall <em>Crew</em>'
  function cover(g) {
    return `<section class="sfHero">
      <h1>${title}</h1>
      <p>${g.hook[lang]}</p>
      <div class="sfFacts">
        <span>${icon('users-round', 17)}${g.min}–20 ${t('players', 'người')}</span>
        <span>${icon('clock-3', 17)}${g.time} ${t('min', 'phút')}</span>
        ${button('rules', icon('book-open', 16) + t('How to play', 'Cách chơi'), 'coverRules')}
      </div>
    </section>`
  }
  function lobbyCover() {
    return `<div class="sfDock">${shuttle}<b>${title}</b>
      ${button('rules', icon('book-open', 18), 'navbtn', '', tip(t('How to play', 'Cách chơi')))}
    </div>`
  }
  const roles = {
    pilot: [
      'rocket',
      'Pilot',
      'Phi công',
      'Fly your missions. Listen for contradictions before you approve a crew.',
      'Hoàn thành nhiệm vụ. Lắng nghe để tìm điểm mâu thuẫn trước khi duyệt đội.',
    ],
    scout: [
      'satellite',
      'Scout',
      'Trinh sát',
      'One of the two people on your radar is a Raider. The other is loyal.',
      'Trong hai người trên radar có đúng một Kẻ phá hoại. Người còn lại trung thành.',
    ],
    engineer: [
      'shield-plus',
      'Engineer',
      'Kỹ sư',
      'Once per game, play Rescue instead of Fly to cancel one sabotage on your mission. It is spent even if nobody sabotages.',
      'Mỗi ván được Cứu hộ một lần thay cho Bay để chặn một lượt phá hoại. Vẫn mất lượt cứu dù không ai phá.',
    ],
    raider: [
      'flame',
      'Raider',
      'Kẻ phá hoại',
      'Get aboard and secretly sabotage three missions, or help one succeed to win trust. Your allies are listed below.',
      'Lên tàu và bí mật phá ba nhiệm vụ. Bạn cũng có thể giúp đội để tạo lòng tin. Xem đồng đội bên dưới.',
    ],
  }
  const roleName = (key) => (roles[key] ? t(roles[key][1], roles[key][2]) : t('Spectator', 'Khán giả'))
  const desc = (key) => t(roles[key][3], roles[key][4])
  const who = (id) => esc(player(id)?.name || t('Former player', 'Người đã rời'))
  const names = (ids) => ids.map(who).join(', ')
  const guide = () =>
    Object.entries(roles)
      .map(
        ([key, [symbol]]) =>
          `<div class="row sfRule">${icon(symbol, 24)}<div><b>${roleName(key)}</b><p class="small">${desc(key)}</p></div></div>`,
      )
      .join('')
  function rules() {
    const steps = [
      [
        'crown',
        t('Pick a crew', 'Chọn đội'),
        t(
          'The captain picks a team for each mission and can go along. Captains rotate after each attempt.',
          'Đội trưởng chọn đội cho nhiệm vụ và có thể chọn chính mình. Mỗi lượt sẽ đổi đội trưởng.',
        ),
      ],
      [
        'vote',
        t('Approve or reject', 'Duyệt hoặc từ chối'),
        t(
          'Everyone votes. Approval takes more than half. Votes become public together. Three rejected or aborted attempts cost one mission.',
          'Cả nhóm cùng bỏ phiếu. Cần hơn một nửa tán thành. Các lá phiếu được công khai cùng lúc. Ba lượt bị từ chối hoặc hủy sẽ mất một nhiệm vụ.',
        ),
      ],
      [
        'rocket',
        t('Launch in secret', 'Bí mật khởi hành'),
        t(
          'Only the selected team plays cards. One sabotage can sink the ship. A rescue cancels one sabotage. Only the totals are shown.',
          'Chỉ người được chọn mới đánh bài. Một lượt phá hoại đủ làm tàu thất bại. Một lượt cứu chặn một lượt phá. Chỉ tổng số được công bố.',
        ),
      ],
      [
        'trophy',
        t('First to three', 'Đạt ba điểm trước'),
        t(
          'Three successful flights win for the crew. Three failed missions win for the Raiders.',
          'Phi hành đoàn thắng khi bay thành công ba lần. Phe phá hoại thắng khi ba nhiệm vụ thất bại.',
        ),
      ],
    ]
    show(
      'rules',
      t('How to play', 'Cách chơi'),
      `<div class="stack">${steps.map(([symbol, title, copy]) => `<div class="row sfRule">${icon(symbol, 23)}<div><b>${title}</b><p class="small">${copy}</p></div></div>`).join('')}<h3>${t('Roles', 'Vai trò')}</h3>${guide()}${button('close', t('Got it', 'Đã hiểu'), 'btn sun')}</div>`,
    )
  }
  function settings() {
    const n = S.players.filter((p) => p.online).length
    const toggle = (key, label) =>
      button(
        'toggle',
        `<span class="grow">${label}</span><span class="switch"></span>`,
        'toggle',
        key,
        `role="switch" aria-checked="${S.options[key]}" ${host ? '' : 'disabled'}`,
      )
    return `<section class="panel settings stack">
    <div class="between"><h2>${t('Flight plan', 'Kế hoạch bay')}</h2>${button('roles', icon('book-open', 17) + t('Roles', 'Vai trò'), 'textLink')}</div>
    ${S.cancelled ? `<p class="note">${esc(S.cancelled)} ${t('left. The flight was cancelled without scoring.', 'đã rời phòng. Ván đã hủy, không tính điểm.')}</p>` : ''}
    <div class="sfManifest"><span class="sfRadar" aria-hidden="true"><i></i></span><div><b>${S.enemies} ${t('Raiders', 'kẻ phá hoại')}</b><p>${t('Win 3 of 5 missions. Choose your crew carefully.', 'Thắng 3 trên 5 nhiệm vụ. Hãy chọn đồng đội thật kỹ.')}</p></div></div>
    <label>${t('Time per phase', 'Thời gian mỗi giai đoạn')}<span class="selectWrap">${icon('chevron-down', 18)}<select data-set="timer" class="full" ${host ? '' : 'disabled'}>${[0, 30, 60, 90, 120].map((v) => `<option value="${v}" ${v === S.options.timer ? 'selected' : ''}>${v ? v + t(' sec', ' giây') : t('Off', 'Tắt')}</option>`).join('')}</select></span></label>
    ${S.options.timer ? `<p class="small">${t('Timeouts pick a random team, count missing votes as no, or abort an incomplete flight.', 'Hết giờ sẽ chọn đội ngẫu nhiên, tính phiếu thiếu là không hoặc hủy chuyến bay chưa đủ bài.')}</p>` : ''}
    <div class="switches">${toggle('engineer', roleName('engineer'))}${toggle('scout', roleName('scout'))}${toggle('autoReveal', t('Show roles at game end', 'Hiện vai khi hết ván'))}</div>
    ${host ? button('start', n < 5 ? icon('users-round') + t('Need ' + (5 - n) + ' more', 'Cần thêm ' + (5 - n) + ' người') : icon('play') + t('Start game', 'Bắt đầu'), 'btn sun full', '', n < 5 ? 'disabled' : '') + `<div class="defaultControls" aria-live="polite">${defaultControls()}</div>` : ''}</section>`
  }
  // A live card is never reconstructed from a previous deal.
  function roleCard() {
    const s = S.secret
    if (!s)
      return `<p class="note center">${t('Watching this flight. Join the next game.', 'Bạn đang xem. Hãy tham gia ván sau.')}</p>`
    const hasTurn = S.phase === 'mission' && S.team.includes(S.me) && !s.card
    const intel = s.intel?.length
      ? `<div class="sfIntel">${s.role === 'raider' ? t('Other Raiders', 'Đồng đội phá hoại') : t('One is a Raider', 'Có một kẻ phá hoại')}${hasTurn ? ' · ' + names(s.intel) : chosen(s.intel)}</div>`
      : ''
    const first = !revealed && S.phase === 'reveal' && !me.ready
    const action = revealed
      ? t('Hide card', 'Ẩn thẻ')
      : hasTurn
        ? t('Open my mission cards', 'Mở thẻ nhiệm vụ')
        : t('See my role', 'Xem vai của tôi')
    const detail = hasTurn ? intel : `<p>${desc(s.role)}</p>${intel}`
    return `<div class="secret stack sfPrivate ${revealed ? 'opened' : ''} ${hasTurn ? 'onDuty' : ''} ${first ? 'unreadCard' : ''}">
    ${revealed ? `<div class="stack center sfBadge ${s.role}"><h3>${icon(roles[s.role][0], 25)}${roleName(s.role)}</h3>${detail}${s.spent ? `<b>${t('Rescue spent', 'Đã dùng Cứu hộ')}</b>` : ''}</div>` : ''}
    ${button('reveal', (first ? '<span class="sfRadar" aria-hidden="true"><i></i></span>' : '') + '<span class="row">' + icon(revealed ? 'eye-off' : 'eye', 18) + action + '</span>', 'full', '', `aria-expanded="${revealed}"`)}
    </div>`
  }

  // The five legs visit Jupiter's moons and return to Jupiter.
  const worlds = ['Io', 'Europa', 'Ganymede', 'Callisto', 'Jupiter']
  const destination = (round) => (round === 5 ? t('Jupiter', 'Sao Mộc') : worlds[round - 1])
  function voyage() {
    const last = S.history.at(-1)
    const state =
      S.phase === 'mission'
        ? 'cruise'
        : last.success
          ? 'landed'
          : last.aborted || !last.approved
            ? 'paused'
            : 'damaged'
    return `<div class="sfScene ${state}" aria-hidden="true">
      <div class="sfDust"></div>
      <div class="sfPlanet planet${S.round}"></div>
      <div class="sfCraft">${shuttle}</div>
      <div class="sfFlash"></div>
      <b>${destination(S.round)}</b>
    </div>`
  }
  function chart() {
    const dots = S.route
      .map((n, i) => {
        const outcome = S.history.find((h) => h.round === i + 1 && 'success' in h)
        const active = i + 1 === S.round && !outcome
        const kind = outcome ? (outcome.success ? 'won' : 'lost') : active ? 'now' : ''
        const state = outcome ? label(outcome) : n + t(' seats', ' chỗ')
        return `<span class="${kind}" ${tip(destination(i + 1) + ' · ' + state)}>${outcome ? icon(outcome.success ? 'check' : 'x', 17) : n}</span>`
      })
      .join('')
    const travelling = ['mission', 'recap', 'end'].includes(S.phase)
    const path = `<div class="sfRoute">
        <svg viewBox="0 0 400 52" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 34C45 34 50 17 100 17S155 34 200 34 255 17 300 17 350 34 400 34" fill="none" stroke="currentColor" stroke-dasharray="4 5" stroke-width="1.6"/>
        </svg>
        ${dots}
      </div>`
    return `<div class="sfChart">
      <div class="between"><b>${t('Mission ', 'Nhiệm vụ ')}${S.round}/5</b>
      ${S.deadline ? '<b id="clock" role="timer"></b>' : ''}
      <b ${tip(t('Flights won', 'Bay thành công') + ' · ' + S.successes + ', ' + t('Failed', 'Thất bại') + ' · ' + S.failures)}>${icon('rocket', 17)}${S.successes} · ${S.failures}${icon('flame', 17)}</b></div>
      ${travelling ? voyage() : path}
      ${S.deadline ? '<div class="timeBar"><i></i></div>' : ''}
    </div>`
  }
  const next = (label) => (host ? advance(label, 'btn sun full') : waiting())
  const chosen = (ids = S.team) =>
    `<div class="sfChosen">${ids.map((id) => `<div class="${id === S.me ? 'mine' : ''}">${face(player(id)?.avatar ?? 0, 30)}<b>${who(id)}</b></div>`).join('')}</div>`
  const status = (msg) => `<p class="note center" role="status">${msg}</p>`
  const heading = (text) => `<h3 class="center">${text}</h3>`
  const group = () => S.players.filter((q) => q.alive)
  const label = (h) =>
    h.grounded
      ? t('Grounded', 'Không thể bay')
      : h.aborted
        ? t('Flight aborted', 'Chuyến bay đã hủy')
        : !h.approved
          ? t('Crew rejected', 'Đội bị từ chối')
          : h.success === true
            ? t('Safe landing', 'Hạ cánh an toàn')
            : h.success === false
              ? t('Mission failed', 'Nhiệm vụ thất bại')
              : t('In flight', 'Đang bay')
  const report = (h) =>
    h.hits == null
      ? ''
      : `<div class="sfStats"><span>${icon('flame', 16)}${t('Sabotage', 'Phá hoại')} × ${h.hits}</span>${S.options.engineer ? `<span>${icon('shield-plus', 16)}${t('Rescue', 'Cứu hộ')} × ${Number(h.rescued)}</span>` : ''}</div>`
  function votes(h) {
    return [true, false]
      .map(
        (yes) =>
          `<p class="sfVoteRow"><b>${icon(yes ? 'check' : 'x', 15)}${yes ? t('Yes', 'Đồng ý') : t('No', 'Từ chối')}</b> ${names(h.votes.filter((v) => v.yes === yes).map((v) => v.id)) || '—'}</p>`,
      )
      .join('')
  }
  function tally(h) {
    const yes = h.votes.filter((v) => v.yes).length
    return `<details class="sfTally" data-keep="votes-${S.history.length}"><summary>${icon('vote', 17)}${t('Votes', 'Phiếu bầu')} · ${yes} ${t('yes', 'đồng ý')} · ${h.votes.length - yes} ${t('no', 'từ chối')}</summary>${votes(h)}</details>`
  }
  function history() {
    if (!S.history.length) return ''
    return `<section class="panel stack history"><h3>${icon('book-open', 19)} ${t('Flight log', 'Nhật ký bay')}</h3>${S.history
      .map(
        (
          h,
          i,
        ) => `<details data-keep="trip-${i}"><summary>${h.round} · ${destination(h.round)} <span>${label(h)}</span></summary>
     <p>${icon('crown', 15)} ${who(h.captain)}</p>${chosen(h.team)}
     ${votes(h)}${report(h)}</details>`,
      )
      .reverse()
      .join('')}</section>`
  }

  // A private star chart stays playable during incoming votes and network updates.
  // No turn, seat or hidden-role information enters the puzzle.
  let puzzle
  function newMap(score = 0) {
    const stars = [1, 2, 3, 4, 5]
    for (let i = stars.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[stars[i], stars[j]] = [stars[j], stars[i]]
    }
    puzzle = { stars, step: 0, score }
  }
  function starMap() {
    if (!puzzle) newMap()
    const { stars, step, score } = puzzle
    const points = Array.from({ length: step }, (_, i) => {
      const pos = stars.indexOf(i + 1)
      return `${10 + pos * 20},${pos % 2 ? 24 : 76}`
    }).join(' ')
    return `<section class="sfMap">
       <div class="between"><b>${icon('orbit', 18)}${t('Star chart', 'Bản đồ sao')}</b><b>${icon('star', 16)}${score}</b></div>
       <p class="small" role="status">${step === 5 ? t('Route complete!', 'Đã nối các sao!') : t('Solo · Tap stars in order, 1 to 5.', 'Chơi riêng · Chạm lần lượt từ 1 đến 5.')}</p>
       <div class="sfStars">
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
        ${stars.map((n) => button('mapStar', `<span>${n <= step ? icon('check', 15) : n}</span>`, '', n, `aria-label="${t('Star ', 'Sao ') + n}" ${n <= step ? 'disabled' : ''}`)).join('')}
        ${step === 5 ? button('newMap', icon('rotate-cw', 17) + t('New route', 'Đường bay mới'), 'sfNewRoute') : ''}
       </div>
    </section>`
  }
  function traceStar(b) {
    const map = b.closest('.sfMap')
    if (!map?.isConnected || !puzzle) return
    const keyboard = b.matches(':focus-visible')
    if (b.dataset.a === 'newMap') newMap(puzzle.score)
    else if (+b.dataset.v === puzzle.step + 1) {
      if (++puzzle.step === 5) puzzle.score++
    } else {
      map.querySelector('p').textContent = t('Find star ', 'Tìm sao số ') + (puzzle.step + 1)
      b.classList.add('missedStar')
      return
    }
    const holder = map.parentElement
    map.outerHTML = starMap()
    const current = holder.querySelector('.sfMap')
    if (puzzle.step) current.querySelector('[data-v="' + puzzle.step + '"]').classList.add('hitStar')
    if (keyboard) current.querySelector('button:enabled')?.focus({ preventScroll: true })
  }
  function progress(count, total, text) {
    return `<div class="sfCount" role="status"><b>${count}/${total} ${text}</b>
      <span aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i class="${i < count ? 'filled' : ''}"></i>`).join('')}</span>
    </div>`
  }
  function missed() {
    if (!S.rejections) return ''
    const final = S.rejections === 2
    return `<p class="sfMiss ${final ? 'danger' : ''}">${icon('circle-exclamation-point', 16)}${final ? t('One more missed launch costs this mission.', 'Lỡ thêm một lượt sẽ mất nhiệm vụ này.') : t('1 missed launch. Two attempts left.', 'Đã lỡ một lượt. Còn hai lượt thử.')}</p>`
  }
  function muster() {
    const crew = group()
    const waitingFor = crew.filter((p) => !p.ready)
    return (
      (!me.alive || me.ready
        ? ''
        : button('ready', icon('check') + t('I’m ready', 'Sẵn sàng'), 'btn sun full')) +
      progress(crew.length - waitingFor.length, crew.length, t('ready', 'sẵn sàng')) +
      (host && waitingFor.length ? advance(t('Begin crew selection', 'Bắt đầu chọn đội')) : '') +
      (me.ready || !me.alive ? starMap() : '')
    )
  }
  function manifest(n) {
    const seatIds = [...picks]
    const slots = Array.from({ length: n }, (_, i) => {
      const q = player(seatIds[i])
      return q
        ? `<span data-seat="${q.id}" ${tip(q.name)}>${face(q.avatar, 32)}</span>`
        : `<span>${i + 1}</span>`
    })
    return `<div class="sfSlots" aria-hidden="true">${slots.join('')}</div>`
  }
  function picker(n) {
    const id = [S.code, S.game, S.round, S.history.length].join('-')
    if (id !== draft) {
      draft = id
      picks.clear()
    }
    const seats = group()
      .map((q) => {
        const on = picks.has(q.id)
        const you = q.id === S.me
        return button(
          'pickCrew',
          face(q.avatar, 32) +
            `<span>${who(q.id)}${!q.online ? `<small>${t('Offline', 'Mất kết nối')}</small>` : you ? `<small>${t('You', 'Bạn')}</small>` : ''}</span>
        <i aria-hidden="true">${on ? icon('check', 14, 3) : ''}</i>`,
          'sfPerson' + (!q.online ? ' offline' : ''),
          q.id,
          `aria-pressed="${on}"`,
        )
      })
      .join('')
    const offline = [...picks].some((id) => !player(id)?.online)
    return `<section class="sfDraft">
      <div class="sfSeatPlan">
      <h3>${icon('crown', 20)} ${t('Pick ' + n + ' people', 'Chọn ' + n + ' người')}</h3>
      ${manifest(n)}</div>
      <div class="sfPicker">${seats}</div>
      ${offline ? `<p class="sfMiss danger">${icon('circle-exclamation-point', 16)}${t('Someone is offline. They’ll need to reconnect to play.', 'Có người mất kết nối. Họ cần kết nối lại để chơi.')}</p>` : ''}
      ${button('propose', icon('send', 19) + t('Propose crew', 'Đề cử đội') + ' · ' + picks.size + '/' + n, 'btn sun full', '', picks.size === n ? '' : 'disabled')}
    </section>`
  }
  function pick(id, b) {
    const adding = !picks.has(id)
    if (!adding) picks.delete(id)
    else if (picks.size < S.route[S.round - 1]) picks.add(id)
    else return toast(t('Deselect someone first.', 'Bỏ chọn một người trước.'))
    const keyboard = b.matches(':focus-visible')
    const start = b.querySelector('.avatar').getBoundingClientRect()
    // Only replace the draft, leaving the rest of the board and its animations intact.
    const draftPanel = b.closest('.sfDraft')
    draftPanel.outerHTML = picker(S.route[S.round - 1])
    const next = document.querySelector(`.sfDraft [data-v="${id}"]`)
    if (keyboard) next?.focus({ preventScroll: true })
    const dest = document.querySelector(`.sfSlots [data-seat="${id}"]`)
    if (!dest || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const end = dest.getBoundingClientRect()
    if (end.top < 0) return
    dest.animate(
      [
        { transform: `translate(${start.left - end.left}px,${start.top - end.top}px) scale(.72)` },
        { transform: 'translate(0,0) scale(1.18)', offset: 0.8 },
        { transform: 'none' },
      ],
      { duration: 320, easing: 'cubic-bezier(.24,.79,.34,1)' },
    )
  }
  function discussion(n) {
    const mine = S.captain === S.me
    const captain = player(S.captain)
    const table = meetingTable() + discussionQuirks()
    return (
      missed() +
      (mine
        ? picker(n)
        : `<div class="sfCommander">${face(captain.avatar, 40)}<div><b>${t('Captain', 'Đội trưởng')} · ${who(S.captain)}</b><p class="small">${captain.online ? t('Choosing ' + n + ' people for ', 'Đang chọn ' + n + ' người đến ') + destination(S.round) : t('Offline', 'Mất kết nối')}</p></div></div>`) +
      (host && !captain.online ? advance(t('Pick a random crew', 'Chọn đội ngẫu nhiên')) : '') +
      (mine
        ? `<details data-keep="sftable"><summary>${t('Crew lounge', 'Phòng chờ')}</summary>${table}</details>`
        : table)
    )
  }
  function ballot() {
    const crew = group()
    const voted = crew.filter((p) => p.voted)
    const need = Math.floor(crew.length / 2) + 1
    return (
      heading(t('Send this crew?', 'Duyệt đội này?')) +
      `<p class="small center">${t('Captain', 'Đội trưởng')} · ${who(S.captain)}</p>` +
      chosen() +
      missed() +
      (me.alive && !S.secret.vote
        ? `<div class="sfTwo">${button('ballot', icon('x') + t('Reject', 'Từ chối'), 'btn', 'no')}${button('ballot', icon('check') + t('Approve', 'Đồng ý'), 'btn sun', 'yes')}</div>
           <p class="small center">${t('Needs ' + need + ' yes votes to launch.', 'Cần ' + need + ' phiếu đồng ý để bay.')}</p>`
        : me.alive
          ? status(icon('lock', 16) + t('Vote locked', 'Đã chốt phiếu'))
          : '') +
      progress(voted.length, crew.length, t('voted', 'đã bầu')) +
      (crew.some((p) => !p.online && !p.voted) ? advance(t('Close vote', 'Chốt phiếu')) : '') +
      (!me.alive || S.secret.vote ? starMap() : '')
    )
  }
  const cardInfo = () => ({
    fly: ['rocket', t('Fly', 'Bay'), t('Help the flight succeed.', 'Giúp chuyến bay thành công.')],
    sabotage: [
      'flame',
      t('Sabotage', 'Phá hoại'),
      t(
        'One unblocked sabotage fails the mission.',
        'Một lượt phá không bị chặn sẽ khiến nhiệm vụ thất bại.',
      ),
    ],
    rescue: [
      'shield-plus',
      t('Rescue', 'Cứu hộ'),
      t(
        'Use your only rescue to block one sabotage.',
        'Dùng lượt cứu hộ duy nhất để chặn một lượt phá hoại.',
      ),
    ],
  })
  function mission(n) {
    const s = S.secret
    const onTeam = S.team.includes(S.me)
    const move = onTeam && !s.card
    const options = ['fly']
    if (s?.role === 'raider') options.push('sabotage')
    if (s?.role === 'engineer' && !s.spent) options.push('rescue')
    const info = cardInfo()
    const cards = options
      .map((key) => {
        const [symbol, label, detail] = info[key]
        return button(
          'mission',
          `${icon(symbol, 24)}<b>${label}</b><small>${detail}</small>`,
          'sfAction',
          key,
        )
      })
      .join('')
    return (
      heading(
        move ? t('You’re on board', 'Bạn đã lên tàu') : t('Mission underway', 'Đang làm nhiệm vụ'),
      ) +
      (move && revealed ? `<div class="sfMoves">${cards}</div>` : '') +
      (!move
        ? status(
            onTeam
              ? icon('lock', 16) + t('Card locked', 'Đã chốt thẻ')
              : t('Waiting for the crew…', 'Đang chờ đội…'),
          )
        : '') +
      progress(S.submitted, n, t('cards in', 'thẻ đã nộp')) +
      chosen() +
      (S.abortable ? advance(t('Abort flight', 'Hủy chuyến bay')) : '') +
      tally(S.history.at(-1)) +
      (!move ? starMap() : '')
    )
  }
  function debrief(last) {
    const [tone, symbol] = last.success
      ? ['won', last.rescued && last.hits ? 'shield-check' : 'rocket']
      : 'success' in last
        ? ['lost', 'flame']
        : ['retry', 'rotate-cw']
    const reason = last.grounded
      ? t(
          'Three missed launches. Raiders take this mission.',
          'Lỡ ba lượt bay. Phe phá hoại thắng nhiệm vụ này.',
        )
      : last.aborted
        ? t('The crew didn’t submit every card.', 'Đội chưa nộp đủ thẻ.')
        : !last.approved
          ? t('No majority. A new captain will choose.', 'Chưa đủ phiếu. Đội trưởng mới sẽ chọn.')
          : last.rescued && last.hits
            ? t('Rescue blocked one sabotage.', 'Cứu hộ đã chặn một lượt phá hoại.')
            : last.rescued
              ? t('Rescue spent on a clean flight.', 'Đã dùng cứu hộ, không ai phá hoại.')
              : ''
    return `<div class="sfDebrief ${tone}"><h3>${icon(symbol, 23)}${label(last)}</h3>
      ${reason ? `<p class="small">${reason}</p>` : ''}${report(last)}</div>`
  }
  function result() {
    const last = S.history.at(-1)
    if (S.phase === 'recap')
      return (
        debrief(last) +
        chosen() +
        tally(last) +
        ('success' in last ? '' : missed()) +
        next(
          'success' in last
            ? t('Next mission', 'Nhiệm vụ tiếp theo')
            : t('Next captain', 'Đội trưởng tiếp theo'),
        )
      )
    return (
      heading(
        icon('trophy', 28) +
          (S.winner === 'crew'
            ? t('Crew wins!', 'Phi hành đoàn thắng!')
            : t('Raiders win!', 'Phe phá hoại thắng!')),
      ) +
      debrief(last) +
      tally(last) +
      (host
        ? (!S.rolesRevealed
            ? button('revealRoles', icon('eye') + t('Reveal roles', 'Hiện vai trò'), 'btn sun full')
            : '') + button('again', icon('rotate-ccw') + t('Back to lobby', 'Về phòng chờ'), 'btn full')
        : waiting())
    )
  }
  function board() {
    const n = S.route[S.round - 1]
    const body =
      S.phase === 'reveal'
        ? muster()
        : S.phase === 'discuss'
          ? discussion(n)
          : S.phase === 'ballot'
            ? ballot()
            : S.phase === 'mission'
              ? mission(n)
              : result()
    return chart() + (S.phase === 'end' ? '' : roleCard()) + body
  }
  function after(prev) {
    if (!prev || S.phase !== prev.phase || S.phase === 'lobby') return
    const count = (state) => {
      if (state.phase === 'mission') return state.submitted
      return state.players.filter((q) => (state.phase === 'reveal' ? q.ready : q.voted)).length
    }
    if (count(S) > count(prev))
      document
        .querySelector('.sfCount .filled:last-of-type, .sfCount .filled:has(+ i:not(.filled))')
        ?.classList.add('newFill')
  }
  function act(a, v, b) {
    switch (a) {
      case 'roles':
        show('roles', t('Role guide', 'Các vai trò'), `<div class="stack">${guide()}</div>`)
        return true
      case 'mapStar':
      case 'newMap':
        traceStar(b)
        return true
      case 'pickCrew':
        pick(v, b)
        return true
      case 'propose':
        doAction('propose', [...picks])
        return true
      case 'ballot':
      case 'mission':
        confirmAction(
          (a === 'mission' ? cardInfo()[v][1] : b.textContent.trim()) + '?',
          a,
          v,
          a === 'ballot'
            ? t(
                'Votes are public when the ballot closes.',
                'Phiếu được công khai khi kết thúc bầu chọn.',
              )
            : cardInfo()[v][2] +
                ' ' +
                t(
                  'Your card is secret and final.',
                  'Thẻ của bạn được giữ bí mật và không thể thay đổi.',
                ),
        )
        return true
      case 'confirm':
        if (b.dataset.action === 'mission') {
          revealed = false
          render()
        }
        return false
      case 'advance':
        if (v === 'ballot' || v === 'mission' || v === 'discuss') {
          confirmAction(
            b.textContent.trim() + '?',
            a,
            v,
            v === 'mission'
              ? t('This costs one attempt.', 'Sẽ mất một lượt.')
              : v === 'ballot'
                ? t('Missing votes count as no.', 'Phiếu thiếu được tính là từ chối.')
                : t('The captain is offline.', 'Đội trưởng đang ngoại tuyến.'),
          )
          return true
        }
        return false
      case 'leave':
        if (isPlaying() && me.alive) {
          confirmAction(
            t('Leave this flight?', 'Rời chuyến bay?'),
            'leave',
            '',
            t(
              'Leaving ends the game for everyone without points.',
              'Rời phòng sẽ kết thúc ván của mọi người và không tính điểm.',
            ),
          )
          return true
        }
        return false
      case 'kick':
        if (isPlaying() && player(v)?.alive) {
          confirmAction(
            t('Remove this player?', 'Mời người này ra?'),
            'kick',
            v,
            t(
              'Removing a crew member ends the game for everyone without points.',
              'Mời người chơi ra sẽ kết thúc ván và không tính điểm.',
            ),
          )
          return true
        }
        return false
      default:
        return false
    }
  }
  return { cover, lobbyCover, roleName, settings, rules, board, history, act, after }
})()
