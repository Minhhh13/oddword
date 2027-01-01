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

  function board() {
    if (S.phase === 'end') return results()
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
      <span>${chapter}</span></div>`
    const info = category
      ? `<div class="dtCategory">${icon('layers', 16)}<span>${esc(category)}</span></div>`
      : ''
    const card = S.secret
      ? secret()
      : `<p class="note">${t('Watching this game. You’ll play next game.', 'Bạn đang xem và sẽ chơi ở ván sau.')}</p>`
    const compact = S.secret && !revealed && S.phase !== 'reveal'
    const signal = S.phase === 'vote' && !S.runoff && !me.voted && me.alive ? signalButton() : ''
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
      ${button('close', t('Got it', 'Đã hiểu'), 'btn sun full')}</div>`,
    )
  }

  function settings() {
    const o = S.options
    const missing = 5 - S.players.filter((p) => p.online).length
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
      <details class="revealOptions" data-keep="doubleOptions">
       <summary>${icon('radio', 19)}<span class="grow">${t('Signals & roles', 'Tín hiệu và vai trò')}</span>${icon('chevron-down', 17)}</summary>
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
    if (!last) return ''
    return `<div class="dtEcho">${icon('radio-tower', 18)}<span>${t('Round ', 'Vòng ') + last.round} · ${esc(last.name)} ${last.hit ? t('is your partner!', 'là đồng đội của bạn!') : t('wasn’t your partner.', 'không phải đồng đội của bạn.')}</span></div>`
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
     <h2>${pair(S.secret.word)}</h2><p>${mission(role)}</p>${feedback()}</div>`
      : ''
    return `<div class="secret dtSecret stack ${revealed ? role : ''} ${deal ? 'deal' : ''} ${revealed ? 'opened' : ''}">
      ${card}
      ${button('reveal', `<span class="row">${icon(revealed ? 'eye-off' : 'eye')} ${label}</span>`, 'full', '', `aria-expanded="${revealed}"`)}
     </div>`
  }
  function signalButton() {
    if (!me.alive) return ''
    const signal = S.secret.signal
    const title =
      signal === 'pass'
        ? t('Signal skipped', 'Đã bỏ qua tín hiệu')
        : signal
          ? t('Signal sent', 'Đã gửi tín hiệu')
          : t('Send a secret signal', 'Gửi tín hiệu bí mật')
    const subtitle = signal
      ? t('Tap to change', 'Chạm để đổi')
      : t('Pick before you vote', 'Chọn trước khi bỏ phiếu')
    return button(
      'signalPicker',
      `<span class="dtRadio">${icon(signal ? 'check' : 'radio', 22, 2.5)}</span>
      <span class="grow"><b>${title}</b><small>${subtitle}</small></span>${icon('chevron-right', 19)}`,
      'dtSignal' + (signal ? ' sent' : ''),
      '',
      'aria-haspopup="dialog"',
    )
  }
  function signalPicker() {
    const { signal, role } = S.secret
    const selected = player(signal)
    const hint =
      role === 'spy'
        ? t('Who has your word?', 'Ai có cùng từ với bạn?')
        : t('Who is a spy?', 'Ai là gián điệp?')
    const choices = S.players
      .filter((p) => p.alive && p.id !== S.me)
      .map((p) =>
        button(
          'signal',
          face(p.avatar, 42) + `<span class="grow">${esc(p.name)}</span>`,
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
       <div class="dtHint"><div class="dtScope" aria-hidden="true"><i></i></div><h3>${hint}</h3><p>${mission(role)}</p>${feedback()}</div>
       ${selected ? `<b class="row">${icon('check-check', 18)} ${t('Current pick', 'Đang chọn')} · ${esc(selected.name)}</b>` : ''}
       <div class="voteGrid">${choices}</div>
       ${button('signal', icon('skip-forward', 17) + t('Skip this signal', 'Bỏ qua tín hiệu'), 'textLink', 'pass')}
       <p class="small center">${t('Only you can see this pick during play. It’s separate from your vote.', 'Chỉ bạn thấy lựa chọn này khi chơi. Tín hiệu và phiếu bầu là hai việc riêng.')}</p>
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
    if (S.phase === 'vote') {
      const alive = S.players.filter((p) => p.alive)
      const voters = alive.filter((p) => p.voted).length
      const candidates = alive.filter((p) => p.id !== S.me && (!S.runoff || S.runoff.includes(p.id)))
      const choice = (p) =>
        button('vote', face(p.avatar, 44) + `<span>${esc(p.name)}</span>`, 'choice', p.id)
      return `<div class="between dtBallot"><h2>${S.runoff ? t('Tied! Vote again', 'Hòa! Bầu lại') : t('Who’s the spy?', 'Ai là gián điệp?')}</h2><span class="chip">${voters}/${alive.length}</span></div>
      ${
        me.alive
          ? me.voted
            ? `<p class="note row">${icon('check-check')} ${S.secret.vote === 'abstain' ? t('You voted to skip', 'Bạn đã bầu không loại ai') : t('Your vote', 'Phiếu của bạn') + ' · ' + esc(player(S.secret.vote)?.name)}</p>`
            : `<p class="small">${t('Pick a player to vote out. If Skip gets the most votes, everyone stays in.', 'Chọn người để loại. Nếu “Không loại ai” được nhiều phiếu nhất, mọi người đều ở lại.')}</p>
         ${abstainButton()}<div class="voteGrid dtBallots">${candidates.map(choice).join('')}</div>`
          : ''
      }
      ${voteTools()}${me.voted || !me.alive ? waitGame() : ''}`
    }
    if (S.phase === 'discuss') {
      const waitingFor = S.players.filter((p) => p.alive && !p.ready).length
      const ready =
        me.alive && !me.ready
          ? button('ready', icon('check') + t('Ready to vote', 'Sẵn sàng bầu'), 'btn sun full')
          : `<p class="small center">${t('Waiting for ' + waitingFor + ' more…', 'Chờ thêm ' + waitingFor + ' người…')}</p>`
      return `${meter()}${signalButton()}${meetingTable()}${discussionQuirks()}
        <div class="discussActions">${button('chat', icon('message-circle') + t('Chat', 'Chat'), 'btn')}${ready}</div>${voteTools()}`
    }
    if (S.phase === 'recap') {
      const left = S.options.rounds - S.round
      return `${resultLine()}
        <div class="dtReport">${icon('radio-tower', 23)}
          <div><h3>${t('No link yet', 'Chưa kết nối')}</h3>
          <p>${left === 1 ? t('One round left.', 'Còn một vòng cuối.') : t(left + ' rounds left.', 'Còn ' + left + ' vòng.')}</p></div></div>
        ${S.secret && me.alive && S.options.echo ? `<p class="small center">${t('Check your word card for private feedback, if available.', 'Xem thẻ từ bí mật để đọc phản hồi nếu có.')}</p>` : ''}
        ${host ? advance(icon('play') + t('Next round', 'Vòng tiếp theo'), 'btn sun full') : waiting()}`
    }
    return null
  }
  function log() {
    if (!S.transmissions?.length) return ''
    return `<details class="dtLog" data-keep="signals">
      <summary>${t('Spy signals', 'Tín hiệu gián điệp')}</summary>
      ${S.transmissions.map(({ round, picks }) => `<div><small>${t('Round ', 'Vòng ') + round}</small>${picks.map((p) => `<div class="row"><b>${esc(p.name)}</b>${icon('arrow-right', 15)}<span>${p.target ? esc(p.target) : t('No signal', 'Không gửi')}</span>${p.hit ? icon('circle-check', 16) : ''}</div>`).join('')}</div>`).join('')}</details>`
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
      S.secret?.role === 'civil' && S.reason === 'caught' && S.secret.signal === S.history.at(-1)?.id
    return `<div class="victory dtVictory ${linked ? 'linked' : ''}"><div class="dtNetwork" aria-hidden="true"><i></i>${icon(linked ? 'link' : 'shield-check', 30)}<i></i></div><h2>${title}</h2><p>${reason}</p></div>
      <div class="revealGrid">${['common', 'odd'].map((key, i) => `<div><small>${icon(i ? 'hat-glasses' : 'user-round', 21)} ${roleName(i ? 'spy' : 'civil')}</small><h3>${pair(S.words[key])}</h3></div>`).join('')}</div>
      ${bonus ? `<p class="dtBonus row">${icon('star', 18)}${t('Your signal caught the spy. +1 bonus!', 'Bạn đã chọn đúng gián điệp. Thưởng 1 điểm!')}</p>` : ''}
      ${S.history.at(-1)?.round === S.round ? resultLine() : ''}
      ${log()}<div class="stack resultActions">${controls}</div>`
  }
  function act(action, value) {
    if (action === 'signalPicker') {
      signalPicker()
      return true
    }
    if (action === 'signal') {
      closeModal()
      doAction('signal', value, () =>
        toast(
          value === 'pass'
            ? t('Signal skipped', 'Đã bỏ qua tín hiệu')
            : t('Signal sent', 'Đã gửi tín hiệu'),
        ),
      )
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
    if (modal === 'doubleSignal' && prev?.players.some((p) => p.alive && !player(p.id)?.alive))
      closeModal()
    if (S.secret?.signal && S.secret.signal !== prev?.secret?.signal)
      $('.dtSignal')?.classList.add('dtSent')
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && document.querySelector('dialog .dtPicker')) closeModal()
  })
  return {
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
      return id === 'few' ? t('You need 5 players to start.', 'Cần ít nhất 5 người để bắt đầu.') : null
    },
  }
})()
