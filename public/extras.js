// Individual display preferences never change what other players see.
const palettes = [
  ['midnight', 'Midnight', 'Đêm tím', '#24104c', '#7540da', '#ffce35'],
  ['lagoon', 'Lagoon', 'Biển xanh', '#043550', '#007184', '#60ebde'],
  ['sunset', 'Sunset', 'Hoàng hôn', '#471732', '#b33255', '#ffaf67'],
  ['forest', 'Forest', 'Rừng xanh', '#07362f', '#146844', '#bee66d'],
]
function gamePalettes() {
  const signature = {
    'midnight-manor': ['Candlelight', 'Ánh nến', '#280d17', '#701b2a', '#f4cf8b'],
    'double-trouble': ['Hot ink', 'Mực đỏ', '#170e15', '#f42b68', '#ffcd3a'],
    werewolf: ['Moonrise', 'Trăng lên', '#051417', '#86e3bc', '#eabc71'],
    'starfall-crew': ['Orbit', 'Quỹ đạo', '#061226', '#6ce4ff', '#ff994c'],
  }[gameMode()]
  return signature ? [['midnight', ...signature], ...palettes.slice(1)] : palettes
}
function applyTheme(id) {
  const colors = gamePalettes()
  const theme = colors.find((item) => item[0] === id) || colors[0]
  document.documentElement.dataset.theme = theme[0]
  $('meta[name=theme-color]')?.setAttribute('content', theme[3])
}
function themePicker() {
  show(
    'themes',
    t('Color theme', 'Màu giao diện'),
    `<div class="paletteGrid">${gamePalettes()
      .map(([id, en, vi, bg, accent, sun]) => {
        const active = document.documentElement.dataset.theme === id
        return button(
          'theme',
          `<span class="swatches" style="background:${bg}"><i style="background:${accent}"></i><i style="background:${sun}"></i></span><span>${t(en, vi)}</span>${active ? icon('circle-check', 20) : ''}`,
          'palette ' + (active ? 'chosen' : ''),
          id,
          `aria-pressed="${active}"`,
        )
      })
      .join('')}</div>`,
  )
}
const photoCache = new Map()
function unpackPhotos(items) {
  for (const item of items || []) {
    if (item.avatar === '@' + item.id) item.avatar = photoCache.get(item.id) ?? 0
  }
}
function saveIdentity(name, image) {
  nickname = name
  avatar = image
  try {
    preferences.nickname = name
    preferences.avatar = image
  } catch {}
}
let profileDraft
function profileEditor(person) {
  profileDraft = { id: person?.id, avatar: person?.avatar ?? avatar }
  const editing = !!person
  show(
    editing ? 'profile' : 'avatars',
    editing ? t('Edit profile', 'Sửa hồ sơ') : t('Choose your avatar', 'Chọn ảnh đại diện'),
    `<div class="stack profileEditor">
    <div class="row"><div id="previewFace">${face(profileDraft.avatar, 58)}</div>
    ${editing ? `<label class="grow">${t('Nickname', 'Biệt danh')}<input id="profileName" autocomplete="nickname" value="${esc(person.name)}" maxlength="18"></label>` : `<b class="grow">${esc(nickname) || t('Your profile', 'Hồ sơ của bạn')}</b>`}</div>
    <input type="file" id="photoFile" accept="image/*" hidden>
    ${button('photo', icon('image', 20) + t('Choose a photo', 'Chọn ảnh'), 'btn full')}
    <p class="small center">${t('Everyone in the room can see your picture.', 'Mọi người trong phòng sẽ thấy ảnh của bạn.')}</p>
    <div class="avatars"></div>
    ${!editing && !shared && location.origin === partyOrigin ? button('importProfile', t('Import old Oddword profile', 'Nhập hồ sơ Oddword cũ'), 'textLink') : ''}
    ${editing ? button('saveProfile', icon('check') + t('Save changes', 'Lưu thay đổi'), 'btn sun full') : ''}</div>`,
  )
  portraitPicker($('.profileEditor .avatars'), profileDraft.avatar, (ids) => {
    $('.profileEditor .avatars').innerHTML = ids
      .map((i) =>
        button(
          'avatar',
          face(i, Math.min(62, innerWidth * 0.145)),
          i === profileDraft.avatar ? 'on' : '',
          i,
          tip(t(...portraits[i])) + ' aria-pressed="' + (i === profileDraft.avatar) + '"',
        ),
      )
      .join('')
  })
  $('#photoFile').onchange = (e) => {
    if (e.target.files[0]) choosePhoto(e.target.files[0])
    e.target.value = ''
  }
}
function selectPortrait(image) {
  if (modal === 'avatars') {
    saveIdentity(nickname, image)
    closeModal()
    return render()
  }
  if (modal !== 'profile') return
  profileDraft.avatar = image
  $('#previewFace').innerHTML = face(image, 58)
  for (const b of dialog.querySelectorAll('[data-a="avatar"]')) {
    const chosen = Number(b.dataset.v) === image
    b.classList.toggle('on', chosen)
    b.setAttribute('aria-pressed', String(chosen))
  }
}
async function choosePhoto(file) {
  const draft = profileDraft
  const picker = $('#photoFile')
  const save = $('[data-a=saveProfile]')
  if (save) save.disabled = true
  const image = new Image()
  try {
    if (
      file.size > 20 * 1024 * 1024 ||
      !/^image\/(png|jpe?g|gif|webp|heic|heif|avif|bmp)$/i.test(file.type)
    )
      throw Error()
    image.src = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = reject
      reader.readAsDataURL(file)
    })
    await image.decode()
    if (!picker.isConnected || draft !== profileDraft) return
    // Center crop to a thumbnail and discard the original and its metadata.
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 144
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff8e7'
    ctx.fillRect(0, 0, 144, 144)
    const w = image.naturalWidth,
      h = image.naturalHeight,
      side = Math.min(w, h)
    ctx.drawImage(image, (w - side) / 2, (h - side) / 2, side, side, 0, 0, 144, 144)
    for (const quality of [0.82, 0.62, 0.4]) {
      const jpeg = canvas.toDataURL('image/jpeg', quality)
      if (jpeg.length <= 24000) return selectPortrait(jpeg)
    }
    throw Error()
  } catch {
    if (picker.isConnected)
      toast(t('Choose a readable image under 20 MB.', 'Chọn ảnh hợp lệ dưới 20 MB.'))
  } finally {
    if (save) save.disabled = false
  }
}
function saveProfile() {
  const changes = { name: $('#profileName').value.trim(), avatar: profileDraft.avatar }
  if (shared) {
    try {
      table.act(table.player(profileDraft.id), 'profile', changes)
      closeModal()
      renderShared()
    } catch (e) {
      error(e.message)
    }
    return
  }
  doAction('profile', changes, () => {
    if (modal === 'profile') closeModal()
  })
}
function animateEvent(kind, person) {
  const node = document.createElement('div')
  node.className = 'eventBanner ' + kind
  node.setAttribute('role', 'status')
  const vote = kind === 'ballot'
  if (kind === 'shield')
    node.innerHTML = `<span class="shieldMark">${icon('shield-check', 31)}</span><span>${esc(person.savedName)} ${t('was protected!', 'đã được bảo vệ!')}</span>`
  else if (vote)
    node.innerHTML = `<span class="ballotBox">${icon('check', 17, 3)}</span>${t('Vote submitted', 'Đã gửi phiếu')}`
  else
    node.innerHTML = `<span class="launch">${face(person.avatar, 48)}</span><span>${esc(person.name)} ${kind === 'kick' ? t('was removed', 'đã rời phòng') : t('was voted out', 'đã bị loại')}</span>`
  $('.eventBanner')?.remove()
  document.body.append(node)
  setTimeout(() => node.remove(), vote ? 1000 : 1950)
}
function celebrateWin() {
  const victory = $('.victory')
  if (!victory || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const shower = document.createElement('span')
  shower.className = 'confetti'
  shower.setAttribute('aria-hidden', 'true')
  for (let i = 0; i < 24; i++) {
    const piece = document.createElement('i')
    piece.style.left = ((i + 0.5) * 100) / 24 + '%'
    piece.style.animationDelay = ((i * 293) % 560) + 'ms'
    shower.append(piece)
  }
  victory.prepend(shower)
  setTimeout(() => shower.remove(), 2000)
}
// Mark daybreak once per transition. This is independent of the role, the
// number of wolves and the order in which private choices arrived.
function daybreak() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden || !$('.nv-dawn')) return
  const banner = document.createElement('div')
  banner.className = 'daybreak'
  banner.setAttribute('aria-hidden', 'true')
  const village = gameMode() === 'werewolf'
  banner.innerHTML = `<span class="horizon"><i></i></span><span><small>${t('Day ', 'Ngày ') + S.round}</small><b>${village ? t('The village wakes', 'Dân làng thức giấc') : t('Morning at the manor', 'Bình minh ở dinh thự')}</b></span>`
  document.body.append(banner)
  setTimeout(() => banner.remove(), 2350)
}
let localCardOpen = false
function animateOptions(previous) {
  for (const card of document.querySelectorAll('.settings [data-a=toggle][aria-pressed]')) {
    const key = card.dataset.v
    if (previous[key] !== S.options[key]) card.classList.add('roleChanged')
  }
}
function animateRound(prev) {
  if (S.phase === 'lobby' && prev?.phase === 'lobby') animateOptions(prev.options)
  const entered = S.game !== prev?.game || S.phase !== prev?.phase || !!S.runoff !== !!prev?.runoff
  const board = $('.board')
  if (entered) {
    board?.classList.add('enterPhase')
    $('.quirkTray')?.remove()
    $('.daybreak')?.remove()
    if (prev?.phase === 'night' && S.phase === 'discuss') daybreak()
  }
  if ((S.secret?.power && !prev?.secret?.power) || (S.secret?.scan && !prev?.secret?.scan))
    $('.powerStatus')?.classList.add('powerPlayed')
  if (shared) {
    if (revealed && !localCardOpen) {
      if (S.phase === 'vote') board?.classList.add('enterPhase')
      $('.secret')?.classList.add('justOpened')
    }
    localCardOpen = revealed
  }
  // Pass & play shares its history array between snapshots. Use the phase boundary instead.
  const last = S.history?.at(-1)
  if (
    entered &&
    prev?.phase === 'vote' &&
    S.phase !== 'vote' &&
    last?.type !== 'night' &&
    last?.round === S.round
  ) {
    if (last.savedName) animateEvent('shield', last)
    else if (last.name) animateEvent('ejection', last)
  }
  if (S.phase === 'vote' && !entered && !shared) {
    const count = (state) => state.players.filter((p) => p.alive && p.voted).length
    if (me.voted && !prev.players.find((p) => p.id === S.me)?.voted) animateEvent('ballot')
    if (count(S) > count(prev)) $('.phase-vote > .between .chip')?.classList.add('voteCounted')
  }
  const progress = $('.caseProgress')
  if (progress && !entered && prev) {
    const count = Number(progress.getAttribute('aria-valuenow'))
    const earlier = prev.players.filter(
      (p) =>
        p.alive &&
        (S.phase === 'clues'
          ? prev.clues.some((c) => c.id === p.id && c.round === S.round)
          : S.phase === 'vote'
            ? p.voted
            : p.ready),
    ).length
    if (count > earlier) progress.querySelectorAll('i')[count - 1]?.classList.add('fresh')
  }
  if (entered && S.phase === 'end' && S.winner !== 'draw') celebrateWin()
  if (S.rolesRevealed && !prev?.rolesRevealed) $('#roster')?.classList.add('showAwards')
  if (S.turn && prev?.turn !== S.turn)
    $('.speaker, .localBoard .phase-clues > .center')?.classList.add('newSpeaker')
}

const quirks = new Map([
  ['eyes', ['👀', 'Side-eye', 'Liếc nhìn']],
  ['laugh', ['😂', 'Too funny', 'Cười xỉu']],
  ['shush', ['🤫', 'Shhh!', 'Suỵt!']],
  ['shock', ['😱', 'No way!', 'Không thể nào!']],
  ['think', ['🤔', 'Suspicious…', 'Đáng nghi…']],
  ['bluff', ['🤥', 'Nice bluff!', 'Xạo ghê!']],
  ['hype', ['🔥', 'On fire!', 'Cháy quá!']],
  ['popcorn', ['🍿', 'Here for the drama', 'Hóng drama']],
  ['applause', ['👏', 'Bravo!', 'Vỗ tay!']],
  ['dizzy', ['😵‍💫', 'I’m lost', 'Rối quá!']],
  ['sweat', ['😅', 'That was close', 'Hú hồn!']],
  ['mindblown', ['🤯', 'Mind blown!', 'Không ngờ luôn!']],
])
let nextQuirk = 0
let moreQuirks = false
const quirkPhase = () => S?.phase === 'discuss' || S?.phase === 'clues'
const canReact = () => quirkPhase() && (shared || (me?.alive && S.turn !== me.id))

function discussionQuirks() {
  if (!canReact()) return ''
  const reactions = [...quirks].slice(moreQuirks ? 6 : 0, moreQuirks ? 12 : 6)
  const label = moreQuirks
    ? t('Previous reactions', 'Cảm xúc trước')
    : t('More reactions', 'Thêm cảm xúc')
  const arrow = icon(moreQuirks ? 'chevron-left' : 'chevron-right', 19, 3)
  return `<div class="quirks" role="group" aria-label="${t('Quick reactions', 'Thả cảm xúc')}">${reactions.map(([kind, [emoji, en, vi]]) => button('quirk', emoji, '', kind, tip(t(en, vi)))).join('')}${button('moreQuirks', arrow, 'quirkPager', '', tip(label))}</div>`
}
function flipQuirks() {
  const row = $('.quirks')
  if (!row || !canReact()) return
  moreQuirks = !moreQuirks
  row.outerHTML = discussionQuirks()
  $('.quirkPager').focus({ preventScroll: true })
}
function sendQuirk(kind) {
  if (!canReact() || !quirks.has(kind) || Date.now() < nextQuirk) return
  nextQuirk = Date.now() + (shared ? 450 : 1600)
  if (shared) return showQuirk({ kind })
  if (socket.connected) doAction('quirk', kind)
}
function showQuirk({ id, kind }) {
  if (!quirkPhase() || !quirks.has(kind) || document.hidden) return
  const person = shared ? null : player(id)
  if (!shared && !person?.alive) return
  const [emoji, en, vi] = quirks.get(kind)
  let tray = $('.quirkTray')
  if (!tray) {
    tray = document.createElement('div')
    tray.className = 'quirkTray'
    tray.setAttribute('role', 'status')
    tray.setAttribute('aria-atomic', 'false')
  }
  const host = dialog.open ? dialog : document.body
  if (tray.parentNode !== host) host.append(tray)
  // Keep clues readable even if a crowded room reacts all at once.
  const limit = S.phase === 'clues' ? 1 : 3
  while (tray.childElementCount >= limit) tray.firstElementChild.remove()
  const pop = document.createElement('div')
  pop.className = 'quirkPop'
  pop.dataset.kind = kind
  // Match the sticker with a little gesture from the sender's portrait.
  if (person) {
    const seat = [...document.querySelectorAll('.seat')].find((b) => b.dataset.v === person.id)
    for (const portrait of [
      seat?.querySelector('.seatFace'),
      document.getElementById('portrait-' + person.id),
    ]) {
      if (!portrait) continue
      portrait.dataset.kind = kind
      setTimeout(() => delete portrait.dataset.kind, 1150)
    }
  }
  pop.innerHTML = `${person ? face(person.avatar, 30) + '<b>' + esc(person.name) + '</b>' : ''}<span role="img" aria-label="${esc(t(en, vi))}">${emoji}</span>`
  tray.append(pop)
  setTimeout(() => {
    pop.remove()
    if (!tray.childElementCount) tray.remove()
  }, 1850)
}

// Both windows check their peer's origin. Never import room credentials or arbitrary storage.
let importWindow
function importProfile() {
  if (location.origin !== partyOrigin || S || shared) return
  importWindow = window.open(oldOrigin + '/move.html', '_blank', 'popup,width=410,height=550')
  if (!importWindow)
    toast(t('Allow pop-ups to import your profile.', 'Cho phép cửa sổ bật lên để nhập hồ sơ.'))
}
window.addEventListener('message', (event) => {
  if (
    !importWindow ||
    event.source !== importWindow ||
    event.origin !== oldOrigin ||
    event.data?.type !== 'oddword-profile' ||
    S ||
    modal !== 'avatars'
  )
    return
  importWindow.close()
  importWindow = null
  try {
    const values = event.data.values
    for (const key of [
      'nickname',
      'avatar',
      'lang',
      'words',
      'sound',
      'theme',
      'spotBest',
      'oddword.gameDefaults.v1',
    ]) {
      if (typeof values[key] === 'string') preferences.setItem(key, values[key])
    }
    location.reload()
  } catch {
    toast(t('Allow browser storage to import your profile.', 'Bật bộ nhớ trình duyệt để nhập hồ sơ.'))
  }
})
