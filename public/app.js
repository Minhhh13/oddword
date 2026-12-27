const $ = (s) => document.querySelector(s),
  main = $('main'),
  dialog = $('dialog')
const shared = window.passPlay
const socket = shared ? null : io({ autoConnect: false })
const languages = ['English', 'Tiếng Việt']
let preferences = {}
try {
  preferences = window.localStorage
} catch {}
let lang = preferences.lang === 'vi' ? 1 : 0,
  sound = preferences.sound !== 'off',
  words = preferences.words || 'both'
let nickname = preferences.nickname || '',
  avatar = preferences.avatar === undefined ? Math.floor(Math.random() * 16) : Number(preferences.avatar)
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
let session = shared ? null : JSON.parse(sessionStorage.oddword || 'null')
if (code && session?.code !== code) session = null
const t = (en, vi) => (lang ? vi : en)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const icon = (name, size = 21, width = 2.4) =>
  `<svg width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="${shared ? '#icon-' : '/icons.svg#'}${name}"/></svg>`
const button = (a, html, cls = '', value = '', extra = '') =>
  `<button type="button" class="${cls}" data-a="${a}" data-v="${esc(value)}" ${extra}>${html}</button>`
const tip = (s) => `aria-label="${esc(s)}" title="${esc(s)}"`
const rays = `<svg class="rays" viewBox="0 0 24 30" fill="currentColor"><path d="M21 11 11 3l4-3 8 10ZM18 17 1 16l1-6 16 4ZM21 21 9 30l-3-5 14-6Z"/></svg>`
const colors = [
  '#ac83ff',
  '#42dec6',
  '#ff746a',
  '#ffca39',
  '#6abfff',
  '#f38acd',
  '#abbf63',
  '#ffa562',
  '#8677ff',
  '#00b5ce',
  '#fc4769',
  '#e1a95d',
  '#3ac587',
  '#c759ea',
  '#a1abbf',
  '#ffd935',
]
function face(n, size = 42) {
  const c = colors[n] || colors[0],
    eyes = [
      'M17 30 29 33Q23 43 17 30M47 30 35 33Q41 43 47 30',
      'M18 34a5 6 0 1 0 10 0a5 6 0 1 0-10 0M36 34a5 6 0 1 0 10 0a5 6 0 1 0-10 0',
      'M15 32Q23 24 29 34L15 35M35 34Q42 24 49 32L49 35',
      'M15 33 28 30Q25 42 15 33M36 30 49 33Q39 42 36 30',
    ][n % 4]
  const hats = [
    `<path d="M14 22 20 7Q22 4 32 9 43 4 45 9L50 23" fill="${c}"/><path stroke-width="5" d="M17 17Q32 20 47 17"/><ellipse cx="32" cy="24" rx="29" ry="5" fill="${c}"/>`,
    `<circle cx="32" cy="6" r="5" fill="${c}"/><path d="M10 24A22 18 0 0 1 54 24" fill="${c}"/><rect x="7" y="19" width="50" height="9" rx="4" fill="${c}"/>`,
    `<path d="M9 26Q4 9 11 5L21 13Q32 9 43 13L53 5Q60 10 54 26Q33 20 9 26Z" fill="${c}"/>`,
    `<path d="M9 25Q10 3 32 6T55 24Z" fill="${c}"/><path d="M5 22H55Q59 28 51 28H9Z" fill="${c}"/><circle cx="43" cy="14" r="4" fill="#fff8e7"/>`,
  ]
  return `<span class="avatar" style="width:${size}px;height:${size}px;background:${c}88"><svg viewBox="0 0 64 64"><g stroke="#140e26" stroke-linejoin="round" stroke-width="2.5"><path fill="${c}" d="M4 69Q7 42 32 42T60 69"/><ellipse cx="32" cy="32" rx="22" ry="20" fill="#140e26"/><path fill="${c}" d="M8 41 32 53 56 41 50 57 28 65 16 57Z"/><path d="m16 57 16-4 12 8" fill="none"/><path fill="#fffbe5" stroke="none" d="${eyes}"/>${hats[(n + Math.floor(n / 4)) % 4]}</g></svg></span>`
}
function beep(high = false) {
  if (!sound) return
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
function toast(text) {
  const e = $('#toast')
  ;(dialog.open ? dialog : document.body).append(e)
  e.textContent = text
  clearTimeout(timer)
  timer = setTimeout(() => (e.textContent = ''), 3200)
}
function error(id) {
  const msg = {
    name: ['Enter your nickname.', 'Nhập biệt danh của bạn.'],
    taken: ['That name is taken. Try another.', 'Biệt danh đã được dùng. Hãy chọn tên khác.'],
    missing: ['Room not found. Check the code.', 'Không tìm thấy phòng. Hãy kiểm tra mã.'],
    expired: ['Your seat has expired. Join again.', 'Chỗ của bạn đã hết hạn. Hãy vào lại.'],
    full: ['Room full. Try another room.', 'Phòng đã đầy. Hãy thử phòng khác.'],
    few: ['You need 3 players to start.', 'Cần 3 người để bắt đầu.'],
    balance: ['Add players or reduce special roles.', 'Thêm người hoặc giảm vai đặc biệt.'],
    secret: ['Keep your secret word hidden!', 'Đừng tiết lộ từ bí mật!'],
    novote: ['Wait for at least one vote.', 'Chờ ít nhất một phiếu.'],
    slow: ['Slow down a little.', 'Chậm lại một chút nhé.'],
    empty: ['Type something first.', 'Hãy nhập nội dung.'],
    removed: ['The host removed you.', 'Chủ phòng đã mời bạn ra.'],
    replaced: ['Room opened in another tab.', 'Phòng đã mở ở tab khác.'],
    invalid: ['This action is no longer available.', 'Thao tác không còn khả dụng.'],
    offline: ['Connection lost. Trying again…', 'Mất kết nối. Đang thử lại…'],
  }
  toast(t(...(msg[id] || msg.invalid)))
}
function header() {
  $('header').innerHTML =
    `<button class="brand" data-a="brand"><img src="${shared?.logo || 'mark.svg'}" alt="">Oddword</button>
 <nav>${button('rules', icon('circle-question-mark') + `<span>${t('How to play', 'Cách chơi')}</span>`, 'navbtn help', '', tip(t('How to play', 'Cách chơi')))}
 ${button('language', icon('globe', 19) + ' ' + t('EN', 'VI') + `<span class="chev">${icon('chevron-down', 16)}</span>`, 'navbtn', '', tip(t('Language', 'Ngôn ngữ')))}
 ${button('sound', icon(sound ? 'volume-2' : 'volume-x'), 'navbtn square', '', tip(t(sound ? 'Mute' : 'Unmute', sound ? 'Tắt tiếng' : 'Bật tiếng')))}
 </nav>`
}
function home() {
  const name = t('Your nickname', 'Biệt danh'),
    rc = t('Room code', 'Mã phòng')
  main.innerHTML = `<div class="home"><div class="stage"><section class="hero"><h1>ODD<span>WORD</span></h1>
 <p>${t('Give a clue. Blend in. Find the spy.', 'Gợi ý thật khéo. Tìm ra gián điệp.')}</p>
 <img class="crew" src="/crew.webp" alt="" width="1610" height="977" style="height:auto"></section>
 <section class="panel entry">
 <h2 class="center">${rays}${t('Play with friends', 'Chơi cùng bạn bè')}${rays}</h2>
 <label for="nick" class="field">${name}</label>
 <div class="row">${button('avatars', face(avatar, 55) + `<span class="edit">${icon('pencil', 13, 2.8)}</span>`, 'avatarEdit', '', tip(t('Change avatar', 'Đổi ảnh đại diện')))}
 <div class="control grow"><input id="nick" value="${esc(nickname)}" autocomplete="nickname" maxlength="18" placeholder="${t('Enter your name', 'Nhập tên của bạn')}">
 ${button('random', icon('dices', 23), '', '', tip(t('Random name', 'Tên ngẫu nhiên')))}</div></div>
 ${button('create', icon('plus', 25, 3) + t('Create room', 'Tạo phòng'), 'btn sun full create')}
 <div class="divider">${t('OR', 'HOẶC')}</div>
 <div class="row join"><div class="control grow">${icon('hash', 21)}<input id="code" value="${esc(code)}" autocapitalize="characters" spellcheck="false" autocomplete="off" maxlength="5" aria-label="${rc}" placeholder="${rc}"></div>
 ${button('join', t('Join', 'Vào') + icon('arrow-right', 22, 2.8), 'btn plum')}</div>
 </section></div>
 <div class="facts"><span>${icon('users-round')}3–20 ${t('players', 'người')}</span><i></i><span>${icon('clock-3')}5–15 ${t('min', 'phút')}</span><i></i>${button('browse', icon('layers') + (categories.length || 104) + ' ' + t('categories', 'chủ đề'))}</div>
 </div>`
}
function render() {
  if (shared) return renderShared()
  document.documentElement.lang = lang ? 'vi' : 'en'
  document.title = 'Oddword • ' + (S ? S.code : t('Find the spy', 'Tìm gián điệp'))
  header()
  if (!S) return home()
  const e = document.activeElement,
    focus = main.contains(e) && e.id ? { id: e.id, pos: e.selectionStart } : null
  const fields = [...main.querySelectorAll('input')].map((i) => [i.id, i.value])
  room()
  for (const [id, value] of fields) if (id && $('#' + id)) $('#' + id).value = value
  if (focus && $('#' + focus.id)) {
    const el = $('#' + focus.id)
    el.focus({ preventScroll: true })
    el.setSelectionRange(focus.pos, focus.pos)
  }
  tick()
}
function closeModal() {
  modal = ''
  document.body.append($('#toast'))
  dialog.close()
  dialog.innerHTML = ''
}
function show(type, title, html) {
  modal = type
  document.body.append($('#toast'))
  dialog.innerHTML = `<div class="modal panel"><div class="between modalTitle"><h2>${title}</h2>${button('close', icon('x'), 'close', '', tip(t('Close', 'Đóng')))}</div>${html}</div>`
  dialog.setAttribute('aria-label', title)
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
}
const roleDesc = {
  civil: [
    'Share the majority word. Find all spies and the Ghost before they reach half the survivors.',
    'Cùng từ với số đông. Loại hết gián điệp và Bóng ma trước khi phe đó chiếm một nửa số người còn lại.',
  ],
  spy: [
    'Get a similar word. Blend in and survive with the Ghost until your team reaches half.',
    'Nhận một từ tương tự. Trà trộn cùng Bóng ma đến khi phe bạn chiếm ít nhất một nửa.',
  ],
  blank: [
    'No word. Bluff with the spies. If voted out, guess the civilian word in either language to win alone.',
    'Không có từ. Cùng phe gián điệp. Nếu bị loại, đoán đúng từ của dân bằng một trong hai ngôn ngữ để thắng một mình.',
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
}
const roleIcon = {
  civil: 'users-round',
  spy: 'venetian-mask',
  blank: 'eye-off',
  detective: 'scan-search',
  jester: 'drama',
  mayor: 'crown',
}
const roleName = (r) => (roleNames[r] ? t(...roleNames[r]) : t('Spectator', 'Khán giả'))
const roleInfo = (r) =>
  `<div class="row role"><span class="badgeIcon ${r}">${icon(roleIcon[r])}</span><div class="grow"><b>${roleName(r)}</b><p class="small">${t(...roleDesc[r])}</p></div></div>`
function rules() {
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
       'Use chat or talk together. Vote privately for one suspect. A tie triggers a runoff. Another tie means nobody leaves. Keep playing with the same words.',
       'Dùng chat hoặc nói chuyện. Bỏ phiếu kín cho một người. Nếu hòa, bầu lại giữa những người hòa. Hòa tiếp thì không ai bị loại. Vòng sau giữ nguyên từ.',
     ),
   ],
   [
     t('Win the game', 'Giành chiến thắng'),
     t(
       'Everyone on the winning team earns 1 point, even eliminated teammates. Solo wins earn 3 points. Scores carry over until the room resets them.',
       'Mỗi người phe thắng được 1 điểm, kể cả khi đã bị loại. Thắng một mình được 3 điểm. Điểm được giữ qua các ván đến khi chủ phòng đặt lại.',
     ),
   ],
 ]
   .map(
     ([title, body], i) =>
       `<div class="row role"><b class="badgeIcon">${i + 1}</b><div><b>${title}</b><p class="small">${body}</p></div></div>`,
   )
   .join('')}
 <h3>${t('Classic roles', 'Vai cơ bản')}</h3>${roleInfo('civil')}${roleInfo('spy')}
 <h3>${t('Optional roles', 'Vai tùy chọn')}</h3>${['blank', 'jester', 'detective', 'mayor'].map(roleInfo).join('')}
 ${button('close', t('Got it', 'Đã hiểu'), 'btn sun')}</div>`,
  )
}
function language() {
  show(
    'language',
    t('Language', 'Ngôn ngữ'),
    `<div class="stack"><b>${t('Interface', 'Giao diện')}</b>
 ${languages.map((l, i) => button('lang', `<span>${l}</span>` + (i === lang ? icon('check') : ''), 'choice ' + (i === lang ? 'on' : ''), i)).join('')}
 <b>${t('My secret words', 'Từ bí mật của tôi')}</b>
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
   .join('')}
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
 <div class="between"><b id="catcount" class="small"></b>${edit ? button('all', t('All categories', 'Tất cả'), 'textLink') : ''}</div>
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
    count +
    ' ' +
    t('categories', 'chủ đề') +
    ' · ' +
    categories
      .filter((c) => !selected.length || selected.includes(c.id))
      .reduce((n, c) => n + c.count, 0) +
    ' ' +
    t('pairs', 'cặp từ')
  $('.cats').innerHTML =
    Object.entries(groups)
      .map(([group, title]) => {
        const items = categories.filter(
          (c) => c.group === group && normalize(c.name.join(' ')).includes(filter),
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
}
function invite() {
  const url = location.origin + '/?room=' + S.code
  show(
    'invite',
    t('Invite friends', 'Mời bạn bè'),
    `<div class="stack center">
 <img class="qr" alt="QR" src="/invite.svg?code=${S.code}">
 ${button('copy', S.code + icon('copy'), 'codeText', S.code)}
 <p class="small">${t('Scan the QR code or share this room link.', 'Quét mã QR hoặc chia sẻ liên kết phòng.')}</p>
 <input aria-label="URL" readonly value="${esc(url)}">
 ${button('copy', icon('link') + t('Copy invite link', 'Sao chép liên kết'), 'btn sun full', url)}
 ${navigator.share ? button('share', icon('send') + t('Share', 'Chia sẻ'), 'btn full', url) : ''}</div>`,
  )
}
const player = (id) => S.players.find((p) => p.id === id)
const isPlaying = () => S && !['lobby', 'end'].includes(S.phase)
function roster() {
  return `<section class="panel stack roster">
 <div class="between"><h3 class="row">${icon('users-round')}${t('Players', 'Người chơi')} <small>${S.players.filter((p) => p.online).length}/20</small></h3>
 ${host && S.phase === 'lobby' && S.players.some((p) => p.score) ? button('clear', t('Reset scores', 'Xóa điểm'), 'textLink') : ''}</div>
 <div class="people">${S.players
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
               ? t('Voted', 'Đã bầu')
               : p.ready
                 ? t('Ready', 'Sẵn sàng')
                 : ''
     return `<div class="person row ${inactive ? 'inactive' : ''} ${S.turn === p.id ? 'highlight' : ''}">${face(p.avatar, 37)}
 <div class="grow"><div class="name">${esc(p.name)} ${p.id === S.me ? `<small>${t('(you)', '(bạn)')}</small>` : ''}${p.id === S.host ? icon('crown', 17) : ''}</div>${status ? `<small>${status}</small>` : ''}</div>
 <span class="points">${icon('star', 15)} ${p.score}</span>
 ${host && p.id !== S.me ? button('manage', icon('ellipsis-vertical', 19), 'dots', p.id, tip(t('Manage', 'Quản lý') + ' ' + p.name)) : ''}</div>`
   })
   .join('')}</div></section>`
}
const settingLabels = {
  spies: ['Spies', 'Gián điệp'],
  timer: ['Clue timer', 'Giờ gợi ý'],
  aware: ['Show team on deal', 'Cho biết phe khi chia từ'],
  reveal: ['Reveal eliminated roles', 'Hiện vai người bị loại'],
}
function settings() {
  const o = S.options,
    n = S.players.filter((p) => p.online).length,
    spy = o.spies || Math.max(1, Math.floor(n / 4))
  const invalid =
    spy + ['blank', 'jester', 'detective', 'mayor'].filter((r) => o[r]).length > n ||
    (spy + Number(o.blank)) * 2 >= n
  const block = n < 3 || invalid
  const select = (key, values) =>
    `<label class="grow">${t(...settingLabels[key])}<select class="full" data-set="${key}" ${!host ? 'disabled' : ''}>${values.map((v) => `<option value="${v}" ${v === o[key] ? 'selected' : ''}>${v ? v + (key === 'timer' ? t(' sec', ' giây') : '') : key === 'timer' ? t('Off', 'Tắt') : t('Auto', 'Tự động') + ' (' + spy + ')'}</option>`).join('')}</select></label>`
  const toggle = (key) =>
    button(
      'toggle',
      `<span class="grow">${t(...settingLabels[key])}</span><span class="switch"></span>`,
      'toggle',
      key,
      `role="switch" aria-checked="${o[key]}" ${!host ? 'disabled' : ''}`,
    )
  const cats =
    o.cats.length === 1
      ? categories[o.cats[0]]?.name[lang]
      : o.cats.length
        ? o.cats.length + t(' selected', ' đã chọn')
        : t('All categories', 'Tất cả chủ đề') + ' (' + categories.length + ')'
  return `<section class="panel settings stack">
 <h2 class="row">${icon('settings-2', 25)}${t('Game settings', 'Cài đặt ván chơi')}</h2>
 ${button(host ? 'cats' : 'browse', icon('layers') + `<span>${esc(cats)}</span>` + icon('chevron-right'), 'choice on')}
 <div class="row">${select('spies', [0, 1, 2, 3, 4, 5, 6])}${select('timer', [0, 20, 40, 60, 90, 120])}</div>
 <div class="between"><b>${t('Special roles', 'Vai đặc biệt')}</b>${button('roles', icon('circle-question-mark', 16) + t('Role guide', 'Xem vai'), 'textLink')}</div>
 <div class="roleGrid">${['blank', 'jester', 'detective', 'mayor'].map((r) => button('toggle', icon(roleIcon[r], 19) + `<span class="grow">${roleName(r)}</span><span class="checkbox">${o[r] ? icon('check', 14, 3) : ''}</span>`, 'roleOption ' + (o[r] ? 'on' : ''), r, `aria-pressed="${o[r]}" ${!host ? 'disabled' : ''}`)).join('')}</div>
 ${toggle('aware')}${toggle('reveal')}
 ${
   host
     ? `<div class="stack starter">${block ? `<p class="small center">${n < 3 ? t('Waiting for ' + (3 - n) + ' more player' + (n === 1 ? 's' : ''), 'Cần thêm ' + (3 - n) + ' người chơi') : t('Add players or reduce spies and special roles.', 'Thêm người chơi hoặc giảm gián điệp và vai đặc biệt.')}</p>` : ''}
 ${button('start', icon('play') + t('Start game', 'Bắt đầu'), 'btn sun full', '', block ? 'disabled' : '')}</div>`
     : `<p class="note">${t('Waiting for the host to start…', 'Đang chờ chủ phòng bắt đầu…')}</p>`
 }
 </section>`
}
function room() {
  main.innerHTML = `<div class="room">
 <div class="roomBar between">
 ${button('leave', icon('log-out', 18) + `<span>${t('Leave', 'Rời phòng')}</span>`, 'leave')}
 ${S.phase === 'lobby' ? `<h2>${t('Lobby', 'Phòng chờ')}</h2>` : button('invite', S.code + icon('qr-code', 18), 'codeSmall')}
 ${button('chat', icon('message-circle', 18) + `<span>${t('Chat', 'Chat')}</span><b id="unread" ${unread ? '' : 'hidden'}>${unread}</b>`, 'navbtn')}
 </div>
 ${
   S.phase === 'lobby'
     ? `<div class="columns lobby"><div class="stack sidebar"><section class="panel between invite">
 <div><b>${t('Room code', 'Mã phòng')}</b>${button('copy', S.code + icon('copy', 20), 'codeText', S.code, tip(t('Copy code', 'Sao chép mã')))}</div>
 ${button('invite', icon('qr-code') + t('Invite', 'Mời bạn'), 'btn plum')}</section>
 ${roster()}</div>${settings()}</div>`
     : `<div class="columns game"><div class="stack"><section class="panel stack board">${board()}</section>${clueHistory()}</div><div class="stack sidebar">${roster()}${host && isPlaying() ? button('reset', icon('rotate-ccw', 17) + t('End game', 'Kết thúc ván'), 'navbtn') : ''}</div></div>`
 }
 </div>`
}
function pair(w) {
  if (!w) return t('No word', 'Không có từ')
  return words === 'both'
    ? `${esc(w[lang])}<span class="translation">${esc(w[1 - lang])}</span>`
    : esc(w[words === 'vi' ? 1 : 0])
}
function secret() {
  const r = S.secret.role
  return `<div class="secret stack">${revealed ? `<div class="center stack"><small>${r ? roleName(r) : t('Your word', 'Từ của bạn')}</small><h2>${pair(S.secret.word)}</h2>${r ? `<p>${t(...roleDesc[r])}</p>` : ''}</div>` : ''}
 ${button('reveal', icon(revealed ? 'eye-off' : 'eye') + (revealed ? t('Hide word', 'Ẩn từ') : t('Reveal my word', 'Xem từ bí mật')), 'full')}
 </div>`
}
const advance = (label, cls = 'btn full') => (host ? button('advance', label, cls, S.phase) : '')
const waiting = () => `<p class="small center">${t('Waiting for the host…', 'Đang chờ chủ phòng…')}</p>`
function board() {
  if (S.phase === 'end') return results()
  const cat = categories[S.cat]?.name[lang] || ''
  return `<div class="between"><span class="eyebrow">${S.round ? t('Round ', 'Vòng ') + S.round : t('Game ', 'Ván ') + S.game}</span><span class="small">${esc(cat)}</span></div>
 ${!S.secret ? `<p class="note">${t('Watching this game. You’ll play next game.', 'Bạn đang xem và sẽ chơi ở ván sau.')}</p>` : secret()}
 ${!me.alive && S.secret && S.guesser !== S.me ? `<p class="small">${t('You’re out. Stay to watch the reveal!', 'Bạn đã bị loại. Hãy ở lại xem kết quả!')}</p>` : ''}
 ${phaseView()}`
}
function phaseView() {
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
      .map((p) =>
        button(action, face(p.avatar, 31) + `<span class="grow">${esc(p.name)}</span>`, 'choice', p.id),
      )
      .join('')}</div>`
  switch (S.phase) {
    case 'reveal':
      return `<h2>${t('Check your word', 'Xem từ bí mật')}</h2><p>${t('Keep it to yourself. Give a clue when it’s your turn.', 'Giữ bí mật nhé. Khi đến lượt, hãy đưa gợi ý.')}</p>
 ${ready(t('I’m ready', 'Sẵn sàng'))}${advance(t('Start clues now', 'Bắt đầu gợi ý ngay'), 'textLink')}`
    case 'clues': {
      const turn = player(S.turn)
      const mine = turn.id === S.me
      return `<div class="row">${face(turn.avatar, 46)}<h3 class="grow">${mine ? t('Your turn!', 'Đến lượt bạn!') : esc(turn.name) + t(' is up', ' đang gợi ý')}</h3>${clockHtml}</div>
 ${
   mine
     ? `<p class="small">${t('Type a hint, or speak in person or on your own call.', 'Nhập gợi ý, hoặc nói trực tiếp hay qua cuộc gọi riêng.')}</p><div class="row"><input id="clue" class="grow" maxlength="90" autocomplete="off" placeholder="${t('Your clue', 'Gợi ý của bạn')}">${button('sendClue', icon('send', 19) + t('Send', 'Gửi'), 'btn sun')}</div>
 <div class="between">${button('voice', icon('check', 18) + t('I said it aloud', 'Đã nói trực tiếp'), 'textLink')}${button('skip', t('Pass', 'Bỏ lượt'), 'textLink')}</div>`
     : `<p class="small">${t('Listen closely. Which clue doesn’t fit?', 'Lắng nghe nhé. Gợi ý nào khác biệt?')}</p>${advance(t('Skip turn', 'Bỏ lượt'), 'textLink')}`
 }`
    }
    case 'discuss':
      return `<h2>${t('Who seems suspicious?', 'Ai đáng nghi?')}</h2><p>${t('Compare clues below. Talk together or use the room chat.', 'So sánh gợi ý bên dưới. Thảo luận trực tiếp hoặc trong chat.')}</p>
 ${S.secret?.scan ? `<p class="note">${esc(S.secret.scan.name)} ${S.secret.scan.match ? t('has your word.', 'có cùng từ.') : t('doesn’t have your word.', 'không có cùng từ.')}</p>` : S.secret?.role === 'detective' && me.alive ? `<details><summary>${t('Investigate one player', 'Điều tra một người')}</summary>${choices('scan')}</details>` : ''}
 ${button('chat', icon('message-circle') + t('Open chat', 'Mở chat'), 'btn')}${ready(t('Ready to vote', 'Sẵn sàng bỏ phiếu'))}${advance(t('Call vote now', 'Bỏ phiếu ngay'), 'textLink')}`
    case 'vote':
      return `<div class="between"><h2>${S.runoff ? t('Tied! Vote again', 'Hòa! Bầu lại') : t('Cast your vote', 'Bỏ phiếu')}</h2><span class="chip">${alive.filter((p) => p.voted).length}/${alive.length}</span></div>
 ${me.alive ? (me.voted ? `<p class="note">${t('Your vote', 'Phiếu của bạn')} · ${esc(player(S.secret.vote)?.name)}</p>` : `<p class="small">${t('Choose one suspect. Votes are private and final.', 'Chọn một người đáng nghi. Phiếu kín và không thể đổi.')}</p>${choices('vote')}`) : ''}
 ${advance(t('Close voting early', 'Chốt phiếu sớm'), 'textLink')}`
    case 'guess':
      return `<div class="between"><h2>${t('One last guess', 'Cơ hội cuối')}</h2>${clockHtml}</div>
 ${S.guesser === S.me ? `<p>${t('Guess the civilian word in English or Vietnamese to steal the win.', 'Đoán từ của dân bằng tiếng Anh hoặc Việt để thắng.')}</p><input id="guess" autocomplete="off" placeholder="${t('Civilian word', 'Từ của dân')}">${button('guess', t('Submit guess', 'Xác nhận'), 'btn sun')}` : `<p>${esc(player(S.guesser)?.name)} ${t('is the Ghost. Can they guess the civilian word?', 'là Bóng ma. Liệu họ đoán được từ của dân?')}</p>`}`
    case 'recap':
      return (
        resultLine() +
        (host
          ? advance(t('Next round', 'Vòng tiếp theo') + icon('arrow-right'), 'btn sun full')
          : waiting())
      )
  }
}
function resultLine() {
  const h = S.history.at(-1)
  if (!h) return ''
  return `<div class="stack summary"><h3>${h.name ? esc(h.name) + t(' was voted out', ' đã bị loại') + (h.role ? ' · ' + roleName(h.role) : '') : t('Tied again. No one is out!', 'Lại hòa. Không ai bị loại!')}</h3>
 <div class="actions">${h.totals.map((v) => `<span class="chip">${esc(v.name)} · ${v.count}</span>`).join('')}</div>
 ${S.guess ? `<p class="small">${t('Ghost’s guess', 'Bóng ma đoán')} · ${esc(S.guess)}</p>` : ''}</div>`
}
function results() {
  const winners = {
    civil: t('Civilians win!', 'Dân thường thắng!'),
    spy: t('Spies win!', 'Gián điệp thắng!'),
    jester: t('Jester wins!', 'Hề thắng!'),
    blank: t('Ghost wins!', 'Bóng ma thắng!'),
    draw: t('Draw', 'Hòa'),
  }
  return `<h2 class="center">${icon('trophy', 32)}${winners[S.winner]}</h2>
 <div class="revealGrid">${['common', 'odd'].map((k, i) => `<div><small>${roleName(i ? 'spy' : 'civil')}</small><h3>${pair(S.words[k])}</h3></div>`).join('')}</div>
 ${resultLine()}
 <div>${S.players
   .filter((p) => p.role)
   .sort((a, b) => b.points - a.points)
   .map(
     (p) =>
       `<div class="row person">${face(p.avatar, 32)}<b class="grow">${esc(p.name)}</b><span>${roleName(p.role)}</span>${p.points ? `<b class="points">+${p.points}</b>` : ''}</div>`,
   )
   .join('')}</div>
 ${host ? button('again', icon('rotate-ccw') + t('Back to lobby', 'Về phòng chờ'), 'btn sun') : waiting()}`
}
function clueHistory() {
  if (!S.clues.length) return ''
  const rounds = [...new Set(S.clues.map((c) => c.round))].reverse()
  return `<section class="panel stack"><h3>${t('Clue history', 'Lịch sử gợi ý')}</h3>${rounds
    .map((r, i) => {
      const past = S.history.find((h) => h.round === r)
      return `<details ${!i ? 'open' : ''}><summary>${t('Round ', 'Vòng ') + r}</summary>
 ${S.clues
   .filter((c) => c.round === r)
   .map(
     (c) =>
       `<div class="row person">${face(c.avatar, 30)}<b class="grow">${esc(c.name)}</b><span class="hint">${c.kind === 'voice' ? t('Spoken', 'Đã nói') : c.kind === 'skip' ? t('Passed', 'Bỏ lượt') : esc(c.text)}</span></div>`,
   )
   .join('')}
 ${past ? `<p class="small">${past.name ? esc(past.name) + t(' voted out', ' bị loại') + (past.role ? ' · ' + roleName(past.role) : '') : t('Tie', 'Hòa')}</p>` : ''}</details>`
    })
    .join('')}</section>`
}
function tick() {
  const c = $('#clock')
  if (c && S) c.textContent = Math.max(0, Math.ceil((S.deadline - Date.now() - clock) / 1000)) + 's'
}
setInterval(tick, 250)

function showChat() {
  unread = 0
  if ($('#unread')) $('#unread').hidden = true
  const muted = isPlaying() && !me.alive
  show(
    'chat',
    t('Room chat', 'Chat trong phòng'),
    `<div class="stack"><div id="messages" role="log"></div>
 ${
   muted
     ? `<p class="small center">${t('You can chat again after the game.', 'Bạn có thể chat khi ván kết thúc.')}</p>`
     : `<div class="actions reactions">${['😂', '👀', '🤔', '🤫', '💀', '👏'].map((e) => button('react', e, '', e)).join('')}</div>
 <div class="row"><input id="msg" class="grow" maxlength="240" value="${esc(chatDraft)}" autocomplete="off" placeholder="${t('Message', 'Tin nhắn')}">${button('sendChat', icon('send'), 'btn sun', '', tip(t('Send', 'Gửi')))}</div>`
 }</div>`,
  )
  messages()
}
function messages() {
  const box = $('#messages')
  if (!box) return
  box.innerHTML =
    chat
      .map(
        (m) =>
          `<div class="row role">${face(m.avatar, 32)}<div class="grow"><div class="between"><b>${esc(m.name)}</b><small>${new Date(m.at).toLocaleTimeString(lang ? 'vi' : 'en', { hour: '2-digit', minute: '2-digit' })}</small></div><p>${esc(m.text)}</p></div></div>`,
      )
      .join('') ||
    `<p class="small center">${t('Say hello to your friends!', 'Chào mọi người nào!')}</p>`
  box.scrollTop = box.scrollHeight
}
function confirmAction(label, action, value = '', details = '') {
  show(
    'confirm',
    label,
    `<div class="stack">${details ? `<p>${esc(details)}</p>` : ''}<div class="row">
 ${button('close', t('Cancel', 'Hủy'), 'btn grow')}${button('confirm', t('Confirm', 'Xác nhận'), 'btn sun grow', value, `data-action="${action}"`)}</div></div>`,
  )
}
function doAction(action, d = null, done) {
  if (shared) return localAction(action, d)
  if (!socket.connected) {
    error('offline')
    return
  }
  socket.timeout(10000).emit('do', action, d, (err, res) => {
    pending = false
    if (err) {
      error('offline')
      return
    }
    if (res.error) {
      if (action === 'resume') exitHome()
      error(res.error)
      return
    }
    if (res.token) {
      session = res
      sessionStorage.oddword = JSON.stringify(res)
      preferences.nickname = nickname
      preferences.avatar = avatar
      history.replaceState(null, '', '/?room=' + res.code)
    }
    done?.()
  })
}
function exitHome() {
  closeModal()
  session = null
  delete sessionStorage.oddword
  S = null
  chat = []
  unread = 0
  code = ''
  chatDraft = ''
  revealed = false
  history.replaceState(null, '', '/')
  render()
}
function enter(action) {
  nickname = $('#nick').value.trim()
  if (!nickname) {
    $('#nick').focus()
    return error('name')
  }
  if (action === 'join' && code.length !== 5) {
    $('#code').focus()
    return toast(t('Enter a 5-character room code.', 'Nhập mã phòng gồm 5 ký tự.'))
  }
  if (!pending && socket.connected) {
    pending = true
    doAction(action, { name: nickname, avatar, code })
  } else if (!socket.connected) error('offline')
}
function setOption(key, value) {
  doAction('settings', { ...S.options, [key]: value })
}
function sendChat() {
  if (!chatDraft.trim()) return
  doAction('chat', chatDraft)
  chatDraft = ''
  $('#msg').value = ''
  $('#msg').focus()
}
async function act(a, v, b) {
  if (shared && sharedClick(a, v)) return
  switch (a) {
    case 'brand':
      if (S) return invite()
      $('#nick')?.focus()
      break
    case 'language':
      return language()
    case 'sound':
      sound = !sound
      preferences.sound = sound ? 'on' : 'off'
      if (sound) beep()
      return header()
    case 'lang':
      lang = Number(v)
      preferences.lang = lang ? 'vi' : 'en'
      closeModal()
      return render()
    case 'wordLang':
      words = v
      preferences.words = v
      closeModal()
      return render()
    case 'rules':
      return rules()
    case 'close':
      return closeModal()
    case 'avatars':
      return show(
        'avatars',
        t('Choose your avatar', 'Chọn ảnh đại diện'),
        `<div class="avatars">${colors.map((_, i) => button('avatar', face(i, Math.min(70, innerWidth * 0.16)), i === avatar ? 'on' : '', i, tip(t('Avatar ', 'Hình ') + (i + 1)))).join('')}</div>`,
      )
    case 'avatar':
      avatar = Number(v)
      preferences.avatar = avatar
      closeModal()
      return render()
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
    case 'toggle':
      return setOption(v, !S.options[v])
    case 'start':
    case 'ready':
      if (a === 'ready') revealed = false
      return doAction(a)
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
      return navigator.share({ title: 'Oddword', url: v }).catch(() => {})
    case 'invite':
      return invite()
    case 'manage': {
      target = v
      const p = player(v)
      return show(
        'manage',
        esc(p.name),
        `<div class="stack">${p.online ? button('transfer', icon('crown') + t('Make host', 'Chuyển chủ phòng'), 'btn', v) : ''}${button('kick', icon('user-round-x') + t('Remove player', 'Mời ra khỏi phòng'), 'btn', v)}</div>`,
      )
    }
    case 'transfer':
    case 'kick':
    case 'scan':
    case 'vote': {
      const titles = {
        transfer: t('Transfer host to', 'Chuyển quyền cho'),
        kick: t('Remove', 'Mời ra'),
        scan: t('Investigate', 'Điều tra'),
        vote: t('Vote out', 'Bỏ phiếu loại'),
      }
      return confirmAction(titles[a] + ' ' + esc(player(v)?.name) + '?', a, v)
    }
    case 'chat':
      return showChat()
    case 'sendChat':
      return sendChat()
    case 'react':
      return doAction('chat', v)
    case 'reveal':
      revealed = !revealed
      return render()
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
  if (e.target === dialog) {
    closeModal()
    return
  }
  const b = e.target.closest('button[data-a]')
  if (!b || b.disabled) return
  if (b.dataset.a !== 'sound') beep()
  act(b.dataset.a, b.dataset.v, b)
})
dialog.addEventListener('cancel', (e) => {
  e.preventDefault()
  closeModal()
})
document.addEventListener('input', ({ target: e }) => {
  if (e.id === 'nick') nickname = e.value
  if (e.id === 'code') e.value = code = e.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (e.id === 'search') listCategories()
  if (e.id === 'msg') chatDraft = e.value
})
document.addEventListener('change', ({ target: e }) => {
  if (e.dataset.set) setOption(e.dataset.set, Number(e.value))
})
document.addEventListener('keydown', (e) => {
  if (shared && e.target.id === 'localName' && e.key === 'Enter' && !e.isComposing) {
    e.preventDefault()
    return addLocal()
  }
  if (e.key !== 'Enter' || e.isComposing || e.repeat) return
  const command = {
    nick: code ? 'join' : 'create',
    code: 'join',
    clue: 'sendClue',
    msg: 'sendChat',
    guess: 'guess',
  }[e.target.id]
  if (command) {
    e.preventDefault()
    act(command)
  }
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && revealed) {
    revealed = false
    render()
  }
})
if (!shared) {
  socket.on('connect', () => {
    $('#offline').hidden = true
    if (session) doAction('resume', session)
  })
  function offline() {
    pending = false
    $('#offline').hidden = false
    $('#offline').textContent = t('Reconnecting…', 'Đang kết nối lại…')
  }
  socket.on('disconnect', offline)
  socket.on('connect_error', offline)
  socket.on('exit', (reason) => {
    exitHome()
    if (reason !== 'left') error(reason)
  })
  socket.on('chat', (list) => {
    if (modal !== 'chat' && S && list.length && list.at(-1).id !== S.me) unread++
    if (!list.length) unread = 0
    chat = list
    messages()
    if ($('#unread')) {
      $('#unread').hidden = !unread
      $('#unread').textContent = unread
    }
  })
  socket.on('state', (state) => {
    const prev = S
    S = state
    host = S.host === S.me
    me = player(S.me)
    clock = S.now - Date.now()
    const phaseChanged =
      prev?.phase !== S.phase ||
      prev?.round !== S.round ||
      prev?.game !== S.game ||
      !!prev?.runoff !== !!S.runoff
    if (phaseChanged) {
      closeModal()
      if (S.phase === 'reveal' || !isPlaying()) {
        revealed = false
        chatDraft = ''
      }
      if (S.phase === 'end' || S.phase === 'clues') revealed = false
      window.scrollTo(0, 0)
    } else if (
      (modal === 'manage' && !player(target)) ||
      (modal === 'confirm' && prev?.turn !== S.turn) ||
      prev?.host !== S.host
    )
      closeModal()
    if ((S.turn === S.me && prev?.turn !== S.turn) || (phaseChanged && S.phase !== 'lobby')) beep(true)
    render()
  })
  render()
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
  render()
}
