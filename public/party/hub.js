// The home gallery and game rooms share one connection, including on a host change.
let browsingHub = false

function partyFieldToggle() {
  return button(
    'togglePartyField',
    icon('plus', 15) + t('Party name', 'Tên phòng'),
    'partyFieldToggle',
    '',
    `aria-controls="partyField" aria-expanded="${namingParty}"`,
  )
}
function partyField() {
  const label = t('Party name (optional)', 'Tên phòng (không bắt buộc)')
  return `<div id="partyField" ${namingParty ? '' : 'hidden'}><input id="partyName" autocomplete="off" dir="auto" maxlength="32" placeholder="${label}" aria-label="${label}" value="${esc(partyDraft)}"></div>`
}
function partyHeader() {
  const languageButton = button(
    'language',
    icon('globe', 17) + t('EN', 'VI'),
    'hubIcon',
    '',
    tip(t('Language', 'Ngôn ngữ')),
  )
  const logo = '<img width="38" height="38" src="/party/logo.png" alt=""><span>Party Games</span>'
  const identity =
    S?.partyName && !browsingHub
      ? button(
          'partyPlayers',
          logo + '<bdi>' + esc(S.partyName) + '</bdi>',
          'pgLogo hasName',
          '',
          tip(S.partyName + ' · ' + t('Your party', 'Nhóm của bạn')),
        )
      : ''
  $('header').innerHTML =
    `${S ? identity || '<div class="pgLogo">' + logo + '</div>' : '<a class="pgLogo" href="/">' + logo + '</a>'}
    <nav aria-label="${t('Party controls', 'Điều khiển phòng')}">
      ${languageButton}
      ${
        S
          ? `${button('chat', icon('message-circle', 19) + '<b id="unread" ' + (unread ? '' : 'hidden') + '>' + unread + '</b>', 'hubIcon', '', tip(t('Chat', 'Nhắn tin')))}
        ${!browsingHub ? button('profile', face(me.avatar, 30), 'hubIcon', me.id, tip(t('Edit profile', 'Sửa hồ sơ'))) : ''}
        ${button('leave', icon('log-out', 18), 'hubIcon', '', tip(t('Leave room', 'Rời phòng')))}`
          : ''
      }
    </nav>`
}

function partyEntry() {
  main.innerHTML = `<section class="pgEntry entry">
    <h2>${code ? t('Join the party', 'Vào phòng') : t('Create a room', 'Tạo phòng')}</h2>
    <div class="identityLabel"><label for="nick">${t('Your nickname', 'Biệt danh của bạn')}</label>${!code ? partyFieldToggle() : ''}</div>
    <div class="row">${button('avatars', face(avatar, 50) + '<span class="edit">' + icon('pencil', 13) + '</span>', 'avatarEdit', '', tip(t('Change avatar', 'Đổi ảnh đại diện')))}
      <input id="nick" class="grow" value="${esc(nickname)}" autocomplete="nickname" maxlength="18" placeholder="${t('Enter your name', 'Nhập tên của bạn')}"></div>
    ${
      code
        ? `<label for="code">${t('Room code', 'Mã phòng')}</label>
      <input id="code" value="${esc(code)}" autocapitalize="characters" spellcheck="false" maxlength="5">
      ${button('join', t('Join room', 'Vào phòng') + icon('arrow-right'), 'pgPrimary')}`
        : partyField() + button('create', icon('plus') + t('Create room', 'Tạo phòng'), 'pgPrimary')
    }
    <a href="/">${icon('chevron-left', 16)} Party Games</a>
  </section>`
}

function partyStrip() {
  if (browsingHub)
    return button(
      'returnGame',
      icon('arrow-left', 18) + t('Back to ', 'Quay lại ') + gameInfo().name,
      'pgPrimary',
    )
  const n = S.players.filter((p) => p.online).length
  const label = t('Your party', 'Nhóm của bạn') + ' · ' + n
  const seats = button(
    'partyPlayers',
    icon('users-round', 17) + n + icon('chevron-down', 14),
    'pgMembers',
    '',
    tip(label),
  )
  const roomButton = button(
    'copy',
    S.code + icon('copy', 15),
    'pgCode',
    S.code,
    tip(t('Copy room code', 'Sao chép mã phòng') + ' ' + S.code),
  )
  const members = S.players
    .map((p) =>
      button(
        'member',
        `<span class="portrait">${face(p.avatar, 30)}<i class="presence"></i></span>
  <span class="memberName">${esc(p.name)}</span>${p.bot ? icon('bot', 15) : p.id === S.host ? icon('crown', 15) : ''}`,
        'pgPerson' + (p.online ? '' : ' away'),
        p.id,
        tip(p.name + ' · ' + seatStatus(p)),
      ),
    )
    .join('')
  const inviteButton = button('invite', icon('qr-code', 18) + t('Invite', 'Mời bạn'), 'pgPrimary')
  return `<div class="pgGroup">${roomButton}${seats}</div>
  <div class="memberTrack" role="group" aria-label="${label}">${members}</div>
  <div class="pgGroup">${host ? botButton('pgBot') : ''}${inviteButton}</div>`
}

function seatStatus(p) {
  return !p.online
    ? t('Offline', 'Mất kết nối')
    : p.bot
      ? t('Bot', 'Bot')
      : p.id === S.host
        ? t('Party leader', 'Chủ phòng')
        : t('Online', 'Trực tuyến')
}
function botButton(cls = 'textLink') {
  const title = t('Add bots', 'Thêm bot')
  const full = S.players.length >= 20
  const label = full ? t('Bots', 'Bot') : title
  if (full && !S.players.some((p) => p.bot)) return ''
  const compact = cls === 'pgBot' ? '<span class="shortBots">' + t('Bots', 'Bot') + '</span>' : ''
  return button(
    'bots',
    icon('bot', 20) + '<span>' + label + '</span>' + compact,
    cls + ' botLink',
    '',
    tip(label),
  )
}
function addBotLabel(n) {
  return t(n === 1 ? 'Add 1 bot' : 'Add ' + n + ' bots', 'Thêm ' + n + ' bot')
}
function syncBotCount(delta = 0) {
  const field = $('#botCount')
  if (!field) return
  const n = Math.max(1, Math.min(field.options.length, Number(field.value) + delta))
  field.value = String(n)
  $('.botAmount [data-v="-1"]').disabled = n === 1
  $('.botAmount [data-v="1"]').disabled = n === field.options.length
  const action = $('.botAdjust [data-a="botCount"]')
  if (action.textContent === addBotLabel(n)) return
  action.textContent = addBotLabel(n)
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    field.animate(
      [
        { transform: 'translateY(' + (delta < 0 ? -4 : 4) + 'px)', opacity: 0.55 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 170, easing: 'ease-out' },
    )
}
function showBots() {
  const remaining = 20 - S.players.length
  const bots = S.players.filter((p) => p.bot).length
  const n = S.players.filter((p) => p.online).length
  const needed = gameMode() === 'hub' ? 5 : (gameUI()?.minimum?.(S.options) ?? oddMinimum(S.options))
  const amount = needed - n
  const fill = amount > 0 && amount <= remaining
  const amountPicker =
    remaining > 1
      ? `<div class="botAdjust">
    <div class="botAmount" role="group" aria-label="${t('Number of bots', 'Số bot')}">
      ${button('stepBot', icon('minus', 18), 'botStep', -1, 'disabled ' + tip(t('One fewer bot', 'Bớt một bot')))}
      <select id="botCount" aria-label="${t('Number of bots to add', 'Số bot muốn thêm')}">${Array.from({ length: remaining }, (_, i) => '<option value="' + (i + 1) + '">' + (i + 1) + '</option>').join('')}</select>
      ${button('stepBot', icon('plus', 18), 'botStep', 1, tip(t('One more bot', 'Tăng một bot')))}
    </div>
    ${button('botCount', addBotLabel(1), 'btn' + (!fill ? ' sun' : ''), '', 'aria-live="polite"')}
  </div>`
      : remaining && !fill
        ? button('addBots', icon('plus', 18) + addBotLabel(1), 'btn sun full', 1)
        : ''
  show(
    'bots',
    t('Party bots', 'Bot trong phòng'),
    `<div class="stack botSetup">
    <div class="botCast">${[33, 26, 38].map((i) => face(i, 52)).join('')}</div>
    <div class="botStats">${icon('users-round', 16)} ${n}/20 ${t('online', 'trực tuyến')}<i></i>${icon('bot', 17)} ${bots} ${t(bots === 1 ? 'bot' : 'bots', 'bot')}</div>
    <p class="small center">${remaining ? t('Bots take their own turns and stay with your party between games.', 'Bot tự chơi khi đến lượt và ở lại khi bạn đổi trò chơi.') : t('Your party is full. Remove bots to make room for friends.', 'Phòng đã đầy. Hãy xóa bot để có chỗ cho bạn bè.')}</p>
    ${fill ? button('addBots', icon('sparkles', 18) + t('Fill to ' + needed + ' players', 'Thêm cho đủ ' + needed + ' người'), 'btn sun full', amount) : ''}
    ${amountPicker}
    ${bots ? button('clearBots', icon('minus', 18) + t('Remove all bots', 'Xóa tất cả bot'), 'textLink') : ''}
    </div>`,
  )
  $('#botCount')?.addEventListener('change', () => syncBotCount())
}
function memberCard(p) {
  if (!p) return
  target = p.id
  const self = p.id === S.me
  const canEdit = S.phase === 'lobby' && (host || self)
  const actions = [
    canEdit
      ? button(
          self ? 'profile' : 'renameSeat',
          icon('pencil', 17) +
            (self
              ? t('Edit profile', 'Sửa hồ sơ')
              : t('Edit room nickname', 'Sửa biệt danh trong phòng')),
          'btn',
          p.id,
        )
      : '',
    !self && host && p.online && !p.bot
      ? button('transfer', icon('crown', 18) + t('Make host', 'Chuyển chủ phòng'), 'btn', p.id)
      : '',
    !self && host
      ? button(
          'kick',
          icon('user-round-x', 17) + t('Remove player', 'Mời ra khỏi phòng'),
          'btn removeSeat',
          p.id,
        )
      : '',
  ].join('')
  show(
    'manage',
    t('Player profile', 'Hồ sơ người chơi'),
    `<div class="memberCard stack">
    <div class="profileHero">${face(p.avatar, 86)}<strong>${esc(p.name)}</strong>
    <span class="row">${icon(p.bot ? 'bot' : p.id === S.host ? 'crown' : 'user-round', 17)}${seatStatus(p)} · ${p.score} ${t(p.score === 1 ? 'point' : 'points', 'điểm')}</span></div>
    ${actions}</div>`,
  )
}
function editRoomName(p) {
  if (!p || !host || p.id === S.me) return
  target = p.id
  show(
    'renameSeat',
    t('Room nickname', 'Biệt danh trong phòng'),
    `<div class="stack memberCard">
   <label class="row">${face(p.avatar, 46)}<input id="roomNickname" class="grow" aria-label="${t('Nickname', 'Biệt danh')}" maxlength="18" autocomplete="off" value="${esc(p.name)}"></label>
   <p class="small">${t('Only changes their name in this party.', 'Chỉ đổi tên của họ trong phòng này.')}</p>
   ${button('saveSeat', icon('check', 17) + t('Save nickname', 'Lưu biệt danh'), 'btn sun', p.id)}</div>`,
  )
  $('#roomNickname').select()
}

function partyChanges(prev) {
  if (!prev || prev.code !== S.code) return
  const joined = S.players.filter((p) => !prev.players.some((q) => p.id === q.id))
  const changed = S.players.filter((p) =>
    prev.players.some(
      (q) => p.id === q.id && (p.name !== q.name || p.avatar !== q.avatar || p.online !== q.online),
    ),
  )
  if (
    prev.phase === S.phase &&
    (S.phase === 'vote' || S.phase === 'ballot' || S.phase === 'reveal' || S.phase === 'discuss')
  ) {
    for (const p of S.players) {
      const q = prev.players.find((other) => other.id === p.id)
      if (q && ((p.ready && !q.ready) || (p.voted && !q.voted)))
        $('#portrait-' + CSS.escape(p.id))
          ?.closest('.person')
          ?.classList.add('isReady')
    }
  }
  const leader = prev.host !== S.host && player(S.host)
  for (const p of [...joined, ...changed, ...(leader ? [leader] : [])]) {
    const chip = $('.pgPerson[data-v="' + p.id + '"]')
    const row = $('#portrait-' + CSS.escape(p.id))?.closest('.person')
    for (const el of [chip, row]) el?.classList.add('seatArrived')
  }
  if (joined.length) {
    const track = $('.memberTrack')
    if (track)
      track.scrollTo({
        left: track.scrollWidth,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
  }
  const renamed = changed.find(
    (p) => p.id === S.me && p.roomAlias && prev.players.find((q) => q.id === p.id)?.name !== p.name,
  )
  const p = leader || joined[0] || renamed
  if (!p) return
  const msg = leader
    ? t(' is now host', ' là chủ phòng mới')
    : renamed
      ? t(' is your room nickname', ' là biệt danh mới của bạn')
      : t(' joined', ' đã vào phòng')
  $('.joinNotice')?.remove()
  const banner = document.createElement('div')
  banner.className = 'joinNotice'
  banner.setAttribute('role', 'status')
  banner.innerHTML =
    face(p.avatar, 32) +
    '<span>' +
    (joined.length > 1
      ? t(joined.length + ' bots joined', joined.length + ' bot đã vào phòng')
      : esc(p.name) + msg) +
    '</span>' +
    icon(leader ? 'crown' : p.bot ? 'bot' : 'user-round-plus', 17)
  document.body.append(banner)
  setTimeout(() => banner.remove(), 2300)
}

function partyLobby() {
  const key = [S.code, lang, host, browsingHub].join('/')
  if ($('#partyHub')?.dataset.key !== key) {
    main.innerHTML = `<div id="partyHub" data-key="${key}">
    <div class="pgBar invite"></div>
    ${window.partyShelf(!!lang, host && !browsingHub ? 'host' : 'guest')}</div>`
  }
  const selected = $('.memberTrack')?.scrollLeft || 0
  $('#partyHub .pgBar').innerHTML = partyStrip()
  if ($('.memberTrack')) $('.memberTrack').scrollLeft = selected
  if (modal === 'partyPlayers') {
    const scrolled = $('.people')?.scrollTop || 0
    $('.modalTitle h2').textContent = S.partyName || t('Your party', 'Nhóm của bạn')
    dialog.setAttribute('aria-label', $('.modalTitle h2').textContent)
    $('.partyNameAction')?.remove()
    $('#roster').outerHTML = partyNameActions() + roster()
    $('.people').scrollTop = scrolled
  }
}

function partyNameActions() {
  return host && S.phase === 'lobby' && gameMode() === 'hub'
    ? button(
        'renameParty',
        icon('pencil', 16) +
          t(
            S.partyName ? 'Edit party name' : 'Name your party',
            S.partyName ? 'Đổi tên phòng' : 'Đặt tên phòng',
          ),
        'textLink partyNameAction',
      )
    : ''
}
function partyAct(action, value) {
  if (!S) return false
  switch (action) {
    case 'gameGuide':
      if (Object.hasOwn(window.partyGames, value)) {
        show(
          'gameGuide',
          window.partyGames[value].name,
          window.partyGuide(value, !!lang) + button('close', t('Got it', 'Đã hiểu'), 'btn full sun'),
        )
      }
      return true
    case 'member':
      memberCard(player(value))
      return true
    case 'renameSeat':
      editRoomName(player(value))
      return true
    case 'saveSeat':
      doAction('renameSeat', { id: value, name: $('#roomNickname').value.trim() }, () => {
        if (modal === 'renameSeat') closeModal()
      })
      return true
    case 'bots':
      showBots()
      return true
    case 'stepBot':
      syncBotCount(Number(value))
      return true
    case 'botCount':
    case 'addBots':
      {
        const picker = $('.botSetup')
        if (!picker || picker.hasAttribute('aria-busy')) return true
        picker.setAttribute('aria-busy', 'true')
        doAction(
          'addBots',
          Number(action === 'botCount' ? $('#botCount').value : value),
          () => {
            if (picker.isConnected) closeModal()
          },
          () => picker.removeAttribute('aria-busy'),
        )
      }
      return true
    case 'clearBots':
      confirmAction(t('Remove all bots?', 'Xóa tất cả bot?'), 'removeBots', '', '')
      return true
    case 'partyHub':
      if (host && !isPlaying()) {
        doAction('switchGame', { from: gameMode(), mode: 'hub' })
      } else {
        closeModal()
        browsingHub = true
        revealed = false
        window.scrollTo(0, 0)
        render()
      }
      return true
    case 'returnGame':
      browsingHub = false
      render()
      return true
    case 'renameParty':
      show(
        'renameParty',
        t('Party name', 'Tên phòng'),
        `<div class="stack partyRename">
      <input id="partyRename" autocomplete="off" dir="auto" maxlength="32" aria-label="${t('Party name', 'Tên phòng')}" value="${esc(S.partyName)}" placeholder="${t('Party name (optional)', 'Tên phòng (không bắt buộc)')}">
      <p class="small">${t('Everyone in the room will see this name. Leave it blank to remove it.', 'Mọi người trong phòng đều thấy tên này. Để trống nếu muốn xóa tên.')}</p>
      ${button('saveParty', icon('check', 18) + t('Save', 'Lưu'), 'btn sun full')}</div>`,
      )
      $('#partyRename').focus()
      return true
    case 'saveParty':
      doAction('renameParty', $('#partyRename').value, () => {
        if (modal === 'renameParty') closeModal()
      })
      return true
    case 'partyPlayers':
      show(
        'partyPlayers',
        esc(S.partyName || t('Your party', 'Nhóm của bạn')),
        partyNameActions() + roster(),
      )
      return true
    case 'pickGame':
      if (!host || gameMode() !== 'hub' || !Object.hasOwn(window.partyGames, value)) return true
      doAction('switchGame', { from: 'hub', mode: value, defaults: readGameDefaults(value) })
      return true
    default:
      return false
  }
}

function tableTalk({ speaker, suspect, line }) {
  const from = player(speaker),
    to = player(suspect)
  if (!from || !to) return ''
  const name = esc(to.name)
  const message = {
    pass: t(name + ' passed. Playing it safe?', name + ' bỏ lượt. Sợ lộ à?'),
    clue: t(name + ', how does your clue fit?', name + ' ơi, gợi ý của bạn liên quan thế nào nhỉ?'),
    night: t('Who can vouch for ' + name + '?', 'Ai làm chứng cho ' + name + ' được không?'),
    watch: t('I’m keeping an eye on ' + name + '.', 'Mình đang để ý ' + name + '.'),
    vote: t(
      'I’m leaning toward ' + name + '. What do you think?',
      'Mình nghi ' + name + '. Mọi người thấy sao?',
    ),
  }[line]
  return (
    '<div class="botLine">' +
    face(from.avatar, 36) +
    '<div><b>' +
    esc(from.name) +
    ' ' +
    icon('bot', 15) +
    '</b><span>' +
    message +
    '</span></div></div>'
  )
}
