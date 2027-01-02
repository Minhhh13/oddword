const table = window.passPlay.room
let localPlayer = null,
  localPhase = '',
  checked = new Set()
function addLocal() {
  const field = $('#localName')
  try {
    const p = table.join(field.value, table.players.length % portraits.length)
    p.socket = true
    renderShared()
    if ($('#localName')) {
      $('#localName').value = ''
      $('#localName').focus({ preventScroll: true })
    }
  } catch (e) {
    error(e.message)
  }
}
function sharedClick(a, v) {
  const p = table.player(localPlayer)
  switch (a) {
    case 'brand':
      rules()
      return true
    case 'addLocal':
      addLocal()
      return true
    case 'removeLocal':
      animateEvent('kick', table.player(v))
      table.remove(table.player(v))
      renderShared()
      return true
    case 'localShow':
      revealed = true
      renderShared()
      return true
    case 'nextCheck':
      checked.add(p.id)
      revealed = false
      renderShared()
      return true
    case 'localDiscuss':
      localAction('advance', 'discuss')
      return true
  }
  return false
}
function localAction(action, value) {
  try {
    const p = table.player(localPlayer)
    const isPower = Object.values(discussionActions).some((ability) => ability.action === action)
    const actor =
      isPower || ['ready', 'clue', 'vote', 'abstain', 'guess'].includes(action)
        ? p
        : table.player(table.host)
    const before = table.phase
    if (action === 'settings') table.settings(value)
    else table.act(actor, action, value)
    if (action !== 'settings' && !isPower) revealed = false
    renderShared()
    if (['abstain', 'vote'].includes(action) && S.phase === 'vote' && !S.runoff) animateEvent('ballot')
    if (action === 'revealRoles') showAwards()
    else if (before !== table.phase) window.scrollTo(0, 0)
  } catch (e) {
    error(e.message)
  }
}
function localLobby() {
  return `<div class="columns lobby">
 <section class="panel stack"><h2>${t('Pass & play', 'Chơi chung máy')}</h2>
 <p>${t('Gather 3–20 friends around one screen. Pass the device to view words and vote in private. Give clues out loud.', 'Chơi cùng 3–20 người trên một thiết bị. Chuyền máy để xem từ và bỏ phiếu kín. Nói gợi ý trực tiếp.')}</p>
 <div class="row"><input id="localName" maxlength="18" autocomplete="off" class="grow" placeholder="${t('Player name', 'Tên người chơi')}">${button('addLocal', icon('plus') + t('Add', 'Thêm'), 'btn sun')}</div>
 <div>${table.players.map((p) => `<div class="person row">${face(p.avatar, 34)}<b class="grow">${esc(p.name)}</b><span class="points">${p.score} ${icon('star', 15)}</span>${button('profile', icon('pencil', 16), 'close', p.id, tip(t('Edit profile', 'Sửa hồ sơ')))}${button('removeLocal', icon('x', 18), 'close', p.id, tip(t('Remove', 'Xóa')))}</div>`).join('')}</div>
 ${table.players.some((p) => p.score) ? button('clear', t('Reset scores', 'Xóa điểm'), 'textLink') : ''}
 ${location.protocol === 'https:' || location.protocol === 'http:' ? `<a class="onlineLink" href="/oddword">${t('Back to online play', 'Chơi trực tuyến')}</a>` : ''}
 </section>${settings()}</div>`
}
function localBoard() {
  const phase = S.phase
  if (phase === 'end') return results()
  if (phase === 'recap') return resultLine() + advance(t('Next round', 'Vòng tiếp theo'), 'btn sun')
  if (phase === 'clues')
    return `${turnTitle(me, false, S.deadline ? '<b id="clock"></b>' : '')}
 ${meetingTable()}
 ${spokenButton()}${discussionQuirks()}${button('skip', t('Pass', 'Bỏ lượt'), 'textLink')}`
  if (phase === 'discuss' && !localPlayer)
    return `<h2>${t('Discuss together', 'Cùng thảo luận')}</h2><p>${t('Who has a different word? Talk it over, then pass the device for a secret vote.', 'Ai có từ khác? Hãy thảo luận rồi chuyền máy để bỏ phiếu kín.')}</p>
 ${meetingTable()}${discussionQuirks()}
 ${button('localDiscuss', t('Begin voting', 'Bắt đầu bỏ phiếu'), 'btn sun')}${skipVoteButton()}`
  if (!revealed)
    return `<div class="center stack"><b>${phase === 'vote' ? (S.runoff ? t('Runoff', 'Bầu lại') : t('Secret ballot', 'Bỏ phiếu kín')) : phase === 'guess' ? t('Ghost’s guess', 'Bóng ma đoán') : phase === 'discuss' ? t('Private check', 'Kiểm tra riêng') : t('Secret word', 'Từ bí mật')}</b>
 ${face(me.avatar, 74)}<h2>${t('Pass to ', 'Chuyền cho ')}${esc(me.name)}</h2>
 <p>${t('Make sure only you can see the screen.', 'Đảm bảo chỉ mình bạn nhìn thấy màn hình.')}</p></div>
 ${button('localShow', t('I’m ', 'Tôi là ') + esc(me.name), 'btn sun full')}${phase === 'vote' ? skipVoteButton() : ''}`
  if (phase === 'reveal')
    return secret() + button('ready', t('Hide & pass', 'Ẩn và chuyền máy'), 'btn sun')
  if (phase === 'guess') return phaseView()
  const choices = (a) =>
    `<div class="voteGrid">${S.players
      .filter((p) => p.alive && p.id !== me.id && (!S.runoff || S.runoff.includes(p.id)))
      .map((p) => button(a, face(p.avatar, 28) + esc(p.name), 'choice', p.id))
      .join('')}</div>`
  if (phase === 'discuss')
    return (
      secret() +
      discussionPower(choices) +
      button('nextCheck', t('Hide & pass', 'Ẩn và chuyền máy'), 'btn sun')
    )
  return `<h3>${esc(me.name)} · ${t('Cast your vote', 'Bỏ phiếu')}</h3>${abstainButton()}${choices('vote')}`
}
function renderShared() {
  const prev = S
  const phase = table.phase
  const keepPosition = phase === localPhase
  const top = window.scrollY
  if (phase !== localPhase || table.turn !== prev?.turn) aimedAt = ''
  if (localPhase !== phase) {
    closeModal()
    localPhase = phase
    checked.clear()
    revealed = false
  }
  let p = table.players[0]
  if (phase === 'reveal') p = table.alive.find((q) => !q.ready)
  if (phase === 'clues') p = table.player(table.turn)
  if (phase === 'vote') p = table.alive.find((q) => !q.vote)
  if (phase === 'guess') p = table.player(table.out)
  if (phase === 'discuss')
    p = Object.keys(discussionActions).some((role) => table.options[role])
      ? table.alive.find((q) => !checked.has(q.id))
      : null
  localPlayer = p?.id
  S = table.view(p || table.players[0] || { id: table.host })
  me = player(localPlayer)
  host = true
  document.documentElement.dataset.mode = 'oddword'
  document.documentElement.lang = lang ? 'vi' : 'en'
  header()
  const carry = captureTable()
  const next = `<div class="room">${
    phase === 'lobby'
      ? localLobby()
      : `<div class="stack localBoard">
 <div class="roomBar between"><b>${t('Game ', 'Ván ') + S.game} ${S.round ? ' · ' + t('Round ', 'Vòng ') + S.round : ''}</b>${table.active ? button('reset', t('End game', 'Kết thúc ván'), 'navbtn') : ''}</div>
 <section class="panel stack board phase-${phase}">${localBoard()}</section>${S.rolesRevealed ? roster() : ''}${clueHistory()}</div>`
  }</div>`
  if (keepPosition) patchView(main, next)
  else main.innerHTML = next
  if (keepPosition && window.scrollY !== top) window.scrollTo(0, top)
  restoreTable(carry)
  tick()
  animateRound(prev)
}
setInterval(() => {
  if (table.timeout()) {
    beep(true)
    renderShared()
  }
}, 300)
