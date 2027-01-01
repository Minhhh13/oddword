// The home gallery and game rooms share one connection, including on a host change.
let browsingHub = false

function partyHeader() {
  const languageButton = button(
    'language',
    icon('globe', 17) + t('EN', 'VI'),
    'hubIcon',
    '',
    tip(t('Language', 'Ngôn ngữ')),
  )
  const logo = '<img width="38" height="38" src="/party/logo.png" alt="">Party Games'
  $('header').innerHTML =
    `${S ? '<div class="pgLogo">' + logo + '</div>' : '<a class="pgLogo" href="/">' + logo + '</a>'}
    <nav aria-label="${t('Party controls', 'Điều khiển phòng')}">
      ${languageButton}
      ${
        S
          ? `${button('chat', icon('message-circle', 19) + '<b id="unread" ' + (unread ? '' : 'hidden') + '>' + unread + '</b>', 'hubIcon', '', tip(t('Chat', 'Nhắn tin')))}
        ${!browsingHub ? button('profile', face(me.avatar, 33), 'hubIcon', me.id, tip(t('Edit profile', 'Sửa hồ sơ'))) : ''}
        ${button('leave', icon('log-out', 18), 'hubIcon', '', tip(t('Leave room', 'Rời phòng')))}`
          : ''
      }
    </nav>`
}

function partyEntry() {
  main.innerHTML = `<section class="pgEntry entry">
    <h2>${code ? t('Join the party', 'Vào phòng') : t('Create a room', 'Tạo phòng')}</h2>
    <label for="nick">${t('Your nickname', 'Biệt danh của bạn')}</label>
    <div class="row">${button('avatars', face(avatar, 50) + '<span class="edit">' + icon('pencil', 13) + '</span>', 'avatarEdit', '', tip(t('Change avatar', 'Đổi ảnh đại diện')))}
      <input id="nick" class="grow" value="${esc(nickname)}" autocomplete="nickname" maxlength="18" placeholder="${t('Enter your name', 'Nhập tên của bạn')}"></div>
    ${
      code
        ? `<label for="code">${t('Room code', 'Mã phòng')}</label>
      <input id="code" value="${esc(code)}" autocapitalize="characters" spellcheck="false" maxlength="5">
      ${button('join', t('Join room', 'Vào phòng') + icon('arrow-right'), 'pgPrimary')}`
        : button('create', icon('plus') + t('Create room', 'Tạo phòng'), 'pgPrimary')
    }
    <a href="/">${icon('chevron-left', 16)} Party Games</a>
  </section>`
}

function partyStrip() {
  const online = S.players.filter((p) => p.online)
  const label = t('Players', 'Người chơi') + ' · ' + online.length
  const list = online
    .slice(0, 3)
    .map((p) => face(p.avatar, 29))
    .join('')
  const count = online.length > 3 ? '+' + (online.length - 3) : ''
  const roomButton = button(
    'copy',
    S.code + icon('copy', 15),
    'pgCode',
    S.code,
    tip(t('Copy room code', 'Sao chép mã phòng') + ' ' + S.code),
  )
  const seats = button(
    'partyPlayers',
    '<span class="pgFaces">' + list + '</span>' + count + icon('chevron-down', 14),
    'pgMembers',
    '',
    tip(label),
  )
  const inviteButton = button('invite', icon('qr-code', 18) + t('Invite', 'Mời bạn'), 'pgPrimary')
  return browsingHub
    ? button(
        'returnGame',
        icon('arrow-left', 18) + t('Back to ', 'Quay lại ') + gameInfo().name,
        'pgPrimary',
      )
    : `<div class="pgGroup">${seats}${roomButton}</div>
    <span class="pgCue">${icon('crown', 17)} ${host ? t('Pick a game for everyone', 'Chọn trò chơi cho cả nhóm') : esc(player(S.host)?.name) + t(' is choosing a game', ' đang chọn trò chơi')}</span>
    ${inviteButton}`
}

function partyLobby() {
  const key = [S.code, lang, host, browsingHub].join('/')
  if ($('#partyHub')?.dataset.key !== key) {
    main.innerHTML = `<div id="partyHub" data-key="${key}">
    <div class="pgBar invite"></div>
    ${window.partyShelf(!!lang, host && !browsingHub ? 'host' : 'guest')}</div>`
  }
  $('#partyHub .pgBar').innerHTML = partyStrip()
  if (modal === 'partyPlayers') {
    const scrolled = $('.people')?.scrollTop || 0
    $('#roster').outerHTML = roster()
    $('.people').scrollTop = scrolled
  }
}

function partyAct(action, value) {
  if (!S) return false
  switch (action) {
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
    case 'partyPlayers':
      show('partyPlayers', t('Your party', 'Nhóm của bạn'), roster())
      return true
    case 'pickGame':
      if (!host || gameMode() !== 'hub' || !Object.hasOwn(window.partyGames, value)) return true
      doAction('switchGame', { from: 'hub', mode: value, defaults: readGameDefaults(value) })
      return true
    default:
      return false
  }
}
