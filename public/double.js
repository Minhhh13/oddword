// Shared room controls handle invites, scores, clue turns, voting, chat and reactions.
window.DoubleUI = (() => {
  function cover(g) {
    return `<section class="dtCover" aria-label="Double Trouble">
      <h1 aria-label="Double Trouble"><span>Double</span> <span>Trouble</span></h1>
      <p>${g.hook[lang]}</p>
      <div class="dtFacts">
        <span>${icon('users-round', 18)} ${g.min}–20</span>
        <span>${icon('clock-3', 17)} ${g.time} ${t('min', 'phút')}</span>
        ${button('rules', icon('book-open', 17) + t('How to play', 'Cách chơi'), 'coverRules')}
      </div>
    </section>`
  }

  function lobbyCover() {
    return `<div class="dtMast"><h2>Double <em>Trouble</em></h2>
      ${button('rules', icon('book-open', 20), 'navbtn', '', tip(t('How to play', 'Cách chơi')))}</div>`
  }

  const specialists = {
    relay: {
      brief: ['Pick a second partner as backup.', 'Chọn thêm một người để gửi tín hiệu phụ.'],
      side: 'spy',
      icon: 'waypoints',
      name: ['Relay', 'Tiếp sóng'],
      count: 1,
      action: ['Send backup', 'Gửi tín hiệu phụ'],
      description: [
        'After sending a signal, pick a second player. Either signal can reach your partner this round.',
        'Sau khi gửi tín hiệu, chọn thêm một người. Chỉ cần một trong hai tín hiệu đến đúng đồng đội ở vòng này.',
      ],
    },
    scout: {
      brief: ['Find out who one civilian is.', 'Biết tên một dân thường ngẫu nhiên.'],
      side: 'spy',
      icon: 'binoculars',
      name: ['Scout', 'Trinh sát'],
      count: 0,
      action: ['Identify a civilian', 'Tìm một người dân'],
      description: [
        'Learn the name of one random civilian still in play. Cross them off your list of possible partners.',
        'Biết tên một người dân ngẫu nhiên còn trong ván. Bạn có thể loại họ khỏi danh sách đồng đội tiềm năng.',
      ],
    },
    jammer: {
      brief: ['Block one player’s spy signals.', 'Chặn tín hiệu gián điệp của một người.'],
      side: 'civil',
      icon: 'tower-control',
      name: ['Jammer', 'Gây nhiễu'],
      count: 1,
      action: ['Jam signals', 'Gây nhiễu'],
      description: [
        'Pick a suspect. If they’re a spy, both their main and backup signals fail this round. You won’t learn their side.',
        'Chọn một nghi phạm. Nếu là gián điệp, họ sẽ mất cả tín hiệu chính và phụ ở vòng này. Bạn không biết họ thuộc phe nào.',
      ],
    },
    analyst: {
      brief: ['See if two others are on the same team.', 'Xem hai người có cùng phe không.'],
      side: 'civil',
      icon: 'scan-search',
      name: ['Analyst', 'Phân tích'],
      count: 2,
      action: ['Compare sides', 'So sánh phe'],
      description: [
        'Compare two other players. Learn if they’re on the same side or opposite sides, without seeing their roles.',
        'So sánh hai người chơi khác. Biết họ cùng phe hay khác phe mà không biết vai của từng người.',
      ],
    },
    tracker: {
      brief: ['Count spy signals sent to someone.', 'Đếm tín hiệu gián điệp gửi tới một người.'],
      side: 'civil',
      icon: 'satellite',
      name: ['Tracker', 'Truy vết'],
      count: 1,
      action: ['Track signals', 'Dò tín hiệu'],
      description: [
        'Watch another player. After the vote, privately learn how many spy signals reached them this round. Backups count. Jammed signals don’t.',
        'Theo dõi một người khác. Sau khi bỏ phiếu, bạn sẽ biết riêng số tín hiệu gián điệp đến được người đó trong vòng này. Tính cả tín hiệu phụ, trừ tín hiệu bị nhiễu.',
      ],
    },
    warden: {
      brief: ['Save one civilian from the vote.', 'Cứu một dân thường khỏi bị loại.'],
      side: 'civil',
      icon: 'shield-plus',
      name: ['Warden', 'Hộ vệ'],
      count: 1,
      action: ['Shield player', 'Bảo vệ'],
      description: [
        'Shield another player from elimination this round. Only civilians can be saved. If the shield works, everyone sees who was saved.',
        'Bảo vệ một người khác khỏi bị loại trong vòng này. Chỉ cứu được dân thường. Nếu thành công, cả phòng biết ai được cứu.',
      ],
    },
  }
  const minimum = (options) =>
    Math.max(
      5,
      2 +
        Object.keys(specialists).filter((key) => specialists[key].side === 'civil' && options[key])
          .length,
    )
  const capacity = () =>
    t(
      'All four civilian roles need 6 players, including the two spies.',
      'Cần 6 người để bật cả 4 vai dân thường và có 2 gián điệp.',
    )
  const specialName = (key) => (Object.hasOwn(specialists, key) ? t(...specialists[key].name) : null)
  const abilityRule = () =>
    t(
      'Once per game, open Private signal before voting to use your ability.',
      'Mỗi ván được dùng một lần. Mở Tín hiệu bí mật trước khi bỏ phiếu để dùng kỹ năng.',
    )
  function roleGuide() {
    return `<p class="small">${abilityRule()} ${capacity()}</p>${Object.entries(specialists)
      .map(
        ([key, spec]) =>
          `<div class="row role dtSpec ${spec.side}"><span class="badgeIcon">${icon(spec.icon, 20)}</span>
       <div class="grow"><b>${specialName(key)}</b> · ${roleName(spec.side)}<p class="small">${t(...spec.description)}</p></div></div>`,
      )
      .join('')}`
  }
  function roleOptions() {
    const keys = Object.keys(specialists)
    const selected = keys.filter((key) => S.options[key])
    return `<div class="dtRoles stack">
      <div class="between"><b>${t('Special roles', 'Vai đặc biệt')} <small>${selected.length}/${keys.length}</small></b>
      ${button('dtGuide', icon('book-open', 16) + t('Guide', 'Hướng dẫn'), 'textLink')}</div>
      <div class="dtRoleGrid">${keys
        .map((key) => {
          const spec = specialists[key],
            on = S.options[key]
          return button(
            'toggle',
            `<i>${icon(spec.icon, 19)}</i>
        <span>${specialName(key)}<small>${roleName(spec.side)}</small></span>
        <i>${on ? icon('check', 14, 3.5) : ''}</i>`,
            'dtEquip ' + spec.side,
            key,
            `aria-pressed="${on}" ${host ? '' : 'disabled'}`,
          )
        })
        .join('')}</div></div>`
  }

  // Only public actions move this counter. A signal never changes another player's screen.
  function phaseProgress(state) {
    if (!state || !['reveal', 'clues', 'discuss', 'vote'].includes(state.phase)) return
    const active = state.players.filter((p) => p.alive)
    const done = (p) =>
      state.phase === 'clues'
        ? state.clues.some((c) => c.id === p.id && c.round === state.round)
        : state.phase === 'vote'
          ? p.voted
          : p.ready
    const pending = active.filter((p) => !done(p))
    return { total: active.length, completed: active.length - pending.length, pending }
  }

  function progressTrack() {
    const progress = phaseProgress(S)
    if (!progress) return ''
    const { completed, total } = progress
    const label =
      S.phase === 'clues'
        ? t('Clues given', 'Đã gợi ý')
        : S.phase === 'vote'
          ? t('Votes in', 'Đã bỏ phiếu')
          : t('Ready', 'Sẵn sàng')
    return `<div class="dtTrack" role="progressbar" aria-label="${label}" aria-valuenow="${completed}" aria-valuemin="0" aria-valuemax="${total}">
      ${Array.from({ length: total }, (_, i) => `<i class="${i < completed ? 'done' : ''}"></i>`).join('')}
    </div>`
  }

  function waitForParty() {
    const { total, completed, pending } = phaseProgress(S)
    const faces = pending
      .slice(0, 3)
      .map((p) => face(p.avatar, 31))
      .join('')
    const label =
      S.phase === 'vote'
        ? t('Waiting for votes', 'Đang chờ phiếu')
        : t('Waiting for players', 'Đang chờ mọi người')
    return `<div class="dtWaiting" role="status">
      <div class="grow"><b>${label}<span class="dtBlink" aria-hidden="true"><i></i><i></i><i></i></span></b>
      <small>${completed}/${total} ${S.phase === 'vote' ? t('voted', 'đã bỏ phiếu') : t('ready', 'sẵn sàng')}</small></div>
      <span class="dtPending" aria-hidden="true">${faces}${pending.length > 3 ? '<b>+' + (pending.length - 3) + '</b>' : ''}</span>
    </div>`
  }

  function board() {
    if (S.phase === 'end') return results()
    if (['clues', 'discuss'].includes(S.phase))
      return wordHand(S.secret ? secret() : '', progressTrack()) + phaseView()
    const [label, symbol] = {
      reveal: [t('Your brief', 'Nhiệm vụ'), 'hat-glasses'],
      clues: [t('Clues', 'Gợi ý'), 'mic'],
      discuss: [t('Discussion', 'Thảo luận'), 'messages-square'],
      vote: [t('Ballot', 'Bỏ phiếu'), 'vote'],
      recap: [t('Report', 'Kết quả'), 'file-search'],
    }[S.phase]
    const chapter = S.round
      ? t('Round ', 'Vòng ') + S.round + ' / ' + S.options.rounds
      : t('Game ', 'Ván ') + S.game
    const category = categories[S.cat]?.name[lang]
    const bar = `<div class="dtHeadline">
      <div class="dtLabel">${icon(symbol, 21)}<b>${label}</b></div>
      <span>${chapter}</span>${progressTrack()}</div>`
    const info = category
      ? `<div class="dtCategory">${icon('layers', 16)}<span>${esc(category)}</span></div>`
      : ''
    const card = S.secret
      ? secret()
      : `<p class="note">${t('Watching this game. You’ll play next game.', 'Bạn đang xem và sẽ chơi ở ván sau.')}</p>`
    const compact = S.secret && !revealed && S.phase !== 'reveal'
    const signal =
      S.phase === 'vote' && !S.runoff && !S.secret?.signalLocked && !me.voted && me.alive
        ? signalButton()
        : ''
    return `${bar}${compact ? `<div class="dtHand">${info}${card}</div>` : info + card}
      ${!me.alive && S.secret ? `<p class="small">${t('You’re out. Stay for the results!', 'Bạn đã bị loại. Hãy ở lại xem kết quả!')}</p>` : ''}
      ${signal}${phaseView()}`
  }
  const objective = () =>
    t(
      'Two spies must signal each other in the same round and survive the vote. Catch either one to win for the civilians.',
      'Hai gián điệp phải cùng chọn đúng nhau trong một vòng và không bị loại. Dân thường thắng nếu bắt được một gián điệp.',
    )
  const mission = (role) =>
    role === 'spy'
      ? t(
          'Signal the other spy. If they pick you too, survive the vote together to win.',
          'Gửi tín hiệu cho gián điệp còn lại. Nếu cả hai chọn đúng nhau và không bị loại, hai bạn thắng.',
        )
      : t(
          'Find a spy and vote them out. Signal that spy first for a bonus point.',
          'Tìm và bỏ phiếu loại một gián điệp. Gửi tín hiệu cho người đó trước để được cộng thêm một điểm.',
        )
  const echoRule = () =>
    t(
      'After each missed link, each spy privately learns whether their own signal reached the other spy.',
      'Nếu chưa kết nối được, mỗi gián điệp sẽ biết riêng liệu mình đã chọn đúng đồng đội trong vòng đó chưa.',
    )
  function rules() {
    const steps = [
      [
        'venetian-mask',
        t('Two spies, one secret', 'Hai gián điệp, một mật từ'),
        t(
          'Play with 5–20 people. Both spies know their role and share a word, but don’t know each other. Everyone else sees a similar word.',
          'Chơi với 5–20 người. Hai gián điệp biết vai của mình và nhận cùng một từ nhưng chưa biết đồng đội là ai. Dân thường nhận một từ gần nghĩa.',
        ),
      ],
      [
        'mic',
        t('Leave a clue', 'Đưa gợi ý'),
        t(
          'Give one spoken or typed hint each. For “rain” try “umbrella”. For “snow” try “boots”. Never say your word or its translation.',
          'Lần lượt nói hoặc nhập một gợi ý. Với “mưa”, thử gợi ý “ô”. Với “tuyết”, thử “ủng”. Đừng nói từ bí mật hay bản dịch.',
        ),
      ],
      [
        'radio',
        t('Send a private signal', 'Gửi tín hiệu bí mật'),
        t(
          'During discussion, each spy picks their partner. Each civilian picks a suspected spy. Nobody sees who picked them. Change your signal until you cast your first vote.',
          'Khi thảo luận, mỗi gián điệp chọn đồng đội, còn mỗi người dân chọn một nghi phạm. Không ai biết ai đã chọn mình. Bạn có thể đổi tín hiệu trước khi bỏ phiếu lần đầu.',
        ),
      ],
      [
        'vote',
        t('Vote separately', 'Bỏ phiếu riêng'),
        t(
          'Vote to eliminate one player or to skip. A tie gets a runoff. A second tie or a winning skip keeps everyone in. Signals still count, even if the host skips the vote.',
          'Bỏ phiếu loại một người hoặc chọn không loại ai. Nếu hòa thì bầu lại. Nếu hòa lần nữa hoặc “Không loại ai” được nhiều phiếu nhất thì mọi người đều ở lại. Tín hiệu vẫn có hiệu lực dù chủ phòng bỏ qua lượt bầu.',
        ),
      ],
      [
        'trophy',
        t('Did they connect?', 'Họ có tìm thấy nhau?'),
        t(
          'If a spy is voted out, the civilians win, even if the spies found each other. Otherwise, a mutual signal wins for the spies. Without a link, start another round. The civilians win if the last round ends or the last civilian is voted out without a link.',
          'Nếu một gián điệp bị bầu loại, phe dân thắng dù hai gián điệp đã tìm thấy nhau. Nếu không, hai gián điệp chọn đúng nhau sẽ thắng. Chưa kết nối thì chơi vòng mới. Hết vòng cuối hoặc người dân cuối cùng bị bầu loại mà chưa kết nối thì phe dân thắng.',
        ),
      ],
      [
        'star',
        t('Keep score', 'Tính điểm'),
        t(
          'Winning spies earn 2 points each. Winning civilians earn 1 each, even if eliminated. Earn 1 extra if your signal picked the spy voted out that round.',
          'Nếu thắng, mỗi gián điệp được 2 điểm. Phe dân thắng thì mỗi người được 1 điểm, kể cả người đã bị loại. Cộng thêm 1 điểm nếu bạn đã gửi tín hiệu đúng gián điệp bị bầu loại trong vòng đó.',
        ),
      ],
    ]
    if (!S || S.options.echo)
      steps.splice(3, 0, ['radio-tower', t('Signal feedback', 'Phản hồi tín hiệu'), echoRule()])
    show(
      'rules',
      'Double Trouble',
      `<div class="stack guide dtRules">
      ${steps.map(([symbol, label, body]) => `<div class="row role"><span class="badgeIcon">${icon(symbol, 19)}</span><div class="grow"><b>${label}</b><p class="small">${body}</p></div></div>`).join('')}
      <h3>${t('Special roles', 'Vai đặc biệt')}</h3>${roleGuide()}
      ${button('close', t('Got it', 'Đã hiểu'), 'btn sun full')}</div>`,
    )
  }

  function settings() {
    const o = S.options
    const need = minimum(o)
    const missing = need - S.players.filter((p) => p.online).length
    const hidden = o.hideCategories && !host
    const decks = !o.cats.length
      ? t('All categories', 'Tất cả chủ đề') + ' (' + categories.length + ')'
      : o.cats.length === 1
        ? (categories[o.cats[0]]?.name[lang] ?? '…')
        : o.cats.length + t(' selected', ' đã chọn')
    const deckButton = hidden
      ? `<span class="row concealed">${icon('eye-off', 18)}${t('Categories hidden', 'Đã ẩn chủ đề')}</span>`
      : button(
          host ? 'cats' : 'browse',
          icon('layers') + `<span>${esc(decks)}</span>` + icon(host ? 'list-filter' : 'search'),
          'choice on',
        )
    const hide = t(
      o.hideCategories ? 'Show categories' : 'Hide categories',
      o.hideCategories ? 'Hiện chủ đề' : 'Ẩn chủ đề',
    )
    const select = (key, label, values) =>
      `<label class="grow">${label}<span class="selectWrap">${icon('chevron-down', 18)}
      <select class="full" data-set="${key}" ${host ? '' : 'disabled'}>${values.map((v) => `<option value="${v}" ${o[key] === v ? 'selected' : ''}>${key === 'timer' ? (v ? v + t(' sec', ' giây') : t('Off', 'Tắt')) : v}</option>`).join('')}</select></span></label>`
    const toggle = (key, label) =>
      host
        ? button(
            'toggle',
            `<span class="grow">${label}</span><span class="switch"></span>`,
            'toggle',
            key,
            `id="toggle-${key}" role="switch" aria-checked="${o[key]}"`,
          )
        : `<div class="between small"><span>${label}</span><b>${o[key] ? t('On', 'Bật') : t('Off', 'Tắt')}</b></div>`
    return `<section class="panel settings stack dtSettings">
      <div class="between"><h2 class="row">${icon('settings-2', 24)}${t('Game settings', 'Cài đặt')}</h2>
      ${button('rules', icon('circle-question-mark', 17) + t('Rules', 'Luật chơi'), 'textLink')}</div>
      <div class="dtBrief"><div class="dtAgents" aria-hidden="true">${icon('hat-glasses', 32)}</div><p>${objective()}</p></div>
      <div class="row deckChoice">${deckButton}${host ? button('toggle', icon(o.hideCategories ? 'eye-off' : 'eye', 20), 'visibilityBtn', 'hideCategories', `aria-pressed="${o.hideCategories}" ` + tip(hide)) : ''}</div>
      <div class="row">${select('rounds', t('Round limit', 'Số vòng'), [2, 3, 4, 5])}${select('timer', t('Clue timer', 'Thời gian gợi ý'), [0, 20, 40, 60, 90, 120])}</div>
      ${roleOptions()}
      ${need > 5 && missing > 0 ? `<p class="dtCapacity">${icon('users-round', 18)}<span>${capacity()}</span></p>` : ''}
      <details class="revealOptions" data-keep="doubleOptions">
       <summary>${icon('radio', 19)}<span class="grow">${t('Signals & reveals', 'Tín hiệu và hiện vai')}</span>${icon('chevron-down', 17)}</summary>
       <div class="switches">
        ${toggle('echo', t('Signal feedback', 'Phản hồi tín hiệu'))}
        <p class="small">${echoRule()}</p>
        ${toggle('reveal', t('Reveal eliminated roles', 'Hiện vai người bị loại'))}
        ${toggle('autoReveal', t('Reveal all roles at game end', 'Hiện mọi vai khi hết ván'))}
       </div>
      </details>
      ${
        host
          ? `<div class="stack starter">
      ${button('start', missing > 0 ? icon('users-round', 19) + t('Waiting for ' + missing + ' more player' + (missing === 1 ? '' : 's'), 'Cần thêm ' + missing + ' người chơi') : icon('play') + t('Start game', 'Bắt đầu'), 'btn sun full', '', missing > 0 ? 'disabled' : '')}
      </div><div class="defaultControls" aria-live="polite">${defaultControls()}</div>`
          : ''
      }
    </section>`
  }

  // Neither the closed card nor the button contains team-specific text.
  function feedback() {
    const last = S.secret.echo
    if (!last || !S.options.echo) return ''
    if (last.blocked)
      return `<div class="dtEcho">${icon('tower-control', 20)} <div class="grow">
        <b>${t('Signal jammed', 'Tín hiệu bị nhiễu')}</b>
        <span>${t('Round ', 'Vòng ') + last.round} · ${t('No signal got through.', 'Không tín hiệu nào đến đích.')}</span></div></div>`
    const heading = last.hit
      ? t('Partner found', 'Đã tìm thấy đồng đội')
      : t('Missed signal', 'Gửi nhầm người')
    return `<div class="dtEcho ${last.hit ? 'matched' : ''}">${icon(last.hit ? 'link' : 'radio-tower', 20)}
      <div class="grow"><b>${heading}</b>
      <span>${t('Round ', 'Vòng ') + last.round} · ${esc(last.name)} ${last.hit ? t('is your partner.', 'là đồng đội của bạn.') : t('wasn’t your partner.', 'không phải đồng đội của bạn.')}</span></div></div>`
  }
  function secret() {
    const role = S.secret.role
    const deal = S.phase === 'reveal'
    const label = revealed
      ? t('Hide word', 'Ẩn từ')
      : deal
        ? t('Reveal my word', 'Xem từ bí mật')
        : t('My word', 'Từ của tôi')
    const card = revealed
      ? `<div class="center stack"><small class="secretRole row">${icon(role === 'spy' ? 'hat-glasses' : 'user-round', 23)} ${roleName(role)}</small>
     <h2>${pair(S.secret.word)}</h2><p>${mission(role)}</p>${abilityPanel(true)}${feedback()}</div>`
      : ''
    return `<div class="secret dtSecret stack ${revealed ? role : ''} ${deal ? 'deal' : ''} ${revealed ? 'opened' : ''}">
      ${card}
      ${button('reveal', `<span class="row">${icon(revealed ? 'eye-off' : 'eye')} ${label}</span>`, 'full', '', `aria-expanded="${revealed}"`)}
     </div>`
  }
  function signalButton() {
    if (!me.alive) return ''
    const signal = backup() || S.secret.signal
    const title =
      signal === 'pass'
        ? t('Signal skipped', 'Đã bỏ qua tín hiệu')
        : signal
          ? t('Signal sent', 'Đã gửi tín hiệu')
          : t('Send a secret signal', 'Gửi tín hiệu bí mật')
    // Everyone sees the same invitation, including players with no ability.
    const subtitle = Object.keys(specialists).some((key) => S.options[key])
      ? t('Private signals & abilities', 'Tín hiệu và kỹ năng riêng')
      : signal
        ? t('Private · Tap to change', 'Bí mật · Chạm để đổi')
        : t('Pick before you vote', 'Chọn trước khi bỏ phiếu')
    return button(
      'signalPicker',
      `<span class="dtRadio">${icon(signal ? 'check' : 'radio', 22, 2.5)}</span>
      <span class="grow"><b>${title}</b><small>${subtitle}</small></span>${icon('chevron-right', 19)}`,
      'dtSignal' + (signal ? ' sent' : ''),
      '',
      'aria-haspopup="dialog" aria-live="polite"',
    )
  }

  // Match a clue to its author by ID, even if someone has left and their name was reused.
  function candidate(p, size) {
    const clue = S.clues.find((c) => c.id === p.id && c.round === S.round)
    const label = clue && clueLabel(clue)
    const hint = !clue
      ? ''
      : clue.kind === 'voice'
        ? icon('mic', 13) + label
        : clue.kind === 'skip'
          ? icon('skip-forward', 13) + label
          : '“' + label + '”'
    const wide = /\S{11}/u.test(p.name) || p.name.length > 14 || label?.length > 16
    return `${face(p.avatar, size)}<span class="grow dtCandidate${wide ? ' dtWide' : ''}"><b>${esc(p.name)}</b>${hint ? '<small>' + hint + '</small>' : ''}</span>`
  }

  function backup() {
    const { special, ability } = S.secret
    return special === 'relay' && ability?.round === S.round ? ability.target : null
  }
  function abilityPanel(onCard = false) {
    const { special, ability, signal } = S.secret
    if (!special) return ''
    const spec = specialists[special]
    const heading = `<i>${icon(spec.icon, 23)}</i><span class="grow"><b>${specialName(special)}</b>`
    if (ability) {
      const pending =
        S.phase === 'end'
          ? t('Round interrupted', 'Vòng chơi bị gián đoạn')
          : t('Check your report after voting', 'Xem báo cáo sau lượt bầu')
      const effect = {
        scout: t('Civilian', 'Dân thường'),
        analyst: ability.same ? t('Same side', 'Cùng phe') : t('Opposite sides', 'Khác phe'),
        jammer: t('Jamming target', 'Mục tiêu gây nhiễu'),
        relay: t('Backup signal', 'Tín hiệu phụ'),
        tracker:
          ability.arrivals == null
            ? pending
            : t(
                ability.arrivals +
                  (ability.arrivals === 1 ? ' spy signal received' : ' spy signals received'),
                'Nhận ' + ability.arrivals + ' tín hiệu gián điệp',
              ),
        warden:
          ability.saved == null
            ? pending
            : ability.saved
              ? t('Shield saved them', 'Đã được cứu')
              : t('Shield did not activate', 'Lá chắn không kích hoạt'),
      }[special]
      const stamp =
        special === 'tracker' && ability.arrivals != null
          ? `<span class="dtPings" aria-hidden="true">${[1, 2].map((n) => `<i class="${n <= ability.arrivals ? 'on' : ''}"></i>`).join('')}</span>`
          : icon(ability.saved ? 'shield-check' : 'check-check', 18)
      return `<div class="dtGadget used" role="status">${heading} · ${t('Round ', 'Vòng ') + ability.round}
        <strong>${ability.names.map(esc).join(' &amp; ')}</strong>
        <small>${effect}</small></span>${stamp}</div>`
    }
    if (onCard)
      return `<div class="dtGadget">${heading}<small>${t(...spec.brief)}</small>
        <small>${t('Private signal · Once before voting', 'Tín hiệu bí mật · 1 lần trước khi bầu')}</small></span></div>`
    const first = special === 'relay' && !player(signal)
    const label = first
      ? t('Send your main signal, then reopen this panel.', 'Gửi tín hiệu chính, rồi mở lại bảng này.')
      : t(...spec.action) + ' · ' + t('1 use', '1 lần')
    return button(
      'dtOpenPower',
      `${heading}<small>${label}</small></span>${icon(first ? 'lock' : 'chevron-right', 19)}`,
      'dtGadget',
      '',
      first ? 'disabled' : 'aria-haspopup="dialog"',
    )
  }

  function powerPicker() {
    const { special, signal } = S.secret
    const spec = specialists[special]
    const eligible = S.players.filter(
      (p) => p.alive && p.id !== S.me && (special !== 'relay' || p.id !== signal),
    )
    const choices = spec.count
      ? eligible
          .map((p) => button('dtChoose', candidate(p, 36), 'choice', p.id, 'aria-pressed="false"'))
          .join('')
      : ''
    const counter = spec.count ? `<small aria-live="polite">0 / ${spec.count}</small>` : ''
    const main =
      special === 'relay'
        ? `<div class="dtPicked">${icon('radio', 18)}<b>${t('Main signal', 'Tín hiệu chính')} · ${esc(player(signal).name)}</b></div>`
        : ''
    show(
      'doubleAbility',
      specialName(special),
      `<div class="stack dtPicker dtPower">
      <div class="stack dtPowerList">
      <div class="dtHint"><div class="dtRadar" aria-hidden="true">${icon(spec.icon, 29)}</div><h3>${t('Once per game', 'Mỗi ván một lần')}</h3>
      <p>${t(...spec.description)}</p></div>${main}
      ${choices ? `<div class="voteGrid">${choices}</div>` : ''}
      </div>
      <div class="dtCommit">${button('dtUsePower', t(...spec.action) + counter, 'btn sun full', '', spec.count ? 'disabled' : '')}</div>
      ${button('signalPicker', icon('arrow-left', 16) + t('Back to signal', 'Về bảng tín hiệu'), 'textLink')}
      </div>`,
    )
  }
  function chooseTarget(b) {
    const count = specialists[S.secret.special].count
    const set = (element, on) => {
      element.setAttribute('aria-pressed', String(on))
      element.classList.toggle('on', on)
    }
    const active = document.querySelectorAll('.dtPower .choice.on')
    const selecting = !b.classList.contains('on')
    if (selecting && active.length === count) set(active[0], false)
    set(b, selecting)
    const total = document.querySelectorAll('.dtPower .choice.on').length
    $('.dtCommit small').textContent = total + ' / ' + count
    $('.dtCommit button').disabled = total !== count
  }

  function signalPicker() {
    const { signal, role } = S.secret
    const selected = player(signal)
    const hint =
      role === 'spy'
        ? t('Who has your word?', 'Ai có cùng từ với bạn?')
        : t('Who is a spy?', 'Ai là gián điệp?')
    const instruction =
      role === 'spy'
        ? t(
            'Pick your partner. If you pick each other, survive the vote to win.',
            'Chọn đồng đội. Cả hai chọn đúng nhau và không bị loại thì thắng.',
          )
        : t(
            'Pick a suspected spy. Get a bonus point if they’re voted out.',
            'Chọn người bạn nghi là gián điệp. Nếu đúng và họ bị bầu loại, bạn được thưởng 1 điểm.',
          )
    const choices = S.players
      .filter((p) => p.alive && p.id !== S.me && p.id !== backup())
      .map((p) =>
        button(
          'signal',
          candidate(p, 40),
          'choice' + (p.id === signal ? ' on' : ''),
          p.id,
          `aria-pressed="${p.id === signal}"`,
        ),
      )
      .join('')
    show(
      'doubleSignal',
      t('Private signal', 'Tín hiệu bí mật'),
      `<div class="stack dtPicker">
       <div class="dtHint"><div class="dtScope" aria-hidden="true"><i></i></div><h3>${hint}</h3><p>${instruction}</p>${feedback()}</div>
       ${abilityPanel()}
       ${selected ? `<div class="dtPicked">${icon('check-check', 18)} <b>${t('Current pick', 'Đang chọn')} · ${esc(selected.name)}</b></div>` : ''}
       <p class="dtSeal">${icon('lock', 16)}<span>${t('Tap to send privately. Vote separately.', 'Chạm để gửi riêng. Lá phiếu được tính riêng.')}</span></p>
       <div class="voteGrid">${choices}</div>
       ${button('signal', icon('skip-forward', 17) + (backup() ? t('Skip main, keep backup', 'Chỉ giữ tín hiệu phụ') : t('Skip this signal', 'Bỏ qua tín hiệu')), 'textLink', 'pass')}
      </div>`,
    )
  }

  function sealedReport() {
    const afterVote = S.phase === 'recap' || S.phase === 'end'
    const title =
      S.phase === 'end'
        ? t('My ability report', 'Kỹ năng của tôi')
        : afterVote
          ? t('My signal report', 'Tín hiệu của tôi')
          : t('Vote sealed', 'Đã gửi phiếu')
    const action = afterVote ? t('View privately', 'Xem riêng') : t('Check my picks', 'Xem lựa chọn')
    return button(
      'dtReceipt',
      `${icon(afterVote ? 'radio-tower' : 'lock', 21)}
      <b>${title}</b><span>${action} ${icon('chevron-right', 15)}</span>`,
      'dtReportButton',
      '',
      'aria-haspopup="dialog"',
    )
  }

  function privateReport() {
    const { vote, signal, echo, role } = S.secret
    if (S.phase === 'end') {
      return show(
        'doubleReceipt',
        t('Private report', 'Báo cáo riêng'),
        `<div class="stack dtReceipt">
        <div class="dtSeal">${icon('lock', 16)} ${t('Only you', 'Chỉ mình bạn')}</div>
        ${S.secret.ability ? abilityPanel() : `<p>${t('You didn’t use a special ability this game.', 'Bạn không dùng kỹ năng đặc biệt trong ván này.')}</p>`}
        ${button('close', icon('eye-off', 18) + t('Hide report', 'Ẩn báo cáo'), 'btn sun full')}</div>`,
      )
    }
    const resolved = S.phase === 'recap'
    // A spy who passes after a hit may still have an *older* echo on their word card.
    const current = resolved && S.options.echo && echo?.round === S.round
    const target = player(signal)
    const result =
      !target && !backup()
        ? signal === 'pass'
          ? t('You skipped this signal.', 'Bạn đã bỏ qua tín hiệu.')
          : t('No signal sent.', 'Không gửi tín hiệu.')
        : !resolved
          ? t('Your signal is locked until the vote ends.', 'Tín hiệu đã khóa đến hết lượt bầu.')
          : role === 'civil'
            ? t(
                'No spy was caught, so no bonus this round.',
                'Chưa bắt được gián điệp nên vòng này không có điểm thưởng.',
              )
            : !current
              ? t('Signal feedback is off for this game.', 'Ván này đã tắt phản hồi tín hiệu.')
              : echo.blocked
                ? t('Try again next round.', 'Hãy thử lại ở vòng sau.')
                : echo.hit
                  ? t(
                      'Signal your partner again next round.',
                      'Gửi tín hiệu lại cho đồng đội ở vòng sau.',
                    )
                  : t('Try another player next round.', 'Hãy chọn người khác ở vòng sau.')
    const pick = (label, id, fallback) => {
      const who = player(id)
      return `<div class="dtPickRow"><b>${label}</b>${who ? face(who.avatar, 32) : ''}<span>${who ? esc(who.name) : fallback}</span></div>`
    }
    show(
      'doubleReceipt',
      t('Private report', 'Báo cáo riêng'),
      `<div class="stack dtReceipt">
      <div class="dtSeal">${icon('lock', 16)} ${t('Only you', 'Chỉ mình bạn')} · ${t('Round ', 'Vòng ') + S.round}</div>
      ${pick(t('Signal', 'Tín hiệu'), signal, t('None', 'Không gửi'))}
      ${S.secret.ability ? abilityPanel() : ''}
      ${vote ? pick(t('Vote', 'Phiếu bầu'), vote, t('Skip', 'Không loại ai')) : ''}
      <div class="dtHint">${current ? feedback() : ''}<p>${result}</p></div>
      ${button('close', icon('eye-off', 18) + t('Hide report', 'Ẩn báo cáo'), 'btn sun full')}
    </div>`,
    )
  }

  function meter() {
    const total = S.options.rounds
    const left = total - S.round + 1
    return `<div class="between dtRound"><b>${left === 1 ? t('Last chance to link', 'Cơ hội kết nối cuối') : t(left + ' chances to link', 'Còn ' + left + ' cơ hội kết nối')}</b>
      <span aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i class="${i < S.round ? 'on' : ''}"></i>`).join('')}</span></div>`
  }
  function ownPhase() {
    if (S.phase === 'reveal') {
      const waiting = !me.alive || me.ready
      return `${
        waiting
          ? waitForParty()
          : `<p class="center">${t('Check your word and keep it secret.', 'Xem từ và giữ bí mật nhé.')}</p>
        ${button('ready', icon('check') + t('I’m ready', 'Sẵn sàng'), 'btn sun full')}`
      }
        ${advance(t('Start clues now', 'Bắt đầu gợi ý ngay'), 'textLink')}
        ${waiting ? waitGame() : ''}`
    }
    if (S.phase === 'vote') {
      const alive = S.players.filter((p) => p.alive)
      const voters = alive.filter((p) => p.voted).length
      const candidates = alive.filter((p) => p.id !== S.me && (!S.runoff || S.runoff.includes(p.id)))
      const choice = (p) => button('vote', candidate(p, 40), 'choice', p.id)
      const instruction = !candidates.length
        ? t(
            'You’re the only tied player. You can only vote to skip.',
            'Chỉ bạn hòa phiếu với “Không loại ai”. Bạn chỉ có thể bầu không loại ai.',
          )
        : S.runoff
          ? t(
              'Signals are locked. A second tie keeps everyone in.',
              'Tín hiệu đã khóa. Nếu hòa lần nữa, tất cả đều ở lại.',
            )
          : S.secret?.signalLocked
            ? t('Vote again. Your signal stays locked.', 'Bầu lại. Tín hiệu của bạn vẫn bị khóa.')
            : t(
                'Vote out a player or skip. Voting locks your signal.',
                'Bầu loại một người hoặc không loại ai. Bỏ phiếu sẽ khóa tín hiệu.',
              )
      return `<div class="between dtBallot"><h2>${S.runoff ? t('Tied! Vote again', 'Hòa! Bầu lại') : t('Who’s the spy?', 'Ai là gián điệp?')}</h2><span class="chip">${voters}/${alive.length}</span></div>
      ${
        me.alive
          ? me.voted
            ? sealedReport()
            : `<p class="small">${instruction}</p>
         ${abstainButton()}<div class="voteGrid dtBallots">${candidates.map(choice).join('')}</div>`
          : ''
      }
      ${voteTools()}${me.voted || !me.alive ? waitForParty() + waitGame() : ''}`
    }
    if (S.phase === 'discuss') {
      const ready =
        me.alive && !me.ready
          ? button('ready', icon('check') + t('Ready to vote', 'Sẵn sàng bầu'), 'btn sun full')
          : waitForParty()
      return `${meter()}${signalButton()}${meetingTable()}${discussionQuirks()}
        <div class="discussActions">${button('chat', icon('message-circle') + t('Chat', 'Chat'), 'btn')}${ready}</div>${voteTools()}`
    }
    if (S.phase === 'recap') {
      const left = S.options.rounds - S.round
      return `${resultLine()}
        <div class="dtReport">${icon('radio-tower', 23)}
          <div><h3>${t('No link yet', 'Chưa kết nối')}</h3>
          <p>${left === 1 ? t('One round left.', 'Còn một vòng cuối.') : t(left + ' rounds left.', 'Còn ' + left + ' vòng.')}</p></div></div>
        ${S.secret && (me.alive || S.history.at(-1)?.id === S.me) ? sealedReport() : ''}
        ${host ? advance(icon('play') + t('Next round', 'Vòng tiếp theo'), 'btn sun full') : waiting()}`
    }
    return null
  }
  // Replay uses only the host-released rows. Do not infer names from scores or private picks.
  function replay(frame) {
    const { round, picks } = frame
    const linked = picks.length === 2 && picks.every((p) => p.hit)
    const title = linked ? t('Spies connected', 'Đã kết nối') : t('No link', 'Chưa kết nối')
    const outcome = S.history.find((h) => h.round === round)
    const line = (p, extra = false) => {
      const status = p.blocked
        ? t('Jammed', 'Bị nhiễu')
        : p.hit
          ? t('Partner', 'Đồng đội')
          : p.target
            ? t('Civilian', 'Dân thường')
            : t('No signal', 'Không gửi')
      return `<div class="dtRoute ${p.hit ? 'matched' : p.target ? 'missed' : 'silent'}">
        <b>${esc(p.name)}${extra ? `<small>${t('Backup', 'Tín hiệu phụ')}</small>` : ''}</b>
        <span class="dtWire" aria-hidden="true"><i></i>${icon(p.target ? 'arrow-right' : 'minus', 16)}</span>
        <span>${p.target ? '<b>' + esc(p.target) + '</b>' : ''}<small>${icon(p.blocked ? 'tower-control' : p.hit ? 'link' : p.target ? 'user-round' : 'skip-forward', 13)}${status}</small></span>
      </div>`
    }
    return `<div class="dtReplay" aria-live="polite">
      <div class="dtDeck"><b>${t('Round ', 'Vòng ') + round}</b>
      ${S.transmissions.map((row) => button('dtReplay', row.round, 'dtTab', String(row.round), `aria-pressed="${row === frame}" aria-label="${t('Replay round ', 'Xem lại vòng ') + row.round}"`)).join('')}</div>
      <div class="dtPlayback">
        <h3>${icon(linked ? 'link' : 'radio-tower', 19)}${title}</h3>
        ${picks.map((p) => (p.backup ? line({ ...p, hit: p.hit && !p.backupHit }) + line({ ...p, target: p.backup, hit: p.backupHit }, true) : line(p))).join('')}
        ${outcome ? `<p>${voteOutcome(outcome)}</p>` : ''}
      </div>
    </div>`
  }

  function log() {
    if (!S.rolesRevealed || !S.transmissions?.length) return ''
    const selected = Number($('.dtReplay .dtTab[aria-pressed=true]')?.dataset.v)
    const frame = S.transmissions.find((r) => r.round === selected) ?? S.transmissions.at(-1)
    return `<details class="dtLog" data-keep="signals">
      <summary>${icon('radio', 18)}${t('Replay spy signals', 'Xem lại tín hiệu')}${icon('chevron-down', 18)}</summary>
      ${replay(frame)}</details>`
  }
  function spyPair() {
    if (!S.rolesRevealed) return ''
    const spies = S.players.filter((p) => p.role === 'spy' || specialists[p.role]?.side === 'spy')
    if (!spies.length) return ''
    return `<div class="dtPair">
      <h3>${icon('hat-glasses', 20)}${t('Spies', 'Gián điệp')}</h3>
      ${spies.map((p) => `<div>${face(p.avatar, 35)}<b>${esc(p.name)}</b></div>`).join('')}
    </div>`
  }
  function results() {
    const linked = S.winner === 'spy'
    const title = linked
      ? t('Spies win!', 'Gián điệp thắng!')
      : S.winner === 'draw'
        ? t('Draw', 'Hòa')
        : t('Civilians win!', 'Dân thường thắng!')
    const reason = {
      linked: t(
        'The spies picked each other and survived the vote.',
        'Hai gián điệp đã chọn đúng nhau và vượt qua lượt bầu.',
      ),
      caught: t(
        'A spy was caught before the pair could escape.',
        'Dân thường đã bắt được một gián điệp trước khi cả hai thoát.',
      ),
      timeout: t(
        'The spies ran out of rounds without a link.',
        'Hai gián điệp không tìm được nhau trước khi hết vòng.',
      ),
      cover: t(
        'The last civilian is out. The spies failed to link in time.',
        'Người dân cuối cùng đã bị loại mà hai gián điệp vẫn chưa kết nối.',
      ),
      left: t(
        'A spy left the game. The pair can’t connect.',
        'Một gián điệp đã rời ván nên cặp đôi không thể kết nối.',
      ),
      empty: t('No civilians remain in the room.', 'Không còn dân thường nào trong phòng.'),
    }[S.reason]
    const controls = host
      ? (S.rolesRevealed
          ? ''
          : button('revealRoles', icon('eye') + t('Reveal roles', 'Hiện vai trò'), 'btn sun full')) +
        button(
          'again',
          icon('rotate-ccw', 18) + t('Back to lobby', 'Về phòng chờ'),
          S.rolesRevealed ? 'btn sun full' : 'textLink',
        )
      : S.rolesRevealed
        ? waiting()
        : `<p class="small center">${t('The host can reveal roles and spy signals.', 'Chủ phòng có thể hiện vai và tín hiệu của gián điệp.')}</p>`
    const bonus =
      S.rolesRevealed &&
      S.secret?.role === 'civil' &&
      S.reason === 'caught' &&
      S.secret.signal === S.history.at(-1)?.id
    const longWord = [S.words.common, S.words.odd].flat().some((word) => /\S{10}/u.test(word))
    return `<div class="victory dtVictory ${linked ? 'linked' : ''}"><div class="dtNetwork" aria-hidden="true"><i></i>${icon(linked ? 'link' : 'shield-check', 30)}<i></i></div><h2>${title}</h2><p>${reason}</p></div>
      <div class="revealGrid${longWord ? ' dtWide' : ''}">${['common', 'odd'].map((key, i) => `<div><small>${icon(i ? 'hat-glasses' : 'user-round', 21)} ${roleName(i ? 'spy' : 'civil')}</small><h3>${pair(S.words[key])}</h3></div>`).join('')}</div>
      ${bonus ? `<p class="dtBonus row">${icon('star', 18)}${t('Your signal caught the spy. +1 bonus!', 'Bạn đã chọn đúng gián điệp. Thưởng 1 điểm!')}</p>` : ''}
      ${S.history.at(-1)?.round === S.round ? resultLine() : ''}
      ${S.secret && (S.options.tracker || S.options.warden) ? sealedReport() : ''}
      ${spyPair()}${log()}<div class="stack resultActions">${controls}</div>`
  }
  function act(action, value, b) {
    if (action === 'dtGuide') {
      show(
        'doubleGuide',
        t('Special roles', 'Vai đặc biệt'),
        `<div class="stack guide dtRules">${roleGuide()}${button('close', t('Got it', 'Đã hiểu'), 'btn sun full')}</div>`,
      )
      return true
    }
    if (action === 'dtOpenPower') {
      if (S.secret?.special && !S.secret.ability && !S.secret.signalLocked) powerPicker()
      return true
    }
    if (action === 'dtChoose') {
      if (modal === 'doubleAbility') chooseTarget(b)
      return true
    }
    if (action === 'dtUsePower') {
      if (modal !== 'doubleAbility' || S.secret?.signalLocked) return true
      const targets = [...document.querySelectorAll('.dtPower .choice.on')].map((el) => el.dataset.v)
      b.disabled = true
      doAction('doublePower', { role: S.secret.special, targets }, null, () => {
        b.disabled = false
      })
      return true
    }
    if (action === 'dtReplay') {
      const frame = S.rolesRevealed && S.transmissions?.find((r) => r.round === Number(value))
      if (frame && $('.dtReplay')) {
        $('.dtReplay').outerHTML = replay(frame)
        $('.dtReplay .dtTab[aria-pressed=true]').focus({ preventScroll: true })
      }
      return true
    }
    if (action === 'signalPicker' || action === 'dtReceipt') {
      if (!S.secret || (action === 'signalPicker' && S.secret.signalLocked)) return true
      // Closing the private sheet must never uncover an open word card.
      if (revealed) {
        revealed = false
        render()
      }
      if (action === 'signalPicker') signalPicker()
      else privateReport()
      return true
    }
    if (action === 'signal') {
      closeModal()
      // Acknowledgement is shown in place, so it never covers a ballot on a phone.
      if (!S.secret?.signalLocked) doAction('signal', value)
      return true
    }
    if (action === 'skipVote') {
      confirmAction(
        t('Skip the vote?', 'Bỏ qua lượt bầu?'),
        action,
        value,
        t(
          'Resolve signals now without eliminating anyone. The spies could win immediately.',
          'Chốt tín hiệu ngay và không loại ai. Gián điệp có thể thắng ngay lập tức.',
        ),
      )
      return true
    }
    return false
  }
  function after(prev) {
    const lostSeat = prev?.players.some((p) => p.alive && !player(p.id)?.alive)
    const newSignal = S.secret?.signal !== prev?.secret?.signal
    const newVote = S.secret?.vote !== prev?.secret?.vote
    // A second tab may change the signal or lock a ballot while the sheet is open.
    if (['doubleSignal', 'doubleAbility'].includes(modal) && S.secret?.signalLocked) closeModal()
    if (
      ['doubleSignal', 'doubleAbility', 'doubleReceipt'].includes(modal) &&
      (lostSeat || newSignal || newVote)
    )
      closeModal()
    if (
      ['doubleSignal', 'doubleAbility'].includes(modal) &&
      S.secret?.ability &&
      !prev?.secret?.ability
    ) {
      signalPicker()
      $('.dtGadget.used')?.classList.add('dtDecoded')
    }
    if (S.secret?.signal && newSignal) $('.dtSignal')?.classList.add('dtSent')
    if (newVote && S.secret?.vote) $('.dtReportButton')?.classList.add('dtFiled')
    if (prev?.phase === S.phase) {
      const prior = phaseProgress(prev)
      const now = phaseProgress(S)
      if (prior && now && now.completed > prior.completed)
        document.querySelectorAll('.dtTrack i')[now.completed - 1]?.classList.add('dtTick')
    }
    if (S.rolesRevealed && !prev?.rolesRevealed) $('.dtPair')?.classList.add('dtUnsealed')
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && document.querySelector('dialog .dtPicker,dialog .dtReceipt')) closeModal()
  })
  return {
    minimum,
    roleName: specialName,
    settings,
    rules,
    secret,
    phaseView: ownPhase,
    board,
    cover,
    lobbyCover,
    results,
    act,
    after,
    error(id) {
      if (id !== 'few') return null
      const need = minimum(S?.options || {})
      return t('You need ' + need + ' players to start.', 'Cần ít nhất ' + need + ' người để bắt đầu.')
    },
  }
})()
