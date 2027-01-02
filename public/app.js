const $ = (s) => document.querySelector(s),
  main = $('main'),
  dialog = $('dialog')
const shared = window.passPlay
// The server resolves the game for new and legacy room links. A join always takes
// the authoritative room mode, even when the code was entered on a different game.
let currentMode = shared ? 'oddword' : document.documentElement.dataset.mode || 'oddword'
const gameMode = () => currentMode
const gameInfo = () =>
  gameMode() === 'hub'
    ? { name: 'Party Games' }
    : window.partyGames?.[gameMode()] || { name: 'Oddword', min: 3, words: true }
function gameUI() {
  if (shared) return null
  switch (gameMode()) {
    case 'double-trouble':
      return window.DoubleUI
    case 'midnight-manor':
    case 'werewolf':
      return window.NightUI
    case 'starfall-crew':
      return window.StarUI
    default:
      return null
  }
}
const gamePath = () => (gameMode() === 'hub' ? '/' : '/' + gameMode())
const recentKey = () => (gameMode() === 'oddword' ? 'lastRoom' : 'lastRoom.' + gameMode())
const partyOrigin = 'https://partygames.us.com'
const oldOrigin = 'https://oddword-party.onrender.com'
const inviteOrigins = [partyOrigin, 'https://www.partygames.us.com', oldOrigin]
const socket = shared ? null : io({ autoConnect: false })
const languages = ['English', 'Tiếng Việt']
let preferences = {}
try {
  preferences = window.localStorage
} catch {}
applyTheme(preferences.theme)
let lang = preferences.lang === 'vi' ? 1 : 0,
  sound = preferences.sound !== 'off',
  words = preferences.words || 'both'
let nickname = preferences.nickname || '',
  avatar =
    preferences.avatar === undefined
      ? Math.floor(Math.random() * 16)
      : preferences.avatar.startsWith('data:image/jpeg;base64,')
        ? preferences.avatar
        : Number(preferences.avatar)
let code = (new URLSearchParams(location.search).get('room') || '')
  .toUpperCase()
  .replace(/[^A-Z0-9]/g, '')
  .slice(0, 5)
let S = null,
  me,
  host,
  categories = [],
  chat = [],
  unread = 0,
  modal = '',
  revealed = false,
  pending = false,
  clock = 0,
  selected = [],
  target = '',
  chatDraft = '',
  timer,
  audio
let session = null
let restoringSeat = false
let createFromPortal = false
let partyDraft = ''
let namingParty = false
function rememberSeat(value) {
  const previous = session
  session = value
  try {
    if (value) sessionStorage.oddword = JSON.stringify({ ...value, mode: gameMode() })
    else sessionStorage.removeItem('oddword')
  } catch {}
  try {
    if (value) {
      // A switched party has only one current game, even after a tab reload.
      for (const key of ['hub', ...Object.keys(window.partyGames || {})]) {
        const recent = key === 'oddword' ? 'lastRoom' : 'lastRoom.' + key
        if (key !== gameMode() && preferences[recent] === value.code) preferences.removeItem(recent)
      }
      preferences['seat.' + value.code] = value.token
      preferences[recentKey()] = value.code
    } else if (previous && preferences['seat.' + previous.code] === previous.token) {
      preferences.removeItem('seat.' + previous.code)
      if (preferences[recentKey()] === previous.code) preferences.removeItem(recentKey())
    }
  } catch {}
}
if (!shared) {
  let saved
  // Only a submitted portal form can create a room. A copied link or refresh cannot.
  if (
    !code &&
    location.pathname === gamePath() &&
    new URLSearchParams(location.search).get('create') === '1'
  ) {
    history.replaceState(null, '', gamePath())
    try {
      const request = JSON.parse(sessionStorage.getItem('oddword.create'))
      sessionStorage.removeItem('oddword.create')
      if (request?.name && (request.mode || 'oddword') === gameMode()) {
        nickname = request.name
        avatar = request.avatar
        partyDraft = request.partyName || ''
        namingParty = !!partyDraft
        createFromPortal = true
      }
    } catch {}
  }
  try {
    saved = JSON.parse(sessionStorage.oddword || 'null')
  } catch {}
  const sameGame = (saved?.mode || 'oddword') === gameMode()
  const roomCode = code || (sameGame && saved?.code) || preferences[recentKey()]
  const token = preferences['seat.' + roomCode] || (saved?.code === roomCode && saved?.token)
  const scanning = !code && new URLSearchParams(location.search).get('scan') === '1'
  if (!scanning && !createFromPortal && roomCode && token) session = { code: roomCode, token }
}
const t = (en, vi) => (lang ? vi : en)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const icon = (name, size = 21, width = 2.4) =>
  `<svg width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="${shared ? '#icon-' : '/icons.svg#'}${name}"/></svg>`
const button = (a, html, cls = '', value = '', extra = '') =>
  `<button type="button" class="${cls}" data-a="${a}" data-v="${esc(value)}" ${extra}>${html}</button>`
const tip = (s) => `aria-label="${esc(s)}" title="${esc(s)}"`
const rays = `<svg class="rays" viewBox="0 0 24 30" fill="currentColor"><path d="M21 11 11 3l4-3 8 10ZM18 17 1 16l1-6 16 4ZM21 21 9 30l-3-5 14-6Z"/></svg>`
function face(n, size = 42) {
  if (typeof n === 'string' && n.startsWith('data:image/jpeg;base64,'))
    return `<img class="avatar photo" src="${esc(n)}" alt="" width="${size}" height="${size}">`
  const { sheet, position } = portraitSprite(n)
  return `<span aria-hidden="true" class="avatar" data-sheet="${sheet}" style="width:${size}px;height:${size}px;background-position:${position}"></span>`
}
const maskArt = () =>
  gameMode() !== 'oddword'
    ? icon(gameInfo().icon, 34)
    : `<img class="maskArt" src="${shared?.logo || 'mark.svg'}" alt="">`
function beep(high = false) {
  // Everyone hears the same phase cue. Individual night taps must stay silent.
  if (!sound || (!high && S?.muted)) return
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume()
    const o = audio.createOscillator(),
      g = audio.createGain(),
      now = audio.currentTime
    o.connect(g).connect(audio.destination)
    o.frequency.setValueAtTime(high ? 560 : 350, now)
    o.frequency.exponentialRampToValueAtTime(high ? 920 : 180, now + 0.09)
    g.gain.setValueAtTime(0.06, now)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16)
    o.start()
    o.stop(now + 0.17)
  } catch {}
}
function toast(text, duration = 3200) {
  const e = $('#toast')
  ;(dialog.open ? dialog : document.body).append(e)
  e.textContent = text
  clearTimeout(timer)
  timer = setTimeout(() => (e.textContent = ''), duration)
}
function error(id) {
  const custom = gameUI()?.error?.(id)
  if (custom) return toast(custom)
  const msg = {
    name: ['Enter your nickname.', 'Nhập biệt danh của bạn.'],
    taken: ['That name is taken. Try another.', 'Biệt danh đã được dùng. Hãy chọn tên khác.'],
    missing: ['Room not found. Check the code.', 'Không tìm thấy phòng. Hãy kiểm tra mã.'],
    expired: ['Your seat has expired. Join again.', 'Chỗ của bạn đã hết hạn. Hãy vào lại.'],
    full: ['Room full. Try another room.', 'Phòng đã đầy. Hãy thử phòng khác.'],
    few: [
      'You need ' + gameInfo().min + ' players to start.',
      'Cần ' + gameInfo().min + ' người để bắt đầu.',
    ],
    balance: ['Add players or reduce special roles.', 'Thêm người hoặc giảm vai đặc biệt.'],
    secret: ['Keep your secret word hidden!', 'Đừng tiết lộ từ bí mật!'],
    novote: ['Wait for at least one vote.', 'Chờ ít nhất một phiếu.'],
    slow: ['Slow down a little.', 'Chậm lại một chút nhé.'],
    empty: ['Type something first.', 'Hãy nhập nội dung.'],
    removed: ['The host removed you.', 'Chủ phòng đã mời bạn ra.'],
    replaced: ['Room opened in another tab.', 'Phòng đã mở ở tab khác.'],
    stale: ['The turn has changed. Check the new prompt.', 'Đã chuyển lượt. Hãy xem yêu cầu mới.'],
    invalid: ['This action is no longer available.', 'Thao tác không còn khả dụng.'],
    offline: ['Connection lost. Trying again…', 'Mất kết nối. Đang thử lại…'],
  }
  toast(t(...(msg[id] || msg.invalid)))
}
let headerKey
function header() {
  if (!shared && (gameMode() === 'hub' || browsingHub)) {
    headerKey = null
    return partyHeader()
  }
  const key = [gameMode(), lang, sound, !!S, host, S?.phase].join(':')
  if (key === headerKey) return
  headerKey = key
  const back = t('Back to Party Games', 'Quay lại Party Games')
  const hub =
    !shared || (location.protocol !== 'file:' && !isPlaying())
      ? `<a href="/" class="hubLink" ${!shared && S ? 'data-party="true"' : ''} ${tip(back)}>${icon('chevron-left', 17, 2.6)}
        ${shared ? '' : '<img src="/party/icon.png" alt="" width="23" height="23">'}
        <span class="hubLong">${back}</span><span class="hubShort">Party Games</span></a>`
      : ''
  patchView(
    $('header'),
    `<div class="gameHeading">${hub}<button class="brand" data-a="brand">${gameMode() === 'oddword' ? `<img src="${shared?.logo || 'mark.svg'}" alt="">Oddword` : icon(gameInfo().icon, 24) + `<span>${gameInfo().name}</span>`}</button></div>
 <nav aria-label="${t('Preferences and help', 'Tùy chọn và trợ giúp')}">${button('rules', icon('circle-question-mark', 17, 2.1) + `<span>${t('How to play', 'Cách chơi')}</span>`, 'navbtn help', '', tip(t('How to play', 'Cách chơi')))}
 ${button('language', icon('globe', 16, 2.1) + ' ' + t('EN', 'VI') + `<span class="chev">${icon('chevron-down', 11, 2.6)}</span>`, 'navbtn', '', tip(t('Language', 'Ngôn ngữ')))}
 ${button('themes', icon('palette', 17, 2.1), 'navbtn square', '', tip(t('Color theme', 'Màu giao diện')))}
 ${button('sound', icon(sound ? 'volume-2' : 'volume-x', 18, 2.1), 'navbtn square', '', `aria-pressed="${sound}" ` + tip(t(sound ? 'Mute' : 'Unmute', sound ? 'Tắt tiếng' : 'Bật tiếng')))}
 </nav>`,
  )
}
function home() {
  if (gameMode() === 'hub') return partyEntry()
  const name = t('Your nickname', 'Biệt danh'),
    rc = t('Room code', 'Mã phòng')
  const invited = !!code && new URLSearchParams(location.search).has('room')
  const title = invited
    ? t('Join your friends', 'Vào phòng cùng bạn')
    : t('Play with friends', 'Chơi cùng bạn bè')
  const join = `<div class="row join"><div class="control grow">${icon('hash', 21)}<input id="code" value="${esc(code)}" autocapitalize="characters" spellcheck="false" autocomplete="off" maxlength="5" aria-label="${rc}" placeholder="${rc}"></div>
 ${button('join', t('Join', 'Vào') + icon('door-open', 22, 2.6), 'btn ' + (invited ? 'sun' : 'plum'))}</div>`
  const create =
    partyField() +
    button(
      'create',
      icon('plus', 25, 3) + t('Create room', 'Tạo phòng'),
      invited ? 'btn full' : 'btn sun full create',
    )
  const letters = [...'ODDWORD'].map((c) => `<span>${c}</span>`).join('')
  const g = gameInfo()
  const cover =
    gameUI()?.cover(g) ??
    `<section class="hero">
 <h1 aria-label="Oddword"><span aria-hidden="true">${letters}</span></h1>
 <p>${t('Give a clue. Blend in.', 'Gợi ý thật khéo.')} <strong>${t('Find the spy.', 'Tìm ra gián điệp.')}</strong></p>
 <img class="crew" src="/crew.webp" alt="" width="1610" height="977" fetchpriority="high">
 <div class="facts"><span>${icon('users-round')}3–20 ${t('players', 'người')}</span><i></i><span>${icon('clock-3')}5–15 ${t('min', 'phút')}</span><i></i>${button('browse', icon('layers') + (categories.length || 104) + ' ' + t('categories', 'chủ đề'))}</div>
 </section>`
  main.innerHTML = `<div class="home"><div class="stage">${cover}
 <div class="folder"><section class="panel entry">
 ${gameMode() === 'werewolf' ? window.WolfUI.moons : ''}
 <h2 class="center">${rays}${title}${rays}</h2>
 <div class="identityLabel"><label for="nick" class="field">${name}</label>${partyFieldToggle()}</div>
 <div class="row identity">${button('avatars', face(avatar, 62) + `<span class="edit">${icon('pencil', 14, 2.8)}</span>`, 'avatarEdit', '', tip(t('Change avatar', 'Đổi ảnh đại diện')))}
 <div class="control grow"><input id="nick" value="${esc(nickname)}" autocomplete="nickname" maxlength="18" placeholder="${t('Enter your name', 'Nhập tên của bạn')}">
 ${button('random', icon('dices', 24), '', '', tip(t('Random name', 'Tên ngẫu nhiên')))}</div></div>
 ${invited ? join : create}
 <div class="divider">${t('OR', 'HOẶC')}</div>
 ${invited ? create : join}
 <div class="entryLinks">
 ${button('scanRoom', icon('scan-qr-code', 21) + t('Scan QR', 'Quét QR'), 'passLink')}
 ${gameMode() === 'oddword' ? `<a class="passLink" href="/pass.html">${icon('smartphone', 18)}${t('One device', 'Chơi chung máy')}</a>` : `<a class="passLink" href="/">${icon('gamepad-2', 19)}${t('All games', 'Các trò chơi')}</a>`}
 </div>
 </section></div>
 </div>
 </div>`
}
// Patch a detached view in place. Keep controls, images and running animations alive
// through the local tap, its acknowledgement and other players' updates.
function viewFragment(html) {
  const template = document.createElement('template')
  template.innerHTML = '<div>' + html + '</div>'
  return template.content.firstElementChild
}
function patchView(root, view) {
  const next = typeof view === 'string' ? viewFragment(view) : view
  morphdom(root, next, {
    childrenOnly: true,
    getNodeKey(node) {
      if (node.nodeType !== 1) return
      if (node.id) return node.id
      const data = node.dataset
      if (data.keep) return 'panel:' + data.keep
      if (data.set) return 'setting:' + data.set
      if (['toggle', 'member', 'aim'].includes(data.a)) return data.a + ':' + data.v
    },
    onBeforeElUpdated(current, updated) {
      if (current.isEqualNode(updated)) return false
      if (current.matches('input,textarea') && current.id === updated.id && current.id) {
        updated.value = current.value
      }
    },
  })
}
function render() {
  if (shared) return renderShared()
  document.documentElement.lang = lang ? 'vi' : 'en'
  const screen = browsingHub ? 'hub' : gameMode()
  const sameScreen = document.documentElement.dataset.mode === screen
  if (!sameScreen) {
    document.documentElement.dataset.mode = screen
    applyTheme(document.documentElement.dataset.theme)
    const favicon = $('link[rel=icon]')
    if (screen === 'hub') $('meta[name=theme-color]').content = '#101014'
    favicon.type = screen === 'oddword' ? 'image/svg+xml' : 'image/png'
    favicon.href =
      screen === 'hub'
        ? '/party/icon.png'
        : screen === 'oddword'
          ? '/mark.svg'
          : '/worlds/' + screen + '.png'
  }
  const samePhase = sameScreen && S && document.documentElement.dataset.phase === S.phase
  const top = window.scrollY
  document.documentElement.dataset.phase = S?.phase || 'home'
  document.title =
    gameInfo().name +
    ' • ' +
    (S
      ? [S.partyName, S.code].filter(Boolean).join(' • ')
      : gameMode() === 'oddword'
        ? t('Find the spy', 'Tìm gián điệp')
        : 'Party Games')
  header()
  if (!S) return home()
  if (screen === 'hub') return partyLobby()
  const openPanels = [...main.querySelectorAll('details[open]')]
    .map((el) => el.dataset.keep)
    .filter(Boolean)
  const scrollOffsets = new Map()
  if (samePhase) {
    for (const selector of [
      '.board',
      '#roundSide',
      '.people',
      '.board .sfPicker',
      '.board .nv-solo',
      '.board .dtReplay',
      '#roundSide .roster',
      '#roundSide .history',
      '#roundSide .dtLog',
      '.board .tableStage',
      '.board .nv-targets',
      '.board .nv-packList',
      '.board .nv-packRules > div',
      '.board .nv-private.opened',
      '.board .voteGrid',
      '.board .voteBars',
    ]) {
      const top = $(selector)?.scrollTop
      if (top) scrollOffsets.set(selector, top)
    }
  }
  const e = document.activeElement,
    focus = main.contains(e) && e.id ? { id: e.id, pos: e.selectionStart } : null
  const fields = [...main.querySelectorAll('input')].map((i) => [i.id, i.value])
  const carry = captureTable()
  const activeButton = e?.matches('main button[data-a]:focus-visible')
    ? [e.dataset.a, e.dataset.v]
    : null
  room(samePhase, openPanels)
  restoreTable(carry)
  if (activeButton && !e.isConnected)
    [...main.querySelectorAll('button:enabled')]
      .find((b) => b.dataset.a === activeButton[0] && b.dataset.v === activeButton[1])
      ?.focus({ preventScroll: true })
  for (const [selector, top] of scrollOffsets) {
    const panel = $(selector)
    if (panel) panel.scrollTop = top
  }
  for (const [id, value] of fields) if (id && $('#' + id)) $('#' + id).value = value
  if (focus && !e.isConnected && $('#' + focus.id)) {
    const el = $('#' + focus.id)
    el.focus({ preventScroll: true })
    if (focus.pos != null) el.setSelectionRange(focus.pos, focus.pos)
  }
  tick()
  // WebKit can jump to the bottom when an expanded settings group changes.
  // Correct that synchronously, without moving anyone on a later frame.
  if (samePhase && window.scrollY !== top) window.scrollTo(0, top)
}
function closeModal() {
  stopScanner()
  if (modal === 'chat') leaveChatView()
  modal = ''
  document.body.append($('#toast'))
  dialog.close()
  dialog.innerHTML = ''
}
function show(type, title, html) {
  stopScanner()
  modal = type
  document.body.append($('#toast'))
  dialog.dataset.view = type
  dialog.innerHTML = `<div class="modal panel"><div class="between modalTitle"><h2>${title}</h2>${button('close', icon('x'), 'close', '', tip(t('Close', 'Đóng')))}</div>${html}</div>`
  dialog.setAttribute('aria-label', dialog.querySelector('.modalTitle h2').textContent)
  if (!dialog.open) dialog.showModal()
  $('.modal').scrollTop = 0
}
const roleNames = {
  civil: ['Civilian', 'Dân thường'],
  spy: ['Spy', 'Gián điệp'],
  blank: ['Ghost', 'Bóng ma'],
  jester: ['Jester', 'Hề'],
  detective: ['Detective', 'Thám tử'],
  mayor: ['Mayor', 'Thị trưởng'],
  guardian: ['Guardian', 'Vệ sĩ'],
  saboteur: ['Saboteur', 'Kẻ phá rối'],
  oracle: ['Oracle', 'Tiên tri'],
  gambler: ['Gambler', 'Tay cược'],
}
const roleDesc = {
  civil: [
    'Vote out every spy. If your team outnumbers the surviving Ghost (Mr. White), you win immediately.',
    'Loại hết gián điệp. Nếu phe dân đông hơn Bóng ma (Mr. White) còn sống, phe dân thắng ngay.',
  ],
  spy: [
    'Get a similar word. Blend in and survive with the Ghost until your team reaches half.',
    'Nhận một từ tương tự. Trà trộn cùng Bóng ma đến khi phe bạn chiếm ít nhất một nửa.',
  ],
  blank: [
    'Mr. White gets no word. If voted out, guess the civilian word in either language to win alone. Close spellings and some synonyms count. If the last spy is out and civilians outnumber you, you lose without a guess.',
    'Mr. White không có từ. Nếu bị bầu loại, bạn có thể đoán từ của dân bằng tiếng Anh hoặc tiếng Việt để thắng một mình. Nếu gián điệp cuối cùng bị loại và phe dân đông hơn, bạn thua ngay và không được đoán.',
  ],
  jester: [
    'Get the civilian word. Trick everyone into voting you out to win alone.',
    'Nhận từ của dân. Dụ mọi người bỏ phiếu loại bạn để thắng một mình.',
  ],
  detective: [
    'A civilian who can privately check once per game if another player shares their word during discussion.',
    'Phe dân. Mỗi ván được bí mật kiểm tra một người có cùng từ hay không trong lúc thảo luận.',
  ],
  mayor: [
    'A civilian whose vote counts twice, including in a runoff.',
    'Phe dân. Phiếu bầu có giá trị gấp đôi, kể cả khi bỏ phiếu lại.',
  ],
  guardian: [
    'Once per game during discussion, shield another player. If they’re voted out this round, everyone stays in.',
    'Mỗi ván một lần, chọn người khác để bảo vệ khi thảo luận. Nếu người đó bị bầu loại trong vòng này, tất cả đều ở lại.',
  ],
  saboteur: [
    'You take one spy slot. Once per game during discussion, cancel another player’s ballot for the round, even a double vote.',
    'Bạn chiếm một suất gián điệp. Mỗi ván một lần, khi thảo luận, vô hiệu hóa phiếu của người khác trong vòng này, kể cả phiếu đôi.',
  ],
  oracle: [
    'You learn the name of one fellow civilian when the words are dealt. Keep them safe.',
    'Khi chia từ, bạn biết tên một đồng đội phe dân. Hãy bảo vệ họ.',
  ],
  gambler: [
    'Once per game during discussion, predict who will be voted out this round. Guess right and a shield saves you the next time you’re voted out.',
    'Mỗi ván một lần, khi thảo luận, dự đoán ai sẽ bị bầu loại trong vòng này. Đoán đúng, bạn nhận lá chắn cứu mình trong lần bị bầu loại tiếp theo.',
  ],
}
const roleName = (r) =>
  gameUI()?.roleName?.(r) ?? (roleNames[r] ? t(...roleNames[r]) : t('Spectator', 'Khán giả'))
const rolePortrait = {
  civil: 1,
  spy: 0,
  blank: 12,
  jester: 13,
  detective: 14,
  mayor: 15,
  guardian: 6,
  saboteur: 8,
  oracle: 10,
  gambler: 4,
}
const specialRoles = Object.keys(roleNames).filter((r) => !['civil', 'spy'].includes(r))
function roleTag(r) {
  const team = ['spy', 'saboteur', 'blank'].includes(r) ? 'spy' : r === 'jester' ? 'solo' : 'civil'
  const label =
    team === 'solo'
      ? t('Solo', 'Độc lập')
      : team === 'spy'
        ? t('Spy team', 'Phe gián điệp')
        : t('Civilian team', 'Phe dân')
  return `<span class="teamTag ${team}">${label}</span>`
}
const roleInfo = (r) =>
  `<div class="row role roleGuideItem">${face(rolePortrait[r], 46)}<div class="grow"><div class="roleTitle"><b>${roleName(r)}</b>${roleTag(r)}</div><p class="small">${t(...roleDesc[r])}</p></div></div>`
function rules() {
  if (gameUI()?.rules) return gameUI().rules(gameMode())
  show(
    'rules',
    t('How to play', 'Cách chơi'),
    `<div class="stack guide">
 ${shared ? '' : `<a class="btn center offlineLink" href="/pass.html" target="_blank" rel="noopener">${icon('users-round')}${t('Pass & play on one device', 'Chơi chung một thiết bị')}</a>`}
 ${[
   [
     t('Get your word', 'Nhận từ bí mật'),
     t(
       'Invite 3–20 players. Most get one word, like “coffee”. Spies get a close match, like “tea”. By default neither group knows which side they’re on.',
       'Chơi với 3–20 người. Đa số nhận cùng một từ, ví dụ “cà phê”. Gián điệp nhận từ gần nghĩa, như “trà”. Mặc định hai nhóm đều không biết mình thuộc phe nào.',
     ),
   ],
   [
     t('Give a clue', 'Đưa gợi ý'),
     t(
       'Take turns typing or saying one hint. Try “morning” or “hot”. Never say the word or its translation.',
       'Lần lượt nhập hoặc nói gợi ý, ví dụ “buổi sáng” hay “nóng”. Đừng nói từ bí mật hoặc bản dịch.',
     ),
   ],
   [
     t('Discuss and vote', 'Thảo luận và bỏ phiếu'),
     t(
       'Vote privately for a suspect or vote to skip. If Skip gets more votes than any one player, nobody is eliminated. A tie triggers a runoff. A second tie saves everyone.',
       'Bỏ phiếu kín để loại một người hoặc chọn “Không loại ai”. Nếu lựa chọn này được nhiều phiếu hơn từng người chơi, không ai bị loại. Nếu hòa thì bầu lại. Hòa lần nữa thì không ai bị loại.',
     ),
   ],
   [
     t('Win the game', 'Giành chiến thắng'),
     t(
       'Each winning teammate earns 1 point, even if voted out. Solo wins earn 3. The host can reveal everyone’s roles at the end or set them to appear automatically.',
       'Mỗi người phe thắng được 1 điểm, kể cả khi đã bị loại. Thắng một mình được 3 điểm. Chủ phòng có thể bật tự động hiện vai hoặc tự mở vai của mọi người khi hết ván.',
     ),
   ],
 ]
   .map(
     ([title, body], i) =>
       `<div class="row role"><b class="badgeIcon">${i + 1}</b><div><b>${title}</b><p class="small">${body}</p></div></div>`,
   )
   .join('')}
 <h3>${t('Classic roles', 'Vai cơ bản')}</h3>${roleInfo('civil')}${roleInfo('spy')}
 <h3>${t('Optional roles', 'Vai tùy chọn')}</h3>${specialRoles.map(roleInfo).join('')}
 ${button('close', t('Got it', 'Đã hiểu'), 'btn sun')}</div>`,
  )
}
function language() {
  show(
    'language',
    t('Language', 'Ngôn ngữ'),
    `<div class="stack"><b>${t('Interface', 'Giao diện')}</b>
 ${languages.map((l, i) => button('lang', `<span>${l}</span>` + (i === lang ? icon('check') : ''), 'choice ' + (i === lang ? 'on' : ''), i)).join('')}
 ${
   !gameInfo().words
     ? ''
     : `<b>${t('My secret words', 'Từ bí mật của tôi')}</b>
 ${[...languages, t('Both languages', 'Cả hai ngôn ngữ')]
   .map((l, i) => {
     const v = ['en', 'vi', 'both'][i]
     return button(
       'wordLang',
       `<span>${l}</span>` + (words === v ? icon('check') : ''),
       'choice ' + (words === v ? 'on' : ''),
       v,
     )
   })
   .join('')}`
 }
 <p class="small">${t('These settings only change what you see.', 'Các tùy chọn này chỉ thay đổi màn hình của bạn.')}</p></div>`,
  )
}

function openCategories(edit = false) {
  selected = [...(S?.options.cats || [])]
  show(
    edit ? 'cats' : 'browse',
    t('Word categories', 'Chủ đề từ vựng'),
    `<div class="stack">
 <div class="control">${icon('search')}<input id="search" autocomplete="off" placeholder="${t('Search in English or Vietnamese', 'Tìm bằng tiếng Anh hoặc Việt')}"></div>
 <div class="between"><b id="catcount" class="small"></b>${edit ? button('all', t('Reset', 'Đặt lại'), 'textLink') : ''}</div>
 <div class="cats"></div>
 ${edit ? button('apply', t('Save selection', 'Lưu lựa chọn'), 'btn sun full') : ''}</div>`,
  )
  listCategories()
}
const normalize = (s) => s.toLowerCase().normalize('NFD').replaceAll('đ', 'd').replace(/\p{M}/gu, '')
function listCategories() {
  const edit = modal === 'cats'
  const filter = normalize($('#search').value.trim())
  const count = selected.length || categories.length
  const groups = {
    food: t('Food & drinks', 'Ẩm thực'),
    life: t('Life & culture', 'Đời sống & văn hóa'),
    world: t('Our world', 'Thế giới quanh ta'),
  }
  $('#catcount').textContent =
    (edit && !selected.length
      ? t('Random from all', 'Ngẫu nhiên tất cả')
      : count + ' ' + t('categories', 'chủ đề')) +
    ' · ' +
    categories
      .filter((c) => !selected.length || selected.includes(c.id))
      .reduce((n, c) => n + c.count, 0) +
    ' ' +
    t('pairs', 'cặp từ')
  const choices =
    Object.entries(groups)
      .map(([group, title]) => {
        const items = categories.filter(
          (c) =>
            c.group === group &&
            (edit || !selected.length || selected.includes(c.id)) &&
            normalize(c.name.join(' ')).includes(filter),
        )
        if (!items.length) return ''
        return (
          `<div class="between catGroup"><h3>${title}</h3>${edit ? button('group', items.every((c) => selected.includes(c.id)) ? t('Deselect', 'Bỏ chọn') : t('Select group', 'Chọn nhóm'), 'textLink', group) : ''}</div>` +
          items
            .map((c) => {
              const on = selected.includes(c.id)
              const info = `<span class="grow">${esc(c.name[lang])}<small>${esc(c.name[1 - lang])}</small></span><small>${c.count}</small>`
              return edit
                ? button(
                    'cat',
                    `<span class="checkbox">${on ? icon('check', 15, 3) : ''}</span>` + info,
                    'cat ' + (on ? 'on' : ''),
                    c.id,
                    `aria-pressed="${on}"`,
                  )
                : `<div class="cat row">${info}</div>`
            })
            .join('')
        )
      })
      .join('') || `<p class="small">${t('No categories found.', 'Không tìm thấy chủ đề.')}</p>`
  patchView($('.cats'), choices)
}
const scanRequested = () =>
  !code && location.pathname === gamePath() && new URLSearchParams(location.search).get('scan') === '1'
let scanController
function stopScanner() {
  scanController?.abort()
  scanController = null
}
function openScanner() {
  show(
    'scanRoom',
    t('Scan room QR', 'Quét mã QR phòng'),
    `<div class="scanner stack">
    <div class="finder">
      ${icon('scan-qr-code', 60, 1.7)}
      <video playsinline muted id="scanVideo" aria-label="${t('Camera preview', 'Hình ảnh camera')}"></video>
    </div>
    <p class="center" id="scanStatus" role="status"></p>
    <input type="file" id="qrFile" hidden accept="image/*">
    ${button('scanFile', icon('image') + t('Choose a photo', 'Chọn ảnh'), 'btn plum full')}
    ${button('retryCamera', icon('camera', 18) + t('Try camera again', 'Mở lại camera'), 'textLink', '', 'hidden')}
    ${button('manualCode', t('Enter room code instead', 'Nhập mã phòng'), 'textLink')}
  </div>`,
  )
  $('#qrFile').onchange = (e) => {
    const file = e.target.files[0]
    if (file) readQR(file)
    e.target.value = ''
  }
  readQR()
}
// Treat the QR as a room code only. Never navigate to a scanned link.
function inviteCode(text) {
  let value = text.trim()
  if (value.length !== 5) {
    try {
      const url = new URL(value)
      if (
        (!['/', '/index.html'].includes(url.pathname) &&
          !Object.hasOwn(window.partyGames, url.pathname.slice(1).replace(/\/$/, ''))) ||
        url.username ||
        url.password
      )
        return null
      if (url.origin !== location.origin && !inviteOrigins.includes(url.origin)) return null
      value = url.searchParams.get('room') || ''
    } catch {
      return null
    }
  }
  return /^[A-HJ-NP-Z2-9]{5}$/i.test(value) ? value.toUpperCase() : null
}
async function readQR(file) {
  stopScanner()
  scanController = new AbortController()
  const { signal } = scanController
  const video = $('#scanVideo'),
    status = $('#scanStatus'),
    retry = $('[data-a=retryCamera]')
  const fallback = (message) => {
    $('.finder').hidden = true
    status.textContent = message
    retry.hidden = false
  }
  const onText = (text) => {
    if (signal.aborted) return false
    const room = inviteCode(text)
    if (!room) {
      const message = t(
        'Use a QR code from a Party Games room invite.',
        'Hãy quét mã QR từ lời mời vào phòng Party Games.',
      )
      if (file) fallback(message)
      else status.textContent = message
      return false
    }
    closeModal()
    code = room
    history.replaceState(null, '', '/?room=' + code)
    home()
    if (nickname.trim() || preferences['seat.' + code]) enter('join')
    else {
      $('#nick').focus()
      toast(t('Enter your nickname to join ' + code + '.', 'Nhập biệt danh để vào phòng ' + code + '.'))
    }
    return true
  }
  $('.finder').hidden = !!file
  retry.hidden = true
  status.textContent = file
    ? t('Reading photo…', 'Đang đọc ảnh…')
    : t(
        'Ask your friend to tap Invite, then scan the QR code.',
        'Hướng camera vào mã QR trên màn hình Mời bạn.',
      )
  try {
    const { scanRoomQR } = await import('/scanner.js')
    await scanRoomQR(file || video, onText, signal)
  } catch (error) {
    if (signal.aborted) return
    if (file)
      fallback(t('No QR code found. Try a clearer photo.', 'Không tìm thấy mã QR. Hãy chọn ảnh rõ hơn.'))
    else if (error.name === 'NotAllowedError')
      fallback(
        t(
          'Allow camera access or choose a photo of the QR code.',
          'Cho phép dùng camera hoặc chọn ảnh có mã QR.',
        ),
      )
    else
      fallback(
        t(
          'Camera unavailable. Choose a photo of the QR code.',
          'Không mở được camera. Hãy chọn ảnh có mã QR.',
        ),
      )
  }
}
function invite() {
  const url = location.origin + '/?room=' + S.code
  show(
    'invite',
    t('Invite friends', 'Mời bạn bè'),
    `<div class="inviteBody">
 <img class="qr" alt="${t('Scan to join the party', 'Quét để vào phòng')}" src="/invite.svg?code=${S.code}">
 <div class="inviteDetails">
 ${S.partyName ? '<bdi class="inviteName">' + esc(S.partyName) + '</bdi>' : ''}
 ${button('copy', S.code + icon('copy', 18), 'codeText', S.code, tip(t('Copy room code', 'Sao chép mã phòng') + ' · ' + S.code))}
 <div class="inviteActions">
 ${button('copy', icon('link', 18) + t('Copy link', 'Chép link'), 'btn sun', url)}
 ${navigator.share ? button('share', icon('send', 17) + t('Share', 'Chia sẻ'), 'btn', url) : ''}</div>
 </div></div>`,
  )
}
const player = (id) => S.players.find((p) => p.id === id)
const isPlaying = () => S && !['lobby', 'end'].includes(S.phase)
function roster() {
  const shown = S.rolesRevealed
  const players = shown ? [...S.players].sort((a, b) => (b.points || 0) - (a.points || 0)) : S.players
  const showScores = shown || (S.phase !== 'end' && players.some((p) => p.score))
  const heading = shown
    ? icon('venetian-mask') + t('Roles & scores', 'Vai trò và điểm')
    : icon('users-round') +
      t('Players', 'Người chơi') +
      `<small class="capacity">${players.filter((p) => p.online).length}/20</small>`
  return `<section id="roster" class="panel stack roster">
 <div class="between"><h3 class="row" aria-live="polite">${heading}</h3>
 ${host && S.phase === 'lobby' && S.players.some((p) => p.score) ? button('clear', t('Reset scores', 'Xóa điểm'), 'textLink') : ''}</div>
 <div class="people">${players
   .map((p) => {
     const inactive = !p.online || (isPlaying() && !p.alive)
     const status = !p.online
       ? t('Offline', 'Mất kết nối')
       : p.watch
         ? t('Watching', 'Đang xem')
         : isPlaying() && !p.alive
           ? t('Out', 'Bị loại')
           : S.turn === p.id
             ? t('Giving a clue', 'Đang gợi ý')
             : S.phase === 'vote' && p.voted
               ? icon('check', 15) + t('Voted', 'Đã bầu')
               : p.ready && isPlaying()
                 ? t('Ready', 'Sẵn sàng')
                 : ''
     const role = shown && p.role ? `<small class="award ${p.role}">${roleName(p.role)}</small>` : ''
     const online = !shared && p.online && !inactive
     return `<div class="person row ${inactive ? 'inactive' : ''} ${S.turn === p.id ? 'highlight' : ''}">
 <span class="portrait" id="portrait-${esc(p.id)}">${!shared && S.phase === 'lobby' ? button('member', face(p.avatar, 42), 'portraitLink', p.id, tip(t('View profile', 'Xem hồ sơ') + ' · ' + p.name)) : face(p.avatar, 42)}${online ? `<span class="presence" role="img" ${tip(t('Online', 'Trực tuyến'))}></span>` : ''}</span>
 <div class="grow"><div class="name">${esc(p.name)} ${p.bot ? '<small class="botBadge">' + icon('bot', 14) + ' Bot</small>' : ''}${!shared && p.id === S.me ? `<small>${t('(you)', '(bạn)')}</small>` : ''}${!shared && p.id === S.host ? icon('crown', 17) : ''}</div>${role}${status ? ` <small class="roundStatus">${status}</small>` : ''}</div>
 ${p.points ? `<b class="gain">+${p.points}</b>` : ''}
 ${showScores ? `<span class="points">${icon('star', 15)} ${p.score}</span>` : ''}
 ${!shared && S.phase === 'lobby' && p.id === S.me ? button('profile', icon('pencil', 16) + t('Edit', 'Sửa'), 'textLink profileBtn', p.id, tip(t('Edit profile', 'Sửa hồ sơ'))) : ''}
 ${!shared && host && p.id !== S.me ? button('manage', icon('ellipsis-vertical', 19), 'dots', p.id, tip(t('Manage', 'Quản lý') + ' ' + p.name)) : ''}</div>`
   })
   .join('')}</div>
 ${!shared && host && gameMode() === 'hub' ? botButton() : ''}
 </section>`
}
const settingLabels = {
  spies: ['Spies', 'Gián điệp'],
  timer: ['Clue timer', 'Thời gian gợi ý'],
  aware: ['Show team on deal', 'Cho biết phe khi chia từ'],
  reveal: ['Reveal eliminated roles', 'Hiện vai người bị loại'],
  autoReveal: ['Auto-reveal roles at game end', 'Tự động hiện vai khi hết ván'],
}
const defaultsKey = (mode = gameMode()) => mode + '.gameDefaults.v1'
function readGameDefaults(mode = gameMode()) {
  try {
    const saved = preferences.getItem(defaultsKey(mode))
    if (saved && saved.length < 2048) return JSON.parse(saved)
  } catch {}
  return null
}
function defaultControls() {
  const saved = readGameDefaults()
  const matches =
    saved &&
    Object.keys(S.options).every(
      (key) => JSON.stringify(saved[key] ?? false) === JSON.stringify(S.options[key]),
    )
  const save = matches
    ? `<span class="row">${icon('bookmark-check', 18)}${t('Saved as default', 'Đã lưu mặc định')}</span>`
    : button('saveDefaults', icon('bookmark', 17) + t('Save as default', 'Lưu làm mặc định'), 'textLink')
  const clear = saved
    ? button(
        'clearDefaults',
        t('Clear', 'Xóa'),
        'textLink',
        '',
        tip(t('Clear saved defaults', 'Xóa cài đặt mặc định đã lưu')),
      )
    : ''
  return (shared ? '' : mixButton()) + save + clear
}
function updateDefaultControls() {
  const row = $('.defaultControls')
  if (row) patchView(row, defaultControls())
}
window.addEventListener('storage', (event) => {
  if (event.key === defaultsKey() || event.key === null) updateDefaultControls()
})
function storeGameDefaults(clear) {
  if (!host || S?.phase !== 'lobby') return
  try {
    if (clear) preferences.removeItem(defaultsKey())
    else preferences.setItem(defaultsKey(), JSON.stringify(S.options))
  } catch {
    return toast(t('This browser blocked saving settings.', 'Trình duyệt không cho phép lưu cài đặt.'))
  }
  updateDefaultControls()
  toast(
    clear
      ? t(
          'Defaults cleared. This room stays the same.',
          'Đã xóa mặc định. Phòng này vẫn giữ cài đặt cũ.',
        )
      : t('Saved for new games in this browser.', 'Đã lưu cho các phòng mới trên trình duyệt này.'),
  )
}
function oddMinimum(o) {
  const slots = specialRoles.filter((r) => r !== 'saboteur' && o[r]).length
  // The automatic spy count can increase as new players fill the room.
  let minimum = 3
  for (; minimum <= 20; minimum++) {
    const count = o.spies || Math.max(1, Math.floor(minimum / 4))
    if (count + slots <= minimum && (count + Number(o.blank)) * 2 < minimum) break
  }

  return minimum
}
function settings() {
  const custom = gameUI()?.settings?.()
  if (custom != null) return custom
  const o = S.options,
    n = S.players.filter((p) => p.online).length,
    autoSpies = Math.max(1, Math.floor(n / 4)),
    spy = o.spies || autoSpies
  const minimum = oddMinimum(o)
  const block = n < minimum
  const select = (key, values) =>
    `<label class="grow">${t(...settingLabels[key])}<span class="selectWrap">${icon('chevron-down', 18)}<select class="full" data-set="${key}" ${!host ? 'disabled' : ''}>${values.map((v) => `<option value="${v}" ${v === o[key] ? 'selected' : ''}>${v ? v + (key === 'timer' ? t(' sec', ' giây') : '') : key === 'timer' ? t('Off', 'Tắt') : t('Auto', 'Tự động') + ' (' + autoSpies + ')'}</option>`).join('')}</select></span></label>`
  const toggle = (key) =>
    button(
      'toggle',
      `<span class="grow">${t(...settingLabels[key])}</span><span class="switch"></span>`,
      'toggle',
      key,
      `id="toggle-${key}" role="switch" aria-checked="${o[key]}"`,
    )
  const mode =
    o.aware || o.reveal
      ? t('Custom', 'Tùy chỉnh')
      : o.autoReveal
        ? t('Auto at end', 'Tự động cuối ván')
        : t('Manual', 'Thủ công')
  const revealOptions = `<details class="revealOptions" ${$('.revealOptions')?.open ? 'open' : ''}>
 <summary>${icon('eye', 19)}<span class="grow">${t('Role reveals', 'Hiện vai trò')}</span><small>${mode}</small>${icon('chevron-down', 17)}</summary>
 <div class="switches">${['aware', 'reveal', 'autoReveal']
   .map((key) =>
     host
       ? toggle(key)
       : `<div class="between small"><span>${t(...settingLabels[key])}</span><b>${o[key] ? t('On', 'Bật') : t('Off', 'Tắt')}</b></div>`,
   )
   .join('')}</div>
 </details>`
  const cats =
    o.cats.length === 1
      ? categories[o.cats[0]]?.name[lang]
      : o.cats.length
        ? o.cats.length + t(' selected', ' đã chọn')
        : t('All categories', 'Tất cả chủ đề') + ' (' + categories.length + ')'
  const categoryButton =
    o.hideCategories && !host
      ? `<div class="row concealed">${icon('eye-off', 18)}${t('Categories hidden', 'Đã ẩn chủ đề')}</div>`
      : button(
          host ? 'cats' : 'browse',
          icon('layers') +
            `<span>${o.hideCategories ? t('Categories hidden', 'Đã ẩn chủ đề') : esc(cats)}</span>` +
            icon(host ? 'list-filter' : 'search'),
          'choice on',
        )
  if (!host)
    return `<section class="panel stack settings guest">
 <h3 class="row">${icon('settings-2')}${t('Game settings', 'Cài đặt ván chơi')}</h3>
 ${categoryButton}
 <div class="between"><b class="row">${icon('venetian-mask')}${spy} ${spy === 1 ? t('spy', 'gián điệp') : t('spies', 'gián điệp')}</b><b class="row">${icon('timer')}${o.timer ? o.timer + t(' sec', ' giây') : t('No timer', 'Không giới hạn')}</b></div>
 <div class="actions">${specialRoles
   .filter((r) => o[r])
   .map((r) => `<span class="row guestRole">${face(rolePortrait[r], 29)} ${roleName(r)}</span>`)
   .join('')}
 ${button('roles', icon('circle-question-mark', 17) + t('Role guide', 'Xem vai trò'), 'textLink')}</div>
 ${revealOptions}
 </section>`
  return `<section class="panel settings stack">
 <h2 class="row">${icon('settings-2', 25)}${t('Game settings', 'Cài đặt ván chơi')}</h2>
 <div class="row deckChoice">${categoryButton}${button('toggle', icon(o.hideCategories ? 'eye-off' : 'eye', 20), 'visibilityBtn', 'hideCategories', `aria-pressed="${o.hideCategories}" ` + tip(o.hideCategories ? t('Show categories', 'Hiện chủ đề') : t('Hide categories', 'Ẩn chủ đề')))}</div>
 <div class="row">${select('spies', [0, 1, 2, 3, 4, 5, 6])}${select('timer', [0, 20, 40, 60, 90, 120])}</div>
 <div class="between roleHeading"><b>${t('Special roles', 'Vai đặc biệt')}</b>${button('roles', icon('circle-question-mark', 16) + t('Role guide', 'Xem vai trò'), 'textLink')}</div>
 <div class="roleGrid">${specialRoles.map((r) => button('toggle', face(rolePortrait[r], 42) + `<span>${roleName(r)}</span>${o[r] ? `<span class="checkbox">${icon('check', 13, 3.5)}</span>` : ''}`, 'roleOption ' + (o[r] ? 'on' : ''), r, `aria-pressed="${o[r]}" ${!host ? 'disabled' : ''}`)).join('')}</div>
 ${revealOptions}
 ${block && minimum > 3 ? `<p class="small center">${t('These roles need at least ' + minimum + ' players.', 'Cần ít nhất ' + minimum + ' người cho các vai này.')}</p>` : ''}
 <div class="stack starter">${button('start', block ? icon('users-round', 19) + t('Waiting for ' + (minimum - n) + ' more player' + (minimum - n === 1 ? '' : 's'), 'Cần thêm ' + (minimum - n) + ' người chơi') : icon('play') + t('Start game', 'Bắt đầu'), 'btn sun full', '', block ? 'disabled' : '')}</div>
 <div class="defaultControls" aria-live="polite">${defaultControls()}</div>
  </section>`
}
function switchControl() {
  if (!host || shared) return ''
  return button(
    'switcher',
    icon('shuffle', 19) + t('Switch game', 'Đổi trò chơi') + icon('chevron-right', 17),
    'switchGame',
  )
}

function partyPicker() {
  if (!host || isPlaying()) return
  const options = Object.entries(window.partyGames)
    .map(([id, g]) => {
      const here = gameMode() === id
      return button(
        'switchGame',
        `<img src="/party/${id === 'oddword' ? 'hero' : id}.webp" alt="">
      <span><strong>${g.name}</strong>
      <small>${g.min}–20 ${t('players', 'người')} · ${g.time} ${t('min', 'phút')}</small></span>` +
          icon(here ? 'circle-check' : 'arrow-right', 20),
        'partyTitle',
        id,
        here ? 'disabled aria-current="true"' : '',
      )
    })
    .join('')
  show(
    'switcher',
    t('Switch game', 'Đổi trò chơi'),
    `
    <p class="partyExplain">${t('Choose a game to bring everyone along. Your room code, chat and scores stay the same.', 'Chọn trò chơi cho cả nhóm. Mã phòng, tin nhắn và điểm số vẫn giữ nguyên.')}</p>
    <div class="partyChoices">${options}</div>`,
  )
}

let viewingLog = false
function roundTools() {
  const end = S.phase === 'end'
  const label = end
    ? t('Choose the next game', 'Chọn trò chơi tiếp theo')
    : t('End game', 'Kết thúc ván')
  const hostAction = host
    ? button(
        end ? 'partyHub' : 'reset',
        icon(end ? 'gamepad-2' : 'rotate-ccw', 18) + '<span>' + label + '</span>',
        'navbtn roundHost',
        '',
        tip(label),
      )
    : ''
  const logLabel = t('Players and history', 'Người chơi và lịch sử')
  return (
    hostAction +
    button(
      'invite',
      S.code + icon('qr-code', 18),
      'codeSmall',
      '',
      tip(t('Invite friends', 'Mời bạn bè') + ' · ' + S.code),
    ) +
    button(
      'roundLog',
      icon(viewingLog ? 'x' : 'users-round', 19) + '<span>' + t('Players', 'Người chơi') + '</span>',
      'navbtn roundLog',
      '',
      tip(viewingLog ? t('Back to game', 'Trở lại ván') : logLabel) +
        ' aria-controls="roundSide" aria-pressed="' +
        viewingLog +
        '"',
    )
  )
}
function displayLog(open) {
  const stage = $('.columns.game')
  if (!stage) return
  viewingLog = open
  const control = $('.roundLog')
  const caption = open
    ? t('Back to game', 'Trở lại ván')
    : t('Players and history', 'Người chơi và lịch sử')
  stage.classList.toggle('showLog', open)
  control.setAttribute('aria-pressed', String(open))
  control.title = caption
  control.setAttribute('aria-label', caption)
  control.querySelector('svg').outerHTML = icon(open ? 'x' : 'users-round', 19)
  control.querySelector('span').textContent = open ? t('Back', 'Quay lại') : t('Players', 'Người chơi')
  const replay = $('[data-a=again]')
  if (replay && open) $('#roundSide').append(replay)
  else if (replay?.parentElement.id === 'roundSide') ($('.resultActions') || $('.board')).append(replay)
}
function room(samePhase, openPanels) {
  const view = viewFragment(`<div class="room">
 <div class="roomBar between">
 ${button('leave', icon('log-out', 18) + `<span>${t('Leave', 'Rời phòng')}</span>`, 'leave navbtn', '', tip(t('Leave', 'Rời phòng')))}
 ${S.phase === 'lobby' ? `<h2${S.partyName ? ' class="namedParty" dir="auto"' : ''}>${esc(S.partyName || t('Lobby', 'Phòng chờ'))}</h2>` : roundTools()}
 ${chatControls()}
 </div>
 ${
   S.phase === 'lobby'
     ? `<div class="columns lobby ${host ? 'hosting' : 'visiting'}"><div class="stack sidebar">${gameUI()?.lobbyCover(gameInfo()) ?? ''}<section class="panel between invite">
 <div><b>${t('Room code', 'Mã phòng')}</b>${button('copy', S.code + icon('copy', 20), 'codeText', S.code, tip(t('Copy code', 'Sao chép mã')))}</div>
 ${button('invite', icon('qr-code') + t('Invite', 'Mời bạn'), 'btn plum')}</section>
 ${!shared && host ? `<div class="lobbyTools">${switchControl()}${botButton('switchGame quickBots')}</div>` : ''}
 ${host ? '' : `<p class="waitMessage center">${icon('clock-3', 18)}${t('Waiting for the host to start…', 'Đang chờ chủ phòng bắt đầu…')}</p>`}
 ${roster()}</div>${settings()}</div>`
     : `<div class="columns game"><div class="stack stageMain"><section class="panel stack board phase-${S.phase}">${board()}</section></div><aside id="roundSide" class="stack sidebar">${roster()}${clueHistory()}</aside></div>`
 }
 </div>`)
  const find = (selector) => view.querySelector(selector)
  for (const panel of view.querySelectorAll('details[data-keep]')) {
    if (openPanels.includes(panel.dataset.keep)) panel.open = true
  }
  if (S.phase !== 'lobby') {
    const signals = find('.board .dtLog')
    if (signals) find('#roundSide').append(signals)
    // Host shortcuts belong with the room controls when a sidebar is available.
    const tools = find('.board > .voteTools:has(button)')
    if (tools && !compactStage.matches) {
      find('#roundSide .roster').insertAdjacentHTML(
        'afterend',
        '<section class="hostDesk"><h3>' +
          icon('crown', 18) +
          t('Host controls', 'Chủ phòng') +
          '</h3></section>',
      )
      find('.hostDesk').append(tools)
    }
    const peek = find('.board:is(.phase-recap,.phase-vote,.phase-guess) .secret.opened')
    if (peek && ['oddword', 'double-trouble'].includes(gameMode())) {
      for (const child of find('.board').children) if (!child.contains(peek)) child.inert = true
    }
  }
  if (S.opinion && S.phase === 'discuss')
    find('.discussActions')?.insertAdjacentHTML('beforebegin', tableTalk(S.opinion))
  if (samePhase) patchView(main, view)
  else main.replaceChildren(...view.childNodes)
  if (viewingLog && S.phase !== 'lobby') displayLog(true)
}
function pair(w) {
  if (!w) return t('No word', 'Không có từ')
  return words === 'both'
    ? `${esc(w[lang])}<span class="translation">${esc(w[1 - lang])}</span>`
    : esc(w[words === 'vi' ? 1 : 0])
}
function shieldStatus(power) {
  return power.shield ? t('Shield ready', 'Có lá chắn') : t('Shield used', 'Đã dùng lá chắn')
}
function secret() {
  const custom = gameUI()?.secret?.()
  if (custom != null) return custom
  const r = S.secret.role,
    dealing = S.phase === 'reveal'
  const hiddenGraphic = dealing
    ? `<span class="deck" aria-hidden="true"><span>${maskArt()}</span><svg class="oddLens" viewBox="0 0 84 86" aria-hidden="true">
        <path d="M49 52L75 78" stroke="#160e28" stroke-width="16" stroke-linecap="round"/>
        <path d="M49 52L75 78" stroke="#ffb331" stroke-width="8" stroke-linecap="round"/>
        <circle cx="33" cy="33" r="26" stroke="#160e28" stroke-width="10" fill="#b7f8ff2b"/>
        <circle cx="33" cy="33" r="26" stroke="#ffe883" stroke-width="4" fill="none"/>
        <path d="M15 31q2-12 14-15" stroke="white" stroke-width="4" stroke-linecap="round" fill="none"/>
      </svg></span>`
    : ''
  const revealLabel = revealed
    ? t('Hide word', 'Ẩn từ')
    : ['clues', 'discuss'].includes(S.phase) && !shared
      ? t('My word', 'Từ của tôi')
      : t('Reveal my word', 'Xem từ bí mật')
  const content = revealed
    ? `<div class="center stack">
 <small class="secretRole row">${r ? face(rolePortrait[r], 34) + roleName(r) + roleTag(r) : t('Your word', 'Từ của bạn')}</small><h2>${pair(S.secret.word)}</h2>
 ${r === 'oracle' ? `<b class="roleStatus">${icon('user-round-check', 19)}${S.secret.ally ? t('Your ally · ', 'Đồng đội · ') + esc(S.secret.ally) : t('No other civilians', 'Không còn dân thường khác')}</b>` : ''}
 ${r === 'gambler' && S.secret.power?.correct ? `<b class="roleStatus">${icon('shield-check', 19)}${shieldStatus(S.secret.power)}</b>` : r ? `<p>${t(...roleDesc[r])}</p>` : ''}</div>`
    : ''
  return `<div class="secret stack ${dealing ? 'deal' : ''} ${revealed ? 'opened' : ''}">
 ${content}${button('reveal', (!revealed ? hiddenGraphic : '') + `<span class="row">${icon(revealed ? 'eye-off' : 'eye')}${revealLabel}</span>`, 'full', '', `aria-expanded="${revealed}"`)}
 </div>`
}
function clueLabel(c) {
  return c.kind === 'voice'
    ? t('Spoken', 'Đã nói')
    : c.kind === 'skip'
      ? t('Passed', 'Bỏ lượt')
      : esc((lang && c.translation) || c.text)
}
function suspectChoice(p, action) {
  const clue = S.clues.find((c) => c.round === S.round && c.id === p.id)
  return button(
    action,
    face(p.avatar, 40) +
      `<span class="grow"><b>${esc(p.name)}</b>
  ${clue ? `<small class="pickClue">${clueLabel(clue)}</small>` : ''}</span>`,
    'choice',
    p.id,
  )
}
function oddProgress() {
  const living = S.players.filter((p) => p.alive)
  const complete = living.filter((p) =>
    S.phase === 'clues'
      ? S.clues.some((c) => c.round === S.round && c.id === p.id)
      : S.phase === 'vote'
        ? p.voted
        : p.ready,
  )
  const count = complete.length
  const labels = {
    reveal: ['ready', 'sẵn sàng'],
    discuss: ['ready', 'sẵn sàng'],
    clues: ['clues', 'gợi ý'],
    vote: ['voted', 'đã bỏ phiếu'],
  }
  if (!labels[S.phase] || !living.length) return ''
  const label = count + '/' + living.length + ' ' + t(...labels[S.phase])
  return `<div class="caseProgress" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="${living.length}" aria-valuenow="${count}">
  <div>${living.map((p, i) => '<i' + (i < count ? ' class="notched"' : '') + '></i>').join('')}</div>
  <small>${label}</small></div>`
}
function phaseTrack() {
  const steps = [
    ['reveal', 'eye', t('Deal', 'Chia từ')],
    ['clues', 'lightbulb', t('Clues', 'Gợi ý')],
    ['discuss', 'message-circle', t('Discuss', 'Thảo luận')],
    ['vote', 'vote', t('Vote', 'Bỏ phiếu')],
  ]
  const current = ['guess', 'recap'].includes(S.phase) ? 3 : steps.findIndex(([k]) => k === S.phase)
  return `<ol class="track" aria-label="${t('Round progress', 'Tiến trình vòng chơi')}">${steps.map(([, symbol, label], i) => `<li ${i === current ? 'aria-current="step"' : i < current ? 'class="past"' : ''}><span>${icon(i < current ? 'check' : symbol, 17, 2.7)}</span>${label}</li>`).join('')}</ol>`
}
const advance = (label, cls = 'btn full') => (host ? button('advance', label, cls, S.phase) : '')
const waiting = () => `<p class="small center">${t('Waiting for the host…', 'Đang chờ chủ phòng…')}</p>`
function board() {
  const custom = gameUI()?.board?.()
  if (custom != null) return custom
  if (S.phase === 'end') return results()
  if (!shared && ['clues', 'discuss'].includes(S.phase))
    return wordHand(S.secret ? secret() : '', oddProgress()) + phaseView()
  const cat = categories[S.cat]?.name[lang] || ''
  const hand = `<div class="between roundInfo"><span class="eyebrow">${S.round ? t('Round ', 'Vòng ') + S.round : t('Game ', 'Ván ') + S.game}</span>${cat ? `<span class="small row">${icon('layers', 16)} ${esc(cat)}</span>` : ''}</div>
 ${!S.secret ? `<p class="note">${t('Watching this game. You’ll play next game.', 'Bạn đang xem và sẽ chơi ở ván sau.')}</p>` : secret()}
`
  const compact = !revealed && S.secret && ['clues', 'discuss'].includes(S.phase)
  return `${phaseTrack()}${oddProgress()}${compact ? `<div class="compactHand">${hand}</div>` : hand} ${!me.alive && S.secret && S.guesser !== S.me ? `<p class="small">${t('You’re out. Stay for the results!', 'Bạn đã bị loại. Hãy ở lại xem kết quả!')}</p>` : ''}
 ${phaseView()}`
}
const spokenButton = () =>
  button('voice', icon('check-check', 24) + t('Spoken', 'Đã nói'), 'btn sun full spoken')
const abstainButton = () =>
  button('abstain', icon('hand', 19) + t('Vote to skip', 'Bầu không loại ai'), 'btn full abstain')
const skipVoteButton = () =>
  host
    ? button(
        'skipVote',
        icon('skip-forward', 16) + t('Skip for everyone', 'Bỏ qua cho cả phòng'),
        'textLink',
        S.phase,
      )
    : ''
function discussionFooter(readyButton) {
  const label = t('Reactions', 'Cảm xúc')
  const tray = canReact()
    ? `<details class="reactionTray" data-keep="react"><summary ${tip(label)}>${icon('face-slightly-smiling-plus', 21)}<span>${label}</span></summary>${discussionQuirks()}</details>`
    : ''
  return `<div class="discussActions">${tray}${readyButton}</div>`
}
function voteTools() {
  if (!host) return ''
  return `<div class="voteTools">${S.phase === 'discuss' ? advance(t('Call vote now', 'Bỏ phiếu ngay'), 'textLink') : S.players.some((q) => q.alive && q.voted) ? advance(icon('vote', 16) + t('Close voting early', 'Chốt phiếu sớm'), 'textLink') : ''}${skipVoteButton()}</div>`
}
const discussionActions = {
  detective: {
    action: 'scan',
    symbol: 'scan-search',
    title: ['Investigate someone', 'Điều tra một người'],
    confirm: ['Investigate', 'Điều tra'],
  },
  guardian: {
    action: 'protect',
    symbol: 'shield-check',
    title: ['Shield a player', 'Bảo vệ một người'],
    confirm: ['Shield', 'Bảo vệ'],
    used: ['Shielded', 'Đã bảo vệ'],
  },
  saboteur: {
    action: 'sabotage',
    symbol: 'circle-minus',
    title: ['Cancel a ballot', 'Hủy một lá phiếu'],
    confirm: ['Block the vote of', 'Hủy phiếu của'],
    used: ['Blocked', 'Đã chặn'],
  },
  gambler: {
    action: 'predict',
    symbol: 'dices',
    title: ['Predict who goes out', 'Đoán ai bị loại'],
    confirm: ['Predict the group will vote out', 'Đoán người bị loại là'],
    used: ['Your pick', 'Bạn đã chọn'],
  },
}
function discussionPower(choices) {
  if (!me?.alive || !S.secret) return ''
  const { role, power, scan } = S.secret
  const ability = discussionActions[role]
  if (!ability) return ''
  if (scan)
    return `<p class="note powerStatus">${esc(scan.name)} ${scan.match ? t('has your word.', 'có cùng từ.') : t('doesn’t have your word.', 'không có cùng từ.')}</p>`
  const { action, symbol, title, used } = ability
  if (power) {
    const result =
      power.correct == null
        ? ''
        : power.correct
          ? ' · ' + shieldStatus(power)
          : t(' · Missed', ' · Đoán sai')
    return `<div class="powerStatus row">${icon(power.shield ? 'shield-check' : symbol)}<div><b>${t(...used)} · ${esc(power.name)}</b><p class="small">${t('Round ', 'Vòng ')}${power.round}${result}</p></div></div>`
  }
  const label = `${icon(symbol)}<b class="grow">${t(...title)}</b>`
  if (shared) return `<div class="row">${label}</div>${choices(action)}`
  return `<details data-keep="${action}" class="powerMenu"><summary>${label}${icon('chevron-down', 18)}</summary>
    <p class="small">${t(...roleDesc[role])}</p>${choices(action)}</details>`
}
function phaseView() {
  const custom = gameUI()?.phaseView?.()
  if (custom != null) return custom
  const alive = S.players.filter((p) => p.alive),
    remaining = alive.filter((p) => !p.ready).length
  const clockHtml = S.deadline
    ? `<span class="chip row">${icon('timer', 17)}<b id="clock"></b></span>`
    : ''
  const ready = (label) =>
    me.alive && !me.ready
      ? button('ready', icon('check') + label, 'btn sun full')
      : `<p class="small center">${t('Waiting for ' + remaining + ' more…', 'Chờ thêm ' + remaining + ' người…')}</p>`
  const choices = (action) =>
    `<div class="voteGrid">${alive
      .filter((p) => p.id !== S.me && (action !== 'vote' || !S.runoff || S.runoff.includes(p.id)))
      .map((p) => suspectChoice(p, action))
      .join('')}</div>`
  switch (S.phase) {
    case 'reveal':
      return `${S.secret ? `<p class="center">${me.ready ? t('You’re ready!', 'Bạn đã sẵn sàng!') : t('Check your word and keep it secret.', 'Xem từ và giữ bí mật nhé.')}</p>` : ''}
 ${ready(t('I’m ready', 'Sẵn sàng'))}${advance(t('Start clues now', 'Bắt đầu gợi ý ngay'), 'textLink')}${me.ready || !me.alive ? waitGame() : ''}`
    case 'clues': {
      const turn = player(S.turn)
      const mine = turn.id === S.me
      return `${turnTitle(turn, mine, clockHtml)}
 ${meetingTable()}
 ${latestClue()}
 ${
   mine
     ? `<div class="stack clueActions">${spokenButton()}
 <div class="row"><input id="clue" class="grow" maxlength="90" autocomplete="off" placeholder="${t('Or type a clue', 'Hoặc nhập gợi ý')}" aria-label="${t('Your clue', 'Gợi ý của bạn')}">${button('sendClue', icon('send', 19) + t('Send', 'Gửi'), 'btn plum')}</div>
 ${button('skip', t('Pass', 'Bỏ lượt'), 'textLink')}</div>`
     : waitAtTable()
 }`
    }
    case 'discuss':
      return `<div class="discussIntro"><h2>${t('Who seems suspicious?', 'Ai đáng nghi?')}</h2></div>
 ${meetingTable()}
 ${discussionPower(choices)}
 ${discussionFooter(ready(t('Ready to vote', 'Sẵn sàng bỏ phiếu')))}${voteTools()}`
    case 'vote':
      return `<div class="between"><h2>${S.runoff ? t('Tied! Vote again', 'Hòa! Bầu lại') : t('Cast your vote', 'Bỏ phiếu')}</h2>${icon('vote', 25)}</div>
 ${me.alive ? (me.voted ? `<p class="note row">${icon('check-check')} ${t('Vote locked in', 'Đã chốt phiếu')}${revealed ? ' · ' + (S.secret.vote === 'abstain' ? t('Skip', 'Không loại ai') : esc(player(S.secret.vote)?.name)) : ''}</p>` : `<p class="small">${t('If Skip gets the most votes, everyone stays in.', 'Nếu “Không loại ai” được nhiều phiếu nhất, mọi người đều ở lại.')}</p>${abstainButton()}${choices('vote')}`) : ''}
 ${voteTools()}${me.voted || !me.alive ? waitGame() : ''}`
    case 'guess':
      return `<div class="between"><h2>${t('One last guess', 'Cơ hội cuối')}</h2>${clockHtml}</div>
 ${S.guesser === S.me ? `<p>${t('Guess the civilian word in either language. Close spellings and common synonyms can win.', 'Đoán từ của dân bằng tiếng Anh hoặc Việt. Viết gần đúng hoặc dùng từ đồng nghĩa thông dụng cũng có thể thắng.')}</p><input id="guess" autocomplete="off" placeholder="${t('Civilian word', 'Từ của dân')}">${button('guess', t('Submit guess', 'Xác nhận'), 'btn sun')}` : `<p>${esc(player(S.guesser)?.name)} ${t('is the Ghost. Can they guess the civilian word?', 'là Bóng ma. Liệu họ đoán được từ của dân?')}</p>`}`
    case 'recap':
      return (
        resultLine() +
        (host ? advance(icon('play') + t('Next round', 'Vòng tiếp theo'), 'btn sun full') : waiting())
      )
  }
}
function latestClue() {
  const c = S.clues.at(-1)
  if (!c || c.round !== S.round) return ''
  return `<div class="clueSlip" role="status">${face(c.avatar, 28)}<b>${esc(c.name)}</b><span>${clueLabel(c)}</span></div>`
}
function voteOutcome(h) {
  if (h.savedName) return esc(h.savedName) + t(' was shielded!', ' đã được bảo vệ!')
  if (h.sabotaged && !h.totals.length && !h.abstained)
    return t('No votes counted', 'Không có phiếu hợp lệ')
  if (h.skipped && h.abstained)
    return t('Skip wins! No one is out.', 'Không ai bị loại theo kết quả bầu chọn.')
  if (h.skipped) return t('Vote skipped', 'Đã bỏ qua bầu chọn')
  if (!h.name) return t('Tied again. No one is out!', 'Lại hòa. Không ai bị loại!')
  return esc(h.name) + t(' was voted out', ' đã bị loại') + (h.role ? ' · ' + roleName(h.role) : '')
}
function voteBars(h) {
  const totals = [...h.totals]
  if (h.abstained) totals.push({ name: t('Skip', 'Không loại ai'), count: h.abstained, skip: true })
  if (!totals.length) return `<p class="small">${t('Everyone stays in.', 'Không ai bị loại.')}</p>`
  totals.sort((a, b) => b.count - a.count)
  const bar = (
    { name, count, skip },
    i,
  ) => `<div class="voteBar" style="--votes:${(100 * count) / totals[0].count}%;--delay:${Math.min(i, 6) * 45}ms">
    <span>${skip ? icon('hand', 15) : ''}${esc(name)}</span><i aria-hidden="true"></i><b>${count}</b></div>`
  // Keep the result and the next action within reach in a 20-player room.
  return `<div class="voteBars">${totals.slice(0, 4).map(bar).join('')}
    ${totals.length > 4 ? `<details data-keep="votes-${h.round}"><summary>${t('All votes', 'Tất cả phiếu bầu')}</summary>${totals.slice(4).map(bar).join('')}</details>` : ''}</div>`
}
function resultLine() {
  const h = S.history.at(-1)
  if (!h) return ''
  const prediction = !shared && S.secret?.power?.round === h.round && S.secret.power.correct
  return `<div class="stack summary"><h3>${voteOutcome(h)}</h3>
 ${h.sabotaged ? `<p class="small">${t('The Saboteur canceled one ballot.', 'Kẻ phá rối đã hủy một lá phiếu.')}</p>` : ''}
 ${prediction ? `<b class="row prediction">${icon('shield-check')}${S.phase === 'end' ? t('You predicted correctly!', 'Bạn đã đoán đúng!') : t('Correct! Your shield will save you the next time you’re voted out.', 'Đoán đúng! Lá chắn sẽ cứu bạn trong lần bị bầu loại tiếp theo.')}</b>` : ''}
 ${voteBars(h)}
 ${S.guess ? `<p class="small">${t('Ghost’s guess', 'Bóng ma đoán')} · ${esc(S.guess)}</p>` : ''}</div>`
}
function showAwards() {
  $('.people').scrollTop = 0
  if (!shared && compactStage.matches) displayLog(true)
  else if (shared) $('#roster').scrollIntoView({ block: 'nearest' })
}
function results() {
  const custom = gameUI()?.results?.()
  if (custom != null) return custom
  const winners = {
    civil: t('Civilians win!', 'Dân thường thắng!'),
    spy: t('Spies win!', 'Gián điệp thắng!'),
    jester: t('Jester wins!', 'Hề thắng!'),
    blank: t('Ghost wins!', 'Bóng ma thắng!'),
    draw: t('Draw', 'Hòa'),
  }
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
      : `<p class="small center" role="status">${icon('eye-off', 17)}${t('The host can reveal everyone’s roles.', 'Chủ phòng có thể hiện vai của mọi người.')}</p>`
  return `<div class="victory center">${rays}<div>${icon('trophy', 36)}<h2>${winners[S.winner]}</h2></div>${rays}</div>
 <div class="revealGrid">${['common', 'odd'].map((k, i) => `<div><small>${face(i ? 0 : 1, 30)} ${roleName(i ? 'spy' : 'civil')}</small><h3>${pair(S.words[k])}</h3></div>`).join('')}</div>
 ${resultLine()}
 <div class="stack resultActions">${controls}</div>`
}
function clueHistory() {
  const custom = gameUI()?.history?.()
  if (custom != null) return custom
  if (!S.clues.length) return ''
  const rounds = [...new Set(S.clues.map((c) => c.round))].reverse()
  return `<section class="panel stack history"><h3>${t('Clue history', 'Lịch sử gợi ý')}</h3>${rounds
    .map((r, i) => {
      const past = S.history.find((h) => h.round === r)
      return `<details data-keep="${S.phase === 'end' ? 'final' : 'round'}-${r}" ${!i && S.phase !== 'end' ? 'open' : ''}><summary>${t('Round ', 'Vòng ') + r}</summary>
 ${S.clues
   .filter((c) => c.round === r)
   .map(
     (c) =>
       `<div class="row person clueRow">${face(c.avatar, 36)}<b class="grow">${esc(c.name)}</b><span class="hint">${clueLabel(c)}</span></div>`,
   )
   .join('')}
 ${past ? `<p class="small">${voteOutcome(past)}</p>` : ''}</details>`
    })
    .join('')}</section>`
}
function tick() {
  const c = $('#clock')
  if (!c || !S) return
  const seconds = Math.max(0, (S.deadline - Date.now() - clock) / 1000)
  if (c.closest('.nv-clock')) window.NightUI?.tick?.(seconds)
  c.textContent = Math.ceil(seconds) + 's'
  const bar = $('.timeBar')
  if (bar) {
    bar.style.setProperty('--time', Math.min(100, (100 * seconds) / (S.options.timer || 1)) + '%')
    bar.classList.toggle('urgent', seconds <= 10)
  }
}
setInterval(tick, 250)

function invalidConfirmation(previous) {
  const pick = dialog.querySelector('[data-action]')
  if (!pick) return true
  const { action, v } = pick.dataset
  if (pick.hasAttribute('data-person')) {
    const current = player(v)
    const old = previous?.players.find((p) => p.id === v)
    if (!current || old?.name !== current.name || old?.avatar !== current.avatar) return true
  }
  if (action === 'night')
    return !me.alive || !!S.secret?.target || (v !== 'skip' && !S.secret?.targets?.includes(v))
  if (['abstain', 'vote', 'ballot'].includes(action)) return !me.alive || me.voted
  if (action === 'mission') return !!S.secret?.card
  if (action === 'transfer') return !player(v)?.online
  if (['predict', 'protect', 'sabotage', 'scan'].includes(action))
    return !!(S.secret?.scan || S.secret?.power)
  return false
}
function confirmAction(label, action, value = '', details = '') {
  const person = value && S && player(value)
  const glyph = {
    vote: 'vote',
    abstain: 'hand',
    scan: 'scan-search',
    predict: 'dices',
    protect: 'shield-check',
    sabotage: 'circle-minus',
    night: value === 'skip' ? 'moon' : 'crosshair',
    kick: 'user-round-x',
    transfer: 'crown',
    mission: {
      fly: 'rocket',
      sabotage: 'flame',
      rescue: 'shield-plus',
      scan: 'scan-search',
      ambush: 'flame',
    }[value],
    ballot: {
      yes: 'check',
      no: 'x',
      boost: 'arrow-up-right',
      jam: 'radio-tower',
      audit: 'scan-search',
      hijack: 'crown',
    }[value],
  }[action]
  const verbs = {
    vote: ['Vote', 'Bỏ phiếu'],
    abstain: ['Skip', 'Bỏ qua'],
    night: ['Lock in', 'Chốt'],
    mission: ['Play card', 'Ra thẻ'],
    ballot: ['Vote', 'Bỏ phiếu'],
    kick: ['Remove', 'Mời ra'],
    transfer: ['Transfer', 'Chuyển'],
    leave: ['Leave', 'Rời phòng'],
    reset: ['End game', 'Kết thúc'],
    skipVote: ['Skip vote', 'Bỏ qua'],
    protect: ['Shield', 'Bảo vệ'],
    scan: ['Check', 'Điều tra'],
    predict: ['Predict', 'Dự đoán'],
    sabotage: ['Cancel vote', 'Hủy phiếu'],
  }
  // Use only the player's public portrait. Private choices never go into the shared roster.
  const portrait = glyph
    ? `<div class="choicePreview" aria-hidden="true">
    <span class="focusRing">${person ? face(person.avatar, 76) : icon(glyph, 36)}${person ? '<span class="pickStamp">' + icon(glyph, 19) + '</span>' : ''}</span>
  </div>`
    : ''
  show(
    'confirm',
    label,
    `<div class="stack confirmBody">${portrait}${details ? `<p>${esc(details)}</p>` : ''}<div class="row">
 ${button('close', t('Cancel', 'Hủy'), 'btn grow')}${button('confirm', t(...(verbs[action] || ['Confirm', 'Xác nhận'])), 'btn sun grow', value, `data-action="${action}" ${person ? 'data-person' : ''}`)}</div></div>`,
  )
}
function doAction(action, d = null, done, settled, failed) {
  if (shared) return localAction(action, d)
  if (!socket.connected) {
    settled?.()
    failed?.()
    error('offline')
    return
  }
  const free = ['join', 'resume', 'create', 'leave', 'chat', 'toss', 'quirk'].includes(action)
  socket.timeout(10000).emit('do', action, d, gameMode(), free ? null : S?.prompt, (err, res) => {
    settled?.()
    if (err || res?.error) failed?.()
    if (['join', 'create', 'resume'].includes(action)) {
      pending = false
      $('.entry [aria-busy]')?.removeAttribute('aria-busy')
      if ((err || res.error) && $('.loading')) render()
    }
    if (err) {
      error('offline')
      return
    }
    if (res.error) {
      if (action === 'resume' && ['expired', 'missing'].includes(res.error)) {
        const scan = scanRequested()
        exitHome()
        if (scan) return openScanner()
      }
      error(res.error)
      return
    }
    if (res.token) {
      restoringSeat = action === 'resume' || !!res.restored
      currentMode = res.mode || 'oddword'
      rememberSeat(res)
      history.replaceState(null, '', '/?room=' + res.code)
    }
    done?.()
  })
}
function exitHome() {
  closeModal()
  rememberSeat(null)
  edits.clear()
  photoCache.clear()
  S = null
  if (!shared) browsingHub = false
  chat = []
  unread = 0
  if (!shared) clearChatAlerts()
  code = ''
  partyDraft = ''
  namingParty = false
  chatDraft = ''
  revealed = false
  history.replaceState(null, '', gamePath())
  if (gameMode() === 'hub') return location.replace('/')
  render()
}
function enter(action) {
  nickname = $('#nick').value.trim()
  if (!nickname && !(action === 'join' && preferences['seat.' + code])) {
    $('#nick').focus()
    return error('name')
  }
  if (action === 'join' && code.length !== 5) {
    $('#code').focus()
    return toast(t('Enter a 5-character room code.', 'Nhập mã phòng gồm 5 ký tự.'))
  }
  submitEntry(action)
}
let queuedEntry
function submitEntry(action) {
  if (pending) return
  pending = true
  $('.entry [data-a=' + action + ']')?.setAttribute('aria-busy', 'true')
  const request = {
    name: nickname,
    avatar,
    code,
    ...(action === 'create'
      ? {
          mode: gameMode(),
          defaults: readGameDefaults(),
          partyName: namingParty ? partyDraft.trim() : '',
        }
      : { token: preferences['seat.' + code] }),
  }
  if (socket.connected) return doAction(action, request)
  // A cached page can be interactive before the first socket handshake.
  // Keep only this tap, and never send a forgotten request much later.
  const expiry = setTimeout(() => {
    queuedEntry = null
    pending = false
    $('.entry [aria-busy]')?.removeAttribute('aria-busy')
    error('offline')
  }, 12000)
  queuedEntry = () => {
    clearTimeout(expiry)
    queuedEntry = null
    doAction(action, request)
  }
}
// Preview a tap immediately, even over a slow connection. Socket.IO sends
// the authoritative state before acknowledging an edit. Overlay any other
// pending edits so an older reply can't flicker a newer selection off.
let confirmedOptions
const edits = new Set()
function previewOptions() {
  return Object.assign({}, confirmedOptions, ...edits)
}
function changeOptions(patch) {
  if (shared) return doAction('settings', { ...S.options, ...patch })
  if (!host || S?.phase !== 'lobby') return
  edits.add(patch)
  const previous = S.options
  S.options = previewOptions()
  render()
  animateOptions(previous)
  doAction('editOptions', patch, null, () => {
    if (!edits.delete(patch)) return
    const latest = previewOptions()
    if (Object.keys(patch).some((k) => latest[k] !== S.options[k])) {
      S.options = latest
      render()
    }
  })
}
function setOption(key, value) {
  changeOptions({ [key]: value })
}
async function act(a, v, b) {
  if (shared && sharedClick(a, v)) return
  if (!shared && partyAct(a, v)) return
  if (gameUI()?.act?.(a, v, b)) return
  switch (a) {
    case 'switcher':
      return partyPicker()
    case 'switchGame':
      if (host && modal === 'switcher' && v !== gameMode()) {
        closeModal()
        return doAction('switchGame', { from: gameMode(), mode: v, defaults: readGameDefaults(v) })
      }
      return
    case 'brand':
      if (S) return invite()
      return location.assign('/')
    case 'language':
      return language()
    case 'sound':
      sound = !sound
      try {
        preferences.sound = sound ? 'on' : 'off'
      } catch {}
      if (sound) beep()
      return header()
    case 'lang':
      if (!shared) clearChatAlerts()
      lang = Number(v)
      try {
        preferences.lang = lang ? 'vi' : 'en'
      } catch {}
      closeModal()
      return render()
    case 'wordLang':
      words = v
      try {
        preferences.words = v
      } catch {}
      closeModal()
      return render()
    case 'rules':
      return rules()
    case 'close':
      return closeModal()
    case 'themes':
      return themePicker()
    case 'theme':
      applyTheme(v)
      try {
        preferences.theme = v
      } catch {}
      return closeModal()
    case 'avatars':
      return profileEditor()
    case 'importProfile':
      return importProfile()
    case 'profile':
      return profileEditor(shared ? table.player(v) : me)
    case 'photo':
      return $('#photoFile').click()
    case 'avatar':
      return selectPortrait(Number(v))
    case 'saveProfile':
      return saveProfile()
    case 'random': {
      const pick = (ar) => ar[Math.floor(Math.random() * ar.length)]
      const animal = pick(
        t(
          [
            'Panda',
            'Tiger',
            'Fox',
            'Kiwi',
            'Otter',
            'Penguin',
            'Gecko',
            'Koala',
            'Bunny',
            'Duck',
            'Moose',
            'Mochi',
          ],
          ['Gấu', 'Hổ', 'Cáo', 'Kiwi', 'Rái Cá', 'Chim', 'Tắc Kè', 'Thỏ', 'Vịt', 'Nai', 'Mèo', 'Mochi'],
        ),
      )
      nickname = t(
        pick(['Lucky', 'Funky', 'Sly', 'Sleepy', 'Speedy', 'Curious', 'Sneaky', 'Spicy']) + ' ' + animal,
        animal + ' ' + pick(['Lém Lỉnh', 'Vui Vẻ', 'Bí Ẩn', 'Lanh Lợi', 'Hóm Hỉnh', 'Ngơ Ngác']),
      )
      $('#nick').value = nickname
      return
    }
    case 'scanRoom':
      return openScanner()
    case 'scanFile':
      // A system photo picker can put Safari in the background.
      stopScanner()
      $('.finder').hidden = true
      $('[data-a=retryCamera]').hidden = false
      $('#scanStatus').textContent = t(
        'Choose a photo of the room QR code.',
        'Chọn ảnh có mã QR của phòng.',
      )
      return $('#qrFile').click()
    case 'retryCamera':
      return readQR()
    case 'manualCode':
      closeModal()
      return $('#code').focus()
    case 'togglePartyField':
      namingParty = !namingParty
      b.setAttribute('aria-expanded', String(namingParty))
      $('#partyField').hidden = !namingParty
      if (namingParty) $('#partyName').focus()
      return
    case 'join':
    case 'create':
      return enter(a)
    case 'browse':
    case 'cats':
      return openCategories(a === 'cats')
    case 'all':
      selected = []
      return listCategories()
    case 'cat':
      selected = selected.includes(+v) ? selected.filter((id) => id !== +v) : [...selected, +v]
      return listCategories()
    case 'group': {
      const filter = normalize($('#search').value.trim())
      const ids = categories
        .filter((c) => c.group === v && normalize(c.name.join(' ')).includes(filter))
        .map((c) => c.id)
      selected = ids.every((id) => selected.includes(id))
        ? selected.filter((id) => !ids.includes(id))
        : [...new Set([...selected, ...ids])]
      return listCategories()
    }
    case 'apply':
      setOption('cats', selected.length === categories.length ? [] : selected)
      return closeModal()
    case 'roles':
      return show(
        'roles',
        t('Role guide', 'Các vai trò'),
        `<div class="stack">${Object.keys(roleNames).map(roleInfo).join('')}</div>`,
      )
    case 'mixes':
      return showMixes()
    case 'applyMix':
      return applyMix(v)
    case 'saveDefaults':
    case 'clearDefaults':
      return storeGameDefaults(a === 'clearDefaults')
    case 'toggle':
      if (v === 'hideCategories')
        toast(
          S.options.hideCategories
            ? t('Categories visible', 'Đã hiện chủ đề')
            : t('Categories hidden until game end', 'Ẩn chủ đề đến cuối ván'),
        )
      return setOption(v, !S.options[v])
    case 'start':
    case 'revealRoles':
    case 'ready':
      if (a === 'ready' && revealed && !shared) {
        revealed = false
        render()
      }
      return doAction(a)
    case 'abstain':
      return confirmAction(
        t('Vote to skip?', 'Bầu không loại ai?'),
        a,
        '',
        t(
          'If Skip beats every player, nobody will be eliminated.',
          'Nếu “Không loại ai” được nhiều phiếu hơn từng người chơi, không ai bị loại.',
        ),
      )
    case 'skipVote':
      return confirmAction(
        t('Skip voting for everyone?', 'Bỏ qua bầu chọn cho cả phòng?'),
        a,
        v,
        t(
          'No one will be eliminated. Any votes already cast will be discarded.',
          'Không ai bị loại. Các phiếu đã gửi sẽ bị hủy.',
        ),
      )
    case 'advance':
      if (['vote', 'clues'].includes(v))
        return confirmAction(
          v === 'vote'
            ? t('Close voting early?', 'Chốt phiếu sớm?')
            : t('Skip this turn?', 'Bỏ lượt này?'),
          a,
          v,
        )
      return doAction(a, v)
    case 'again':
      return doAction('reset')
    case 'roundLog':
      displayLog(!viewingLog)
      return
    case 'reset':
      return confirmAction(
        t('End this game?', 'Kết thúc ván này?'),
        a,
        '',
        t(
          'Everyone returns to the lobby. No points will be awarded.',
          'Mọi người trở lại phòng chờ. Ván này không tính điểm.',
        ),
      )
    case 'leave':
      return confirmAction(
        t('Leave room?', 'Rời phòng?'),
        a,
        '',
        t('You’ll lose your seat and score.', 'Bạn sẽ mất chỗ và điểm.'),
      )
    case 'clear':
      return confirmAction(t('Reset all scores?', 'Xóa điểm của mọi người?'), a)
    case 'confirm':
      closeModal()
      if (
        !shared &&
        ['vote', 'abstain', 'protect', 'scan', 'sabotage', 'predict'].includes(b.dataset.action) &&
        revealed
      ) {
        revealed = false
        render()
      }
      if (b.dataset.action === 'removeBots') return doAction('addBots', 0)
      return doAction(b.dataset.action, v)
    case 'copy':
      try {
        await navigator.clipboard.writeText(v)
        toast(t('Copied!', 'Đã sao chép!'))
      } catch {
        show('copy', t('Copy this', 'Sao chép'), `<input id="copy" readonly value="${esc(v)}">`)
        $('#copy').select()
      }
      return
    case 'share':
      return navigator.share({ title: S?.partyName || gameInfo().name, url: v }).catch(() => {})
    case 'invite':
      return invite()
    case 'manage':
      return memberCard(player(v))
    case 'scan':
    case 'predict':
    case 'sabotage':
    case 'protect': {
      const ability = discussionActions[S.secret?.role]
      if (ability?.action !== a) return
      return confirmAction(
        t(...ability.confirm) + ' ' + esc(player(v)?.name) + '?',
        a,
        v,
        a === 'predict'
          ? t(
              'One prediction per game. If they go out this round, you gain a one-use shield.',
              'Mỗi ván chỉ đoán một lần. Nếu họ bị bầu loại vòng này, bạn nhận lá chắn dùng một lần.',
            )
          : a === 'scan'
            ? t('You can only investigate once per game.', 'Bạn chỉ được điều tra một lần mỗi ván.')
            : t(
                'Once per game. Applies this round, including a runoff.',
                'Mỗi ván một lần. Có hiệu lực trong vòng này, kể cả khi bầu lại.',
              ),
      )
    }
    case 'transfer':
    case 'kick':
    case 'vote': {
      const titles = {
        transfer: t('Transfer host to', 'Chuyển quyền cho'),
        kick: t('Remove', 'Mời ra'),
        vote: t('Vote out', 'Bỏ phiếu loại'),
      }
      return confirmAction(titles[a] + ' ' + esc(player(v)?.name) + '?', a, v)
    }
    case 'chat':
    case 'chatPreview':
      return showChat()
    case 'dismissChat':
      return clearChatAlerts()
    case 'quickChat':
      return showChat(true)
    case 'chatMode':
      return setQuickMode(!dialog.classList.contains('quickMode'))
    case 'phrase':
      return sendPhrase(v)
    case 'sendChat':
      return sendChat()
    case 'spot':
      return playWaitGame(b)
    case 'aim':
      return aimAt(v)
    case 'toss':
      return tossTo(v)
    case 'moreQuirks':
      return flipQuirks()
    case 'quirk':
      return sendQuirk(v)
    case 'react':
      if (canChat()) doAction('chat', v)
      return
    case 'reveal':
      revealed = !revealed
      render()
      if (revealed) {
        const card = $('.secret')
        card?.classList.add('justOpened')
        if (!shared && ['oddword', 'double-trouble'].includes(gameMode())) revealFlourish(card)
      }
      return
    case 'sendClue':
      return doAction('clue', { text: $('#clue').value })
    case 'voice':
    case 'skip':
      return doAction('clue', { kind: a })
    case 'guess':
      return doAction('guess', $('#guess').value)
  }
}
document.addEventListener('click', (e) => {
  const tray = $('.reactionTray[open]')
  if (tray && (!tray.contains(e.target) || e.target.closest('[data-a="quirk"]'))) {
    tray.open = false
    if (tray.contains(e.target)) tray.querySelector('summary').focus({ preventScroll: true })
  }
  if (e.target === dialog) {
    closeModal()
    return
  }
  const link = e.target.closest('a[data-party]')
  if (link && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
    e.preventDefault()
    beep()
    return partyAct('partyHub')
  }
  const b = e.target.closest('button[data-a]')
  if (!b || b.disabled) return
  if (b.dataset.a !== 'sound') beep()
  act(b.dataset.a, b.dataset.v, b)
})
const compactStage = matchMedia('(max-width:790px), (max-height:520px) and (orientation:landscape)')
compactStage.addEventListener('change', () => {
  if (viewingLog) displayLog(false)
  if (S && !shared && $('.columns.game .voteTools')) render()
})
dialog.addEventListener('cancel', (e) => {
  e.preventDefault()
  closeModal()
})
document.addEventListener('input', ({ target: e }) => {
  if (e.id === 'nick') nickname = e.value
  if (e.id === 'partyName') partyDraft = e.value
  if (e.id === 'code') e.value = code = e.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (e.id === 'search') listCategories()
  if (e.id === 'msg') chatDraft = e.value
})
document.addEventListener('change', ({ target: e }) => {
  if (e.dataset.set) setOption(e.dataset.set, Number(e.value))
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !dialog.open && $('.reactionTray[open]')) {
    const tray = $('.reactionTray')
    tray.open = false
    tray.querySelector('summary').focus({ preventScroll: true })
    return
  }
  if (e.key === 'Escape' && viewingLog && !dialog.open) displayLog(false)
  if (shared && e.target.id === 'localName' && e.key === 'Enter' && !e.isComposing) {
    e.preventDefault()
    return addLocal()
  }
  if (e.key !== 'Enter' || e.isComposing || e.repeat) return
  if (
    !shared &&
    e.target === document.body &&
    !dialog.open &&
    canChat() &&
    !e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.shiftKey
  ) {
    e.preventDefault()
    return showChat()
  }
  const command = {
    partyName: 'create',
    partyRename: 'saveParty',
    nick: code ? 'join' : 'create',
    code: 'join',
    clue: 'sendClue',
    msg: 'sendChat',
    guess: 'guess',
    profileName: 'saveProfile',
    roomNickname: 'saveSeat',
  }[e.target.id]
  if (command) {
    e.preventDefault()
    act(command, command === 'saveSeat' ? target : undefined)
  }
})
// Avoid capturing a hidden word or private report in a page transition.
window.addEventListener('pageswap', (event) => {
  if (isPlaying() || modal) event.viewTransition?.skipTransition()
})
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && socket && !socket.connected) socket.connect()
  if (!shared && document.hidden) clearChatAlerts()
  if (document.hidden && modal === 'scanRoom' && $('#scanVideo').srcObject) closeModal()
  if (document.hidden && modal === 'confirm') closeModal()
  if (document.hidden && revealed) {
    revealed = false
    render()
  }
})
if (!shared) {
  socket.on('connect', () => {
    $('#offline').hidden = true
    if (createFromPortal) {
      createFromPortal = false
      submitEntry('create')
    } else if (session) {
      pending = true
      doAction('resume', session)
    } else if (queuedEntry) {
      queuedEntry()
    } else if (scanRequested()) {
      history.replaceState(null, '', gamePath())
      openScanner()
    }
  })
  function offline() {
    if (edits.size) {
      edits.clear()
      S.options = confirmedOptions
      render()
    }
    if (!queuedEntry) {
      pending = false
      $('.entry [aria-busy]')?.removeAttribute('aria-busy')
    }
    $('#offline').hidden = false
    $('#offline').textContent = t('Reconnecting…', 'Đang kết nối lại…')
  }
  socket.on('disconnect', offline)
  socket.on('connect_error', offline)
  socket.on('exit', (reason) => {
    exitHome()
    if (reason !== 'left') error(reason)
  })
  socket.on('kicked', (person) => animateEvent('kick', person))
  socket.on('quirk', showQuirk)
  socket.on('toss', showToss)
  socket.on('photo', ({ id, avatar }) => photoCache.set(id, avatar))
  socket.on('chat', receiveChat)
  socket.on('state', (state) => {
    const prev = S
    for (const list of [state.players, state.clues, state.history]) unpackPhotos(list)
    S = state
    currentMode = state.mode || 'oddword'
    const switched = prev && (prev.mode || 'oddword') !== currentMode
    if (switched || prev?.phase !== S.phase || prev?.host !== S.host || prev?.turn !== S.turn)
      browsingHub = false
    if (switched) {
      rememberSeat({ code: state.code, token: session.token, mode: currentMode })
      selected = []
      target = ''
    }
    host = S.host === S.me
    if (switched || !host || S.phase !== 'lobby') edits.clear()
    confirmedOptions = S.options
    if (edits.size) S.options = previewOptions()
    me = player(S.me)
    // Leave the host’s tap animation, keyboard focus and open menus intact
    // when the server is only confirming the settings already on screen.
    if (state.optionsOnly && edits.size && JSON.stringify(prev?.options) === JSON.stringify(S.options))
      return
    // Returning to an existing seat must not overwrite newer profile choices made in the hub.
    const previousProfile = prev?.players.find((p) => p.id === prev.me)
    if (
      !restoringSeat &&
      !me.roomAlias &&
      (!previousProfile || me.name !== previousProfile.name || me.avatar !== previousProfile.avatar)
    )
      saveIdentity(me.name, me.avatar)
    restoringSeat = false
    clock = S.now - Date.now()
    const phaseChanged =
      switched ||
      prev?.phase !== S.phase ||
      prev?.round !== S.round ||
      prev?.game !== S.game ||
      !!prev?.runoff !== !!S.runoff
    if (phaseChanged || prev?.turn !== S.turn) {
      aimedAt = ''
      revealed = false
    }
    if (phaseChanged) {
      if (S.muted || switched || S.phase === 'reveal') clearChatAlerts()
      closeModal()
      revealed = false
      if (S.phase === 'reveal' || !isPlaying()) chatDraft = ''
      window.scrollTo(0, 0)
    } else if (
      (['manage', 'renameSeat'].includes(modal) && !player(target)) ||
      (modal === 'browse' && S.options.hideCategories) ||
      (modal === 'confirm' && (prev?.prompt !== S.prompt || invalidConfirmation(prev))) ||
      (prev?.host !== S.host &&
        (modal === 'switcher' ||
          modal === 'mixes' ||
          ['manage', 'renameSeat', 'renameParty', 'bots'].includes(modal) ||
          modal === 'cats' ||
          (modal === 'confirm' && $('[data-action]')?.dataset.action !== 'leave')))
    )
      closeModal()
    const myTurn = S.turn === S.me && prev?.turn !== S.turn
    if (phaseChanged || myTurn) viewingLog = false
    if (myTurn && modal === 'chat') closeModal()
    if (myTurn || switched || (phaseChanged && S.phase !== 'lobby')) beep(true)
    render()
    if (!switched) {
      if (
        modal === 'manage' &&
        player(target) &&
        prev?.players.some(
          (q) =>
            q.id === target &&
            (q.online !== player(target).online ||
              q.name !== player(target).name ||
              q.avatar !== player(target).avatar),
        )
      )
        memberCard(player(target))
      if (modal === 'bots' && prev?.players.length !== S.players.length) closeModal()
      partyChanges(prev)
    }
    if (switched) {
      if (currentMode !== 'hub') toast(t('Now playing ', 'Đã chuyển sang ') + gameInfo().name)
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        main.animate(
          [
            { opacity: 0.4, transform: 'translateY(8px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 280, easing: 'cubic-bezier(.22,.75,.25,1)' },
        )
    }
    animateRound(prev)
    if (phaseChanged) $('.finalClue')?.remove()
    if (
      !browsingHub &&
      prev?.phase === 'clues' &&
      S.phase === 'discuss' &&
      S.clues.at(-1)?.kind === 'text'
    ) {
      // The last clue goes straight to discussion, so it never gets a turn on the table.
      const bubble = document.createElement('div')
      bubble.className = 'finalClue'
      bubble.innerHTML = latestClue()
      document.body.append(bubble)
      setTimeout(() => bubble.remove(), 3500)
    }
    if (!browsingHub) gameUI()?.after?.(prev)
    if (!browsingHub && S.rolesRevealed && prev?.phase === 'end' && !prev.rolesRevealed && !dialog.open)
      showAwards()
  })
  // Keep the loading screen until the lobby arrives instead of flashing the entry form.
  if (!createFromPortal && !session) render()
  fetch('/categories')
    .then((r) => r.json())
    .then((c) => {
      categories = c
      if (modal === 'browse' || modal === 'cats') listCategories()
      if (S) render()
    })
    .catch(() => toast(t('Reload to see categories.', 'Tải lại trang để xem chủ đề.')))
  socket.connect()
} else {
  categories = shared.categories
  table.applyDefaults(readGameDefaults())
  render()
}
