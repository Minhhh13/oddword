'use strict'

const $ = (selector) => document.querySelector(selector)
const dialog = $('dialog')
const content = $('#content')
const rail = $('#rail')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const mobile = matchMedia('(max-width: 700px)')
const icon = (name) => `<svg aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`
function saved(key, fallback = '') {
  try {
    return localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}
// Keep a first-time visitor's portrait consistent when they open the game.
if (!saved('avatar')) save('avatar', String(Math.floor(Math.random() * 16)))
let vi = saved('lang') === 'vi'
const t = (en, vn) => (vi ? vn : en)
const upcoming = [
  [
    'Odd Question',
    'Social deduction',
    'Suy luận',
    'One player gets a different question. Everyone answers in secret, then the main question appears. Can you explain your answer without giving yourself away?',
    'Một người nhận câu hỏi khác. Mọi người bí mật trả lời rồi cùng xem câu hỏi chính. Bạn có thể giải thích đáp án mà không bị lộ không?',
  ],
  [
    'Pass the Bomb',
    'Quick thinking',
    'Phản xạ nhanh',
    'Name something in the category and pass the ticking bomb to a friend. No repeats. Whoever holds it when the fuse runs out loses the round.',
    'Nói một từ thuộc chủ đề rồi chuyền bom cho bạn. Không được lặp từ. Ai giữ bom lúc nó nổ sẽ thua vòng đó.',
  ],
  [
    'Fake Artist',
    'Drawing & bluffing',
    'Vẽ và đánh lừa',
    'Build a drawing together, one stroke at a time. One artist has no idea what the group is drawing. Can they bluff their way through the vote?',
    'Mỗi người lần lượt thêm một nét vào tranh. Một họa sĩ không biết cả nhóm đang vẽ gì. Liệu người ấy có qua được vòng bỏ phiếu?',
  ],
  [
    'Most Likely To',
    'Friendship quiz',
    'Hiểu ý bạn bè',
    'Who would miss their own birthday party? Vote in secret, compare your picks and let the winner defend themselves.',
    'Ai dễ bỏ lỡ chính tiệc sinh nhật của mình nhất? Bí mật bình chọn, so sánh kết quả rồi để người thắng tự bào chữa.',
  ],
  [
    'Same Brain',
    'Word association',
    'Liên tưởng từ',
    'Read a prompt and write the first word that comes to mind. Score a point for every friend who thought of the same word.',
    'Đọc gợi ý và viết ngay từ đầu tiên bạn nghĩ đến. Mỗi người bạn trùng đáp án sẽ mang về cho bạn một điểm.',
  ],
  [
    'Lost Tourist',
    'Social deduction',
    'Suy luận',
    'Everyone knows the secret location except the lost tourist. Trade questions to find the tourist before they figure out where they are.',
    'Ai cũng biết địa điểm bí mật trừ một du khách bị lạc. Hãy hỏi nhau để tìm ra người đó trước khi họ đoán đúng địa điểm.',
  ],
  [
    'Bluff Club',
    'Strategy & bluffing',
    'Chiến thuật và đánh lừa',
    'Make a claim about your hidden cards. Your friends can raise the stakes or call your bluff. Keep the table guessing to win the chips.',
    'Đưa ra một lời tuyên bố về những lá bài đang giấu. Bạn bè có thể nâng cược hoặc bắt bài bạn. Khiến mọi người đoán sai để giành xu.',
  ],
]
// The sixth position in the original print sheet is now a playable title.
const poster = (index, extra = '') => {
  const i = index >= 5 ? index + 1 : index
  return `<span class="poster ${extra}" style="--pos:${(i % 2) * 100}% ${(Math.floor(i / 2) * 100) / 3}%"></span>`
}
const translate = [...document.querySelectorAll('[data-vi]')].map((el) => [el, el.textContent])
// Only offer this tab’s last seat. The token never goes in the link or availability request.
async function showSeat() {
  const link = $('#resume')
  try {
    const data = sessionStorage.getItem('oddword')
    if (!data) return (link.hidden = true)
    const { code, mode = 'oddword', token } = JSON.parse(data)
    if (
      !token ||
      !/^[A-HJ-NP-Z2-9]{5}$/.test(code) ||
      (mode !== 'hub' && !Object.hasOwn(window.partyGames, mode))
    )
      return
    if (saved('seat.' + code, token) !== token) return (link.hidden = true)
    const check = await fetch('/invite.svg?code=' + code, { method: 'HEAD', cache: 'no-store' })
    if (data !== sessionStorage.getItem('oddword')) return
    if (!check.ok) return (link.hidden = true)
    const current = check.headers.get('X-Party-Game') || mode
    const name = window.partyGames[current]?.name || 'Party Games'
    link.querySelector('span').textContent = t('Return to ', 'Trở lại ') + name
    link.querySelector('b').textContent = code
    link.href = '/?room=' + code
    link.hidden = false
  } catch {}
}
function render() {
  showSeat()
  document.documentElement.lang = vi ? 'vi' : 'en'
  document.title = 'Party Games • ' + t('Play with friends', 'Chơi cùng bạn bè')
  for (const [el, english] of translate) el.textContent = t(english, el.dataset.vi)
  $('#language span').textContent = vi ? 'VI' : 'EN'
  for (const el of document.querySelectorAll('[data-locale]'))
    el.setAttribute('aria-pressed', String(el.dataset.locale === document.documentElement.lang))
  for (const [id, en, vn] of [
    ['language', 'Language', 'Ngôn ngữ'],
    ['profile', 'Your profile', 'Hồ sơ của bạn'],
    ['prev', 'Previous games', 'Trò trước'],
    ['next', 'Next games', 'Trò tiếp theo'],
    ['close', 'Close', 'Đóng'],
  ])
    $('#' + id).setAttribute('aria-label', t(en, vn))
  $('#profile').replaceChildren(avatar(saved('avatar', '10')))
  $('#lineup').innerHTML = window.partyShelf(vi)
  for (const el of document.querySelectorAll('#lineup [data-a="gameGuide"]'))
    el.onclick = () => showRules(el.dataset.v)
  $('#share').onclick = share
  $('#soon').onclick = showPreviews
  rail.innerHTML = upcoming
    .map(
      ([name, en, vn], i) =>
        `<button class="tile" data-index="${i}" aria-haspopup="dialog">${poster(i)}<b>${name}</b><small>${t(en, vn)}</small></button>`,
    )
    .join('')
  arrows()
}
function avatar(value) {
  const photo = value.startsWith('data:image/jpeg;base64,')
  const el = document.createElement(photo ? 'img' : 'span')
  el.className = 'avatar'
  el.setAttribute('aria-hidden', 'true')
  if (photo) {
    el.src = value
    el.alt = ''
  } else {
    const { sheet, position } = portraitSprite(Number(value))
    el.dataset.sheet = sheet
    el.style.backgroundPosition = position
  }
  return el
}
function languages(open) {
  $('#languages').hidden = !open
  $('#languages').inert = !open
  $('#language').setAttribute('aria-expanded', String(open))
}
$('#language').onclick = () => languages($('#languages').hidden)
$('#languages').onclick = (e) => {
  const item = e.target.closest('[data-locale]')
  if (!item) return
  vi = item.dataset.locale === 'vi'
  save('lang', item.dataset.locale)
  languages(false)
  $('#language').focus()
  render()
}
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.language')) languages(false)
})
document.addEventListener('focusin', (e) => {
  if (!e.target.closest('.language')) languages(false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#languages').hidden) {
    languages(false)
    $('#language').focus()
  }
})
window.addEventListener('pageshow', (e) => {
  if (e.persisted) {
    vi = saved('lang') === 'vi'
    render()
  }
})
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) showSeat()
})
// The host can switch while a friend is browsing the hub.
setInterval(() => {
  if (!document.hidden && !$('#resume').hidden) showSeat()
}, 15000)
window.addEventListener('storage', (e) => {
  if (e.key?.startsWith('seat.')) showSeat()
  if (['lang', 'avatar'].includes(e.key)) {
    vi = saved('lang') === 'vi'
    render()
  }
})

// Native scroll snapping preserves touch momentum and allows mid-scroll direction changes.
function arrows() {
  $('#prev').disabled = rail.scrollLeft < 2
  $('#next').disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 2
}
function pageBy(dir) {
  const step = rail.children[1].offsetLeft - rail.children[0].offsetLeft
  const count = mobile.matches
    ? 1
    : Math.max(1, Math.round((rail.clientWidth + parseFloat(getComputedStyle(rail).gap)) / step))
  rail.scrollBy({ left: dir * count * step, behavior: reduced.matches ? 'instant' : 'smooth' })
}
rail.addEventListener('scroll', arrows, { passive: true })
new ResizeObserver(arrows).observe(rail)
$('#prev').onclick = () => pageBy(-1)
$('#next').onclick = () => pageBy(1)
rail.addEventListener('keydown', (e) => {
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
  e.preventDefault()
  const index = Number(e.target.closest('button').dataset.index)
  rail.children[index + (e.key === 'ArrowLeft' ? -1 : 1)]?.focus()
})

// Sheet position is measured in pixels from its open position. Keep velocity on release.
const panel = $('.sheet')
// A phone's on-screen keyboard can cover part of the layout viewport.
function fitKeyboard() {
  const view = window.visualViewport
  if (!view || view.scale !== 1) return
  dialog.style.setProperty('--keyboard', Math.max(0, innerHeight - view.offsetTop - view.height) + 'px')
  dialog.style.setProperty('--available', Math.max(140, view.height - 14) + 'px')
  dialog.classList.toggle('shortView', view.height < 340)
  const active = document.activeElement
  if (dialog.open && active?.matches('input:not(#roomCode)')) {
    requestAnimationFrame(() => {
      if (active === document.activeElement) active.scrollIntoView({ block: 'nearest' })
    })
  }
}
window.visualViewport?.addEventListener('resize', fitKeyboard)
window.visualViewport?.addEventListener('scroll', fitKeyboard)
fitKeyboard()
let frame = 0,
  offset = 0,
  velocity = 0,
  drag = null,
  opener,
  keyboard = false
document.addEventListener('keydown', () => (keyboard = true), true)
document.addEventListener('pointerdown', () => (keyboard = false), true)
function draw() {
  const progress = Math.min(1, Math.max(0, offset / panel.offsetHeight))
  dialog.style.setProperty('--shade', (1 - progress) * 0.62)
  panel.style.opacity = mobile.matches && !reduced.matches ? '1' : String(1 - progress)
  panel.style.transform =
    reduced.matches && !drag
      ? 'none'
      : mobile.matches
        ? `translateY(${offset}px)`
        : `scale(${1 - 0.05 * progress})`
}
function settle(closing) {
  if (closing) cancelJoinTask()
  cancelAnimationFrame(frame)
  const target = closing ? panel.offsetHeight : 0
  let then = performance.now()
  const tick = (now) => {
    const dt = Math.min((now - then) / 1000, 0.034)
    then = now
    const k = reduced.matches ? 44 : closing ? 33 : 29
    if (keyboard) {
      offset = target
      velocity = 0
    }
    const distance = offset - target
    const v = velocity + k * distance
    const decay = Math.exp(-k * dt)
    offset = target + (distance + v * dt) * decay
    velocity = (velocity - k * v * dt) * decay
    draw()
    if (Math.abs(offset - target) > 0.4 || Math.abs(velocity) > 6) frame = requestAnimationFrame(tick)
    else {
      offset = target
      velocity = 0
      draw()
      if (closing) {
        dialog.close()
        content.replaceChildren()
        opener?.focus({ preventScroll: true })
      }
    }
  }
  frame = requestAnimationFrame(tick)
}
function show(markup, previews = false) {
  cancelJoinTask()
  languages(false)
  if (!dialog.open) opener = document.activeElement
  $('.upcoming').hidden = !previews
  content.hidden = previews
  dialog.setAttribute('aria-labelledby', previews ? 'coming' : 'sheetTitle')
  content.innerHTML = markup
  if (!dialog.open) dialog.showModal()
  panel.scrollTop = 0
  offset = panel.offsetHeight
  velocity = 0
  draw()
  settle(false)
}
const dismiss = () => settle(true)
$('#close').onclick = dismiss
dialog.oncancel = (e) => {
  e.preventDefault()
  dismiss()
}
dialog.onclick = (e) => {
  if (e.target === dialog) dismiss()
}
const handle = $('.handle')
handle.onpointerdown = (e) => {
  if (!e.isPrimary) return
  keyboard = false
  cancelAnimationFrame(frame)
  handle.setPointerCapture(e.pointerId)
  drag = { start: e.clientY - offset, last: e.clientY, time: e.timeStamp }
}
handle.onpointermove = (e) => {
  if (!drag || !e.isPrimary) return
  const y = e.clientY - drag.start
  offset = y < 0 ? y * 0.12 : y
  velocity = (1000 * (e.clientY - drag.last)) / Math.max(5, e.timeStamp - drag.time)
  drag.last = e.clientY
  drag.time = e.timeStamp
  draw()
}
handle.onpointercancel = handle.onpointerup = (e) => {
  if (!drag || !e.isPrimary) return
  if (e.timeStamp - drag.time > 50) velocity = 0
  drag = null
  const close =
    e.type === 'pointerup' && velocity > -350 && (offset > panel.offsetHeight * 0.42 || velocity > 550)
  velocity = Math.min(2200, Math.max(-2200, velocity))
  if (reduced.matches || e.type === 'pointercancel') velocity = 0
  settle(close)
}

function showPreviews() {
  show('', true)
  arrows()
}
rail.onclick = (e) => {
  const btn = e.target.closest('button')
  if (!btn) return
  const i = +btn.dataset.index
  const [name, en, vn, text, translated] = upcoming[i]
  show(`${poster(i, 'preview')}<div class="eyebrow">${t('Coming soon', 'Sắp ra mắt')} · ${t(en, vn)}</div>
  <h2 id="sheetTitle">${name}</h2><p>${t(text, translated)}</p>
  <button class="pill glass" id="back">${t('Back to games', 'Quay lại')}</button>`)
  $('#back').onclick = showPreviews
}
function showRules(id) {
  const name = window.partyGames[id].name
  show(`<h2 id="sheetTitle">${name}</h2>${window.partyGuide(id, vi)}
  <a class="pill lime" href="/${id}">${t('Play', 'Chơi')} ${name} ${icon('arrow-right')}</a>
  ${id === 'oddword' ? `<a class="pill glass" href="/pass.html">${icon('smartphone')}${t('Play on one device', 'Chơi chung một máy')}</a>` : ''}`)
}
let joinTask
function cancelJoinTask() {
  joinTask?.abort()
  joinTask = null
}
function beginJoinTask() {
  cancelJoinTask()
  joinTask = new AbortController()
  return joinTask.signal
}
$('#join').onclick = () => {
  show(`<h2 id="sheetTitle">${t('Join a room', 'Vào phòng')}</h2>
    <div id="joinMethods">
      <button id="joinCode" aria-controls="codeEntry" aria-pressed="false">${icon('hash')}${t('Enter code', 'Nhập mã')}</button>
      <button id="joinQR" aria-controls="scanEntry" aria-pressed="false">${icon('scan-qr-code')}${t('Scan QR', 'Quét mã QR')}</button>
    </div>
    <form id="codeEntry" hidden novalidate>
      <label for="roomCode">${t('5-character room code', 'Mã phòng gồm 5 ký tự')}</label>
      <div class="codeRow">
        <input id="roomCode" required placeholder="ABCDE" autocapitalize="characters" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="go" aria-describedby="error">
        <button type="submit" class="pill lime">${t('Continue', 'Tiếp tục')}${icon('arrow-right')}</button>
      </div>
      <p class="error" id="error" role="alert"></p>
    </form>
    <div id="scanEntry" hidden>
      <div class="finder">
        <video playsinline muted id="scanVideo" aria-label="${t('Camera preview', 'Hình ảnh camera')}"></video>
      </div>
      <div class="scanOptions">
        <p id="scanStatus" role="status"></p>
        <input type="file" id="scanFile" hidden accept="image/*">
        <button id="chooseQR" class="pill glass">${icon('image')}${t('Choose a photo', 'Chọn ảnh')}</button>
        <button data-a="retryCamera" class="pill glass" hidden>${icon('camera')}${t('Try camera again', 'Mở lại camera')}</button>
      </div>
    </div>`)
  const input = $('#roomCode')
  const codeButton = $('#joinCode')
  const qrButton = $('#joinQR')
  const form = $('#codeEntry')
  const scan = $('#scanEntry')
  const retry = $('[data-a=retryCamera]')
  const error = $('#error')
  const reset = () => {
    input.removeAttribute('aria-invalid')
    error.textContent = ''
  }
  function selectMethod(qr) {
    cancelJoinTask()
    reset()
    if (qr) input.blur()
    codeButton.setAttribute('aria-pressed', String(!qr))
    qrButton.setAttribute('aria-pressed', String(qr))
    form.hidden = qr
    scan.hidden = !qr
    panel.scrollTop = 0
    if (!qr) input.focus({ preventScroll: true })
  }

  // Check that the party is live before leaving the hub. An expired invitation
  // must never fall through to the default game's entry page.
  async function joinRoom(room) {
    const signal = beginJoinTask()
    const scanning = !scan.hidden
    if (scanning) {
      $('.finder').hidden = true
      $('#scanStatus').textContent = t('Checking room…', 'Đang kiểm tra phòng…')
    }
    let message
    try {
      const response = await fetch('/invite.svg?code=' + room, {
        method: 'HEAD',
        cache: 'no-store',
        signal,
      })
      if (signal.aborted) return
      if (response.ok) {
        location.assign('/?room=' + room)
        return
      }
      if (response.status === 404)
        message = t(
          'Room not found. Check the code or ask for a new invite.',
          'Không tìm thấy phòng. Kiểm tra mã hoặc xin lời mời mới.',
        )
    } catch {
      if (signal.aborted) return
    }
    message ||= t('Couldn’t check this room. Try again.', 'Không thể kiểm tra phòng. Hãy thử lại.')
    if (scanning) {
      $('#scanStatus').textContent = message
      retry.hidden = false
    } else {
      input.setAttribute('aria-invalid', 'true')
      error.textContent = message
    }
  }
  function read(file) {
    scanInvite(file, beginJoinTask(), joinRoom)
  }
  codeButton.onclick = () => selectMethod(false)
  qrButton.onclick = () => {
    if (!scan.hidden && !$('.finder').hidden) return
    selectMethod(true)
    read()
  }
  retry.onclick = () => read()
  $('#chooseQR').onclick = () => $('#scanFile').click()
  $('#scanFile').onchange = (e) => {
    const file = e.target.files[0]
    if (file && !scan.hidden) read(file)
    e.target.value = ''
  }
  input.oninput = () => {
    cancelJoinTask()
    const value = input.value.trim()
    input.value = inviteCode(value) || value.replace(/[\s-]/g, '').toUpperCase()
    reset()
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    const room = inviteCode(input.value)
    if (!room) {
      input.setAttribute('aria-invalid', 'true')
      error.textContent = t(
        'Use 5 letters or digits, excluding I, O, 0 and 1.',
        'Nhập 5 chữ hoặc số, không dùng I, O, 0 và 1.',
      )
      input.focus({ preventScroll: true })
      return
    }
    reset()
    joinRoom(room)
  }
}

$('#profile').onclick = () => identitySheet(false)
$('#create').onclick = () => identitySheet(true)
// Keep the unfinished name across a language or avatar change on this page only.
let partyDraft = ''
window.addEventListener('pagehide', () => {
  cancelJoinTask()
  if ($('#joinMethods')) {
    dialog.close()
    content.replaceChildren()
  }
  partyDraft = ''
})
function identitySheet(creating) {
  let choice = saved('avatar', '10')
  const title = creating ? t('Create a room', 'Tạo phòng') : t('Your profile', 'Hồ sơ của bạn')
  const submit = creating ? t('Create room', 'Tạo phòng') : t('Save profile', 'Lưu hồ sơ')
  const party = creating
    ? `<label for="partyName">${t('Party name', 'Tên phòng')} <span>${t('(optional)', '(không bắt buộc)')}</span></label>
      <input id="partyName" maxlength="32" autocomplete="off" enterkeyhint="go" placeholder="${t('Friday game night', 'Tối thứ Sáu')}">`
    : ''
  show(`<h2 id="sheetTitle">${title}</h2>
    <form novalidate>
    ${creating ? `<p class="partyHint">${t('Invite your friends, then pick a game together.', 'Mời bạn bè rồi cùng chọn trò chơi.')}</p>` : ''}
    <label for="nickname">${t('Nickname', 'Biệt danh')}</label>
    <input id="nickname" maxlength="18" autocomplete="nickname" ${creating ? 'required' : ''} aria-describedby="error" placeholder="${t('Enter your name', 'Nhập tên của bạn')}">
    <p class="error" id="error" role="alert"></p>
    ${party}
    <div class="avatarPicker"><div class="portraits"></div></div>
    <button type="submit" class="pill lime">${submit}${creating ? icon('arrow-right') : ''}</button></form>`)
  const field = $('#nickname')
  const partyField = $('#partyName')
  if (partyField) {
    partyField.value = partyDraft
    partyField.oninput = () => {
      partyDraft = partyField.value
    }
  }
  field.value = saved('nickname')
  field.oninput = () => {
    field.removeAttribute('aria-invalid')
    $('#error').textContent = ''
  }
  const photo = choice.startsWith('data:image/jpeg;base64,') ? choice : null
  portraitPicker($('.portraits'), choice, (ids) => {
    const values = ids.map(String)
    if (photo) values.unshift(photo)
    for (const value of values) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.dataset.avatar = value.length > 2 ? 'photo' : value
      btn.setAttribute(
        'aria-label',
        value.length > 2 ? t('Your photo', 'Ảnh của bạn') : t(...portraits[Number(value)]),
      )
      btn.setAttribute('aria-pressed', String(value === choice))
      btn.append(avatar(value))
      btn.onclick = () => {
        choice = value
        $('.portraits [aria-pressed=true]')?.setAttribute('aria-pressed', 'false')
        btn.setAttribute('aria-pressed', 'true')
      }
      $('.portraits').append(btn)
    }
  })
  $('form').onsubmit = (e) => {
    e.preventDefault()
    if (creating && !field.value.trim()) {
      $('#error').textContent = t('Enter your nickname.', 'Nhập biệt danh của bạn.')
      field.setAttribute('aria-invalid', 'true')
      field.focus()
      return
    }
    if (creating) {
      // Keep the request in this tab. Save the new profile only after the room opens.
      try {
        sessionStorage.setItem(
          'oddword.create',
          JSON.stringify({
            mode: 'hub',
            name: field.value.trim(),
            partyName: partyField.value.trim(),
            avatar: choice.startsWith('data:') ? choice : Number(choice),
          }),
        )
      } catch {
        $('#error').textContent = t(
          'Allow storage in this tab to create a room.',
          'Hãy cho phép lưu dữ liệu trong thẻ này để tạo phòng.',
        )
        return
      }
      partyDraft = ''
      dialog.close()
      location.assign('/?create=1')
      return
    }
    if (!save('nickname', field.value.trim()) || !save('avatar', choice)) {
      $('#error').textContent = t(
        'Allow browser storage to save your profile.',
        'Cho phép lưu dữ liệu để lưu hồ sơ.',
      )
      return
    }
    $('#profile').replaceChildren(avatar(choice))
    dismiss()
    notify(t('Profile saved', 'Đã lưu hồ sơ'))
  }
}
let timeout
function notify(message) {
  clearTimeout(timeout)
  $('#notice').textContent = message
  timeout = setTimeout(() => $('#notice').classList.remove('visible'), 2300)
  $('#notice').classList.add('visible')
}
async function share() {
  const url = location.origin + '/'
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Party Games', url })
      return
    } catch (e) {
      if (e.name === 'AbortError') return
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    notify(t('Link copied', 'Đã sao chép liên kết'))
  } catch {
    show(
      `<h2 id="sheetTitle">${t('Share with friends', 'Chia sẻ với bạn bè')}</h2><label for="url">${t('Copy this link', 'Sao chép liên kết')}</label><input id="url" readonly>`,
    )
    $('#url').value = url
    $('#url').select()
  }
}
render()
