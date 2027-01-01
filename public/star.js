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
  function roleCard() {
    const s = S.secret
    if (!s)
      return `<p class="note">${t('Watching this flight. Join the next game.', 'Bạn đang xem. Hãy tham gia ván sau.')}</p>`
    const info = s.intel?.length
      ? `<b class="sfIntel">${s.role === 'raider' ? t('Allies', 'Đồng đội') : t('Radar', 'Radar')} · ${names(s.intel)}</b>`
      : ''
    const scan =
      !revealed && S.phase === 'reveal' ? '<span class="sfRadar" aria-hidden="true"><i></i></span>' : ''
    return `<div class="secret stack sfPrivate ${revealed ? 'opened' : ''}">
    ${revealed ? `<div class="stack center sfBadge ${s.role}"><h3>${icon(roles[s.role][0], 25)}${roleName(s.role)}</h3><p>${desc(s.role)}</p>${info}${s.spent ? `<b>${t('Rescue spent', 'Đã dùng Cứu hộ')}</b>` : ''}</div>` : ''}
    ${button('reveal', scan + '<span class="row">' + icon(revealed ? 'eye-off' : 'eye', 18) + (revealed ? t('Hide card', 'Ẩn thẻ') : t('See my role', 'Xem vai của tôi')) + '</span>', 'full', '', `aria-expanded="${revealed}"`)}
    </div>`
  }
  function chart() {
    const dots = S.route
      .map((n, i) => {
        const outcome = S.history.find((h) => h.round === i + 1 && 'success' in h)
        const active = i + 1 === S.round && !outcome
        const kind = outcome ? (outcome.success ? 'won' : 'lost') : active ? 'now' : ''
        const state = outcome ? label(outcome) : n + t(' seats', ' chỗ')
        return `<span class="${kind}" ${tip(t('Mission ', 'Nhiệm vụ ') + (i + 1) + ' · ' + state)}>${outcome ? icon(outcome.success ? 'check' : 'x', 17) : n}</span>`
      })
      .join('')
    return `<div class="sfChart">
      <div class="between"><b>${t('Mission ', 'Nhiệm vụ ')}${S.round}/5</b>
      ${S.deadline ? '<b id="clock" role="timer"></b>' : ''}
      <b ${tip(t('Flights won', 'Bay thành công') + ' · ' + S.successes + ', ' + t('Failed', 'Thất bại') + ' · ' + S.failures)}>${icon('rocket', 17)}${S.successes} · ${S.failures}${icon('flame', 17)}</b></div>
      <div class="sfRoute">
        <svg viewBox="0 0 400 52" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 34C45 34 50 17 100 17S155 34 200 34 255 17 300 17 350 34 400 34" fill="none" stroke="currentColor" stroke-dasharray="4 5" stroke-width="1.6"/>
        </svg>
        ${dots}
      </div>
    </div>`
  }
  const next = (label) => (host ? advance(label, 'btn sun full') : waiting())
  const chosen = () =>
    `<div class="sfChosen">${S.team.map((id) => `<div>${face(player(id)?.avatar ?? 0, 42)}<b>${who(id)}</b></div>`).join('')}</div>`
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
      : `<p class="small center">${t('Sabotage', 'Phá hoại')} × ${h.hits} · ${t('Rescue', 'Cứu hộ')} × ${Number(h.rescued)}</p>`
  function history() {
    if (!S.history.length) return ''
    return `<section class="panel stack history"><h3>${t('Flight log', 'Nhật ký bay')}</h3>${S.history
      .map(
        (h, i) => `<details data-keep="trip-${i}"><summary>${h.round} · ${label(h)}</summary>
     <p>${icon('crown', 15)} ${who(h.captain)} · ${names(h.team)}</p>
     ${[true, false].map((yes) => `<p class="small"><b>${yes ? t('Yes', 'Đồng ý') : t('No', 'Từ chối')}</b> · ${names(h.votes.filter((v) => v.yes === yes).map((v) => v.id)) || '—'}</p>`).join('')}
     ${report(h)}</details>`,
      )
      .reverse()
      .join('')}</section>`
  }
  function actions() {
    const s = S.secret
    const n = S.route[S.round - 1]
    const misses = `<p class="small center">${t('Missed launches', 'Lượt lỡ chuyến')} · ${S.rejections}/3</p>`
    if (S.phase === 'reveal')
      return (
        heading(t('Check your secret card', 'Xem thẻ bí mật')) +
        (me.alive && !me.ready
          ? button('ready', icon('check') + t('I’m ready', 'Sẵn sàng'), 'btn sun full')
          : '') +
        status(
          group().filter((q) => q.ready).length + '/' + group().length + t(' ready', ' đã sẵn sàng'),
        ) +
        advance(t('Begin crew selection', 'Bắt đầu chọn đội'))
      )
    if (S.phase === 'discuss') {
      const mine = S.captain === S.me
      const id = [S.code, S.game, S.round, S.history.length].join('-')
      if (id !== draft) {
        draft = id
        picks.clear()
      }
      const team = mine
        ? `<div class="sfPicker">${group()
            .map((q) =>
              button(
                'pickCrew',
                face(q.avatar, 32) +
                  `<span>${who(q.id)}</span>` +
                  `<i aria-hidden="true">${picks.has(q.id) ? icon('check', 14, 3) : ''}</i>`,
                'sfPerson',
                q.id,
                `aria-pressed="${picks.has(q.id)}"`,
              ),
            )
            .join('')}</div>
        ${button('propose', icon('send', 19) + t('Propose crew', 'Đề cử đội') + ' · ' + picks.size + '/' + n, 'btn sun full', '', picks.size === n ? '' : 'disabled')}`
        : ''
      return (
        heading(
          mine
            ? t('Pick ' + n + ' people', 'Chọn ' + n + ' người')
            : who(S.captain) + t(' is choosing ' + n + ' people', ' đang chọn ' + n + ' người'),
        ) +
        misses +
        team +
        (host && !player(S.captain)?.online
          ? advance(t('Pick a random crew', 'Chọn đội ngẫu nhiên'))
          : '') +
        (mine
          ? `<details data-keep="sftable"><summary>${t('Crew lounge', 'Phòng chờ')}</summary>${meetingTable()}${discussionQuirks()}</details>`
          : meetingTable() + discussionQuirks())
      )
    }
    if (S.phase === 'ballot')
      return (
        heading(t('Send this crew?', 'Duyệt đội này?')) +
        chosen() +
        `<p class="small center">${t('Captain', 'Đội trưởng')} · ${who(S.captain)} · ${group().filter((q) => q.voted).length}/${group().length} ${t('voted', 'đã bầu')}</p>` +
        (me.alive && !s.vote
          ? `<div class="sfTwo">${button('ballot', icon('x') + t('Reject', 'Từ chối'), 'btn', 'no')}${button('ballot', icon('check') + t('Approve', 'Đồng ý'), 'btn sun', 'yes')}</div>`
          : me.alive
            ? status(t('Vote locked', 'Đã chốt phiếu'))
            : '') +
        misses +
        (group().some((q) => !q.online && !q.voted) ? advance(t('Close vote', 'Chốt phiếu')) : '')
      )
    if (S.phase === 'mission') {
      const onTeam = S.team.includes(S.me)
      const cards =
        button('mission', icon('rocket') + t('Fly', 'Bay'), 'btn sun full', 'fly') +
        (s?.role === 'raider'
          ? button('mission', icon('flame') + t('Sabotage', 'Phá hoại'), 'btn plum full', 'sabotage')
          : '') +
        (s?.role === 'engineer' && !s.spent
          ? button('mission', icon('shield-plus') + t('Rescue', 'Cứu hộ'), 'btn plum full', 'rescue')
          : '')
      return (
        `<div class="sfFlight">${shuttle}${heading(t('Mission underway', 'Đang làm nhiệm vụ'))}</div>` +
        chosen() +
        (onTeam && !s.card
          ? revealed
            ? cards
            : status(t('Open your role card to make a secret move.', 'Xem thẻ vai để bí mật hành động.'))
          : status(
              onTeam ? t('Card locked.', 'Đã chốt thẻ.') : t('Waiting for the crew…', 'Đang chờ đội…'),
            )) +
        `<p class="small center">${S.submitted}/${n} ${t('cards in', 'thẻ đã nộp')}</p>` +
        (S.abortable ? advance(t('Abort flight', 'Hủy chuyến bay')) : '')
      )
    }
    const last = S.history.at(-1)
    const outcome = `<div class="sfDebrief ${last.success ? 'won' : 'lost'}">${icon(last.success ? 'rocket' : last.approved ? 'flame' : 'rotate-cw', 36)}<h3>${label(last)}</h3>${report(last)}<p class="small">${t('Approval', 'Tán thành')} · ${last.votes.filter((v) => v.yes).length}/${last.votes.length}</p></div>`
    if (S.phase === 'recap')
      return (
        outcome +
        chosen() +
        ('success' in last ? '' : misses) +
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
      outcome +
      (host
        ? (!S.rolesRevealed
            ? button('revealRoles', icon('eye') + t('Reveal roles', 'Hiện vai trò'), 'btn sun full')
            : '') + button('again', icon('rotate-ccw') + t('Back to lobby', 'Về phòng chờ'), 'btn full')
        : waiting())
    )
  }
  function board() {
    return chart() + (S.phase !== 'end' ? roleCard() : '') + actions()
  }
  function act(a, v, b) {
    switch (a) {
      case 'roles':
        show('roles', t('Role guide', 'Các vai trò'), `<div class="stack">${guide()}</div>`)
        return true
      case 'pickCrew':
        if (picks.has(v)) picks.delete(v)
        else if (picks.size < S.route[S.round - 1]) picks.add(v)
        else {
          toast(t('Remove a player first.', 'Bỏ chọn một người trước.'))
          return true
        }
        render()
        document.querySelector(`[data-a="pickCrew"][data-v="${v}"]`)?.focus({ preventScroll: true })
        return true
      case 'propose':
        doAction('propose', [...picks])
        return true
      case 'ballot':
      case 'mission':
        confirmAction(
          b.textContent.trim() + '?',
          a,
          v,
          a === 'ballot'
            ? t(
                'Votes are public when the ballot closes.',
                'Phiếu được công khai khi kết thúc bầu chọn.',
              )
            : t('Your card is secret and final.', 'Thẻ của bạn được giữ bí mật và không thể thay đổi.'),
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
  return { cover, lobbyCover, roleName, settings, rules, board, history, act }
})()
