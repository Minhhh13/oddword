// One conversation follows the party between games. Quick chat is a shortcut
// into that conversation, so both paths use the same server permissions.
const canChat = () => S && !S.muted && (!isPlaying() || me.alive)
const quickLabel = () => t('Quick chat', 'Chat nhanh')
const chatText = (m) =>
  m.phrase && Object.hasOwn(quickPhrases, m.phrase) ? t(...quickPhrases[m.phrase]) : m.text

function chatControls(hub = false) {
  const cls = hub ? 'hubIcon' : 'navbtn'
  const quick = canChat()
    ? button('quickChat', icon('zap', 18) + `<span>${quickLabel()}</span>`, cls, '', tip(quickLabel()))
    : ''
  const full = button(
    'chat',
    icon('message-circle-text', 19) +
      `${hub ? '' : '<span>Chat</span>'}<b id="unread" ${unread ? '' : 'hidden'}>${unread}</b>`,
    cls,
    '',
    tip(t('Chat', 'Nhắn tin')),
  )
  return hub ? quick + full : `<div class="chatTools">${quick}${full}</div>`
}

function suggestions() {
  if (S.phase === 'lobby') return ['ready', 'wait', 'go', 'hello', 'nice', 'sorry']
  if (S.phase === 'end') return ['gg', 'again', 'nice', 'ready', 'wait', 'sorry']
  if (gameMode() === 'starfall-crew') return ['team', 'swap', 'agree', 'doubt', 'why', 'wait']
  if (S.phase === 'vote') return ['agree', 'skip', 'suspect', 'defend', 'why', 'wait']
  if (S.phase === 'clues') return ['nice', 'suspect', 'doubt', 'defend', 'why', 'wait']
  return ['agree', 'suspect', 'explain', 'defend', 'vote', 'wait']
}

function chatComposer() {
  if (!canChat())
    return `<p class="chatPaused">${icon('lock', 16)}${S.muted && me.alive ? t('Chat opens at daybreak.', 'Trời sáng sẽ mở chat.') : t('You can chat again after the game.', 'Bạn có thể chat khi ván kết thúc.')}</p>`
  const send = t('Send', 'Gửi')
  const message = t('Message', 'Tin nhắn')
  return `<div id="chatOptions">
    <div class="phraseGrid">${suggestions()
      .map((key) => button('phrase', esc(t(...quickPhrases[key])), '', key))
      .join('')}</div>
    <div class="chatEmoji">${['😂', '👀', '🤔', '🤫', '💀', '👏'].map((e) => button('react', e, '', e)).join('')}</div>
  </div>
  <div class="writeChat">
   ${button('chatMode', icon('zap', 19), '', '', tip(quickLabel()) + ' aria-controls="chatOptions" aria-pressed="false"')}
   <input id="msg" maxlength="240" dir="auto" autocomplete="off" enterkeyhint="send" aria-label="${message}" placeholder="${message}" value="${esc(chatDraft)}">
   ${button('sendChat', icon('send-horizontal', 19), '', '', tip(send))}
  </div>`
}

// Keep the input inside the visible viewport when the phone keyboard opens.
function sizeChat() {
  if (modal !== 'chat') return
  const vp = window.visualViewport
  const log = $('#messages')
  const pinned = log.scrollHeight - log.scrollTop - log.clientHeight < 15
  dialog.classList.toggle(
    'keyboardShort',
    (vp?.height || innerHeight) < 290 && !dialog.classList.contains('quickMode'),
  )
  dialog.style.setProperty('--chat-height', (vp?.height || innerHeight) + 'px')
  dialog.style.setProperty('--chat-top', (vp?.offsetTop || 0) + 'px')
  if (pinned) log.scrollTop = log.scrollHeight
}
function leaveChatView() {
  window.visualViewport?.removeEventListener('resize', sizeChat)
  window.visualViewport?.removeEventListener('scroll', sizeChat)
  dialog.classList.remove('quickMode', 'keyboardShort')
}
function setQuickMode(quick) {
  const toggle = $('.writeChat [data-a=chatMode]')
  if (!toggle) return
  if (quick) $('#msg').blur()
  dialog.classList.toggle('quickMode', quick)
  toggle.setAttribute('aria-pressed', String(quick))
  dialog.querySelector('h2').textContent = quick ? quickLabel() : t('Room chat', 'Chat trong phòng')
  dialog.setAttribute('aria-label', dialog.querySelector('h2').textContent)
  if (!quick) $('#msg').focus({ preventScroll: true })
  const log = $('#messages')
  log.scrollTop = log.scrollHeight
}
function showChat(quick = false) {
  if (!S || (quick && !canChat())) return
  clearChatAlerts()
  unread = 0
  if ($('#unread')) $('#unread').hidden = true
  show(
    'chat',
    t('Room chat', 'Chat trong phòng'),
    `<div id="messages" role="log" aria-relevant="additions"></div>${chatComposer()}`,
  )
  window.visualViewport?.addEventListener('resize', sizeChat)
  window.visualViewport?.addEventListener('scroll', sizeChat)
  sizeChat()
  setQuickMode(quick)
  $('#msg')?.addEventListener('focus', () => {
    if (dialog.classList.contains('quickMode')) setQuickMode(false)
  })
  messages()
}

function messages(append = false) {
  const box = $('#messages')
  if (!box) return
  const pinned =
    !append || box.scrollHeight - box.clientHeight - box.scrollTop < 30 || chat.at(-1)?.id === S.me
  const row = (m) => `<div class="chatLine ${m.id === S.me ? 'own' : ''}">
    ${face(m.avatar, 30)}
    <div><div class="chatMeta"><bdi>${esc(m.name)}</bdi><time>${new Date(m.at).toLocaleTimeString(lang ? 'vi' : 'en', { hour: '2-digit', minute: '2-digit' })}</time></div>
    <p dir="auto">${esc(chatText(m))}</p></div></div>`
  if (append && chat.length > 1 && box.firstElementChild?.classList.contains('chatLine')) {
    box.insertAdjacentHTML('beforeend', row(chat.at(-1)))
    while (box.childElementCount > chat.length) box.firstElementChild.remove()
  } else {
    box.innerHTML =
      chat.map(row).join('') ||
      `<div class="chatEmpty">${icon('messages-square', 27)}${t('Say hello to your friends!', 'Chào mọi người nào!')}</div>`
  }
  if (pinned) box.scrollTop = box.scrollHeight
}

function sendChat() {
  const input = $('#msg')
  if (!input || !canChat() || !input.value.trim()) return
  const text = input.value
  input.value = chatDraft = ''
  input.focus({ preventScroll: true })
  const room = S.code,
    game = S.game
  doAction('chat', text, null, null, () => {
    if (chatDraft || S?.code !== room || S.game !== game || !canChat()) return
    chatDraft = text
    if ($('#msg')) $('#msg').value = text
  })
}
function sendPhrase(key) {
  if (modal !== 'chat' || !canChat() || !Object.hasOwn(quickPhrases, key)) return
  const room = S.code
  closeModal()
  doAction('chat', { phrase: key }, () => {
    if (S?.code === room && !S.muted && !dialog.open) toast('✓ ' + t(...quickPhrases[key]), 1250)
  })
}

function clearChatAlerts() {
  $('#chatAlerts')?.replaceChildren()
}
function previewMessage(m) {
  const list = $('#chatAlerts')
  const bar = $('#partyHub .pgBar')
  if (bar) list.style.setProperty('--below-party', bar.getBoundingClientRect().bottom + 6 + 'px')
  const item = document.createElement('div')
  item.className = 'chatNotice'
  item.innerHTML =
    button(
      'chatPreview',
      face(m.avatar, 32) +
        `<span><bdi>${esc(m.name)}</bdi><span dir="auto">${esc(chatText(m))}</span></span>${icon('reply', 17)}`,
      '',
      '',
      'title="' + t('Open chat', 'Mở chat') + '"',
    ) + button('dismissChat', icon('x', 16), '', '', tip(t('Dismiss', 'Ẩn')))
  // Keep the most recent lines on screen without taking space from the board.
  while (list.childElementCount >= 2) list.firstElementChild.remove()
  list.append(item)
  setTimeout(() => {
    item.classList.add('leaving')
    setTimeout(() => item.remove(), 200)
  }, 5800)
}
function receiveChat(list, live = false) {
  unpackPhotos(list)
  chat = list
  if (!chat.length) {
    unread = 0
    clearChatAlerts()
  }
  if (modal === 'chat') messages(live)
  else if (live && S && !S.muted && list.length && list.at(-1).id !== S.me) {
    unread++
    if (!document.hidden) previewMessage(list.at(-1))
  }
  const badge = $('#unread')
  if (badge) {
    badge.hidden = !unread
    badge.textContent = unread
  }
}
