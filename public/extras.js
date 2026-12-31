// Individual display preferences never change what other players see.
const palettes = [
  ['midnight', 'Midnight', 'Đêm tím', '#24104c', '#7540da', '#ffce35'],
  ['lagoon', 'Lagoon', 'Biển xanh', '#043550', '#007184', '#60ebde'],
  ['sunset', 'Sunset', 'Hoàng hôn', '#471732', '#b33255', '#ffaf67'],
  ['forest', 'Forest', 'Rừng xanh', '#07362f', '#146844', '#bee66d'],
]
function applyTheme(id) {
  const theme = palettes.find((item) => item[0] === id) || palettes[0]
  document.documentElement.dataset.theme = theme[0]
  $('meta[name=theme-color]')?.setAttribute('content', theme[3])
}
function themePicker() {
  show(
    'themes',
    t('Color theme', 'Màu giao diện'),
    `<div class="paletteGrid">${palettes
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
    <div class="avatars">${portraits.map((item, i) => button('avatar', face(i, Math.min(62, innerWidth * 0.145)), i === profileDraft.avatar ? 'on' : '', i, tip(t(...item)) + ' aria-pressed="' + (i === profileDraft.avatar) + '"')).join('')}</div>
    ${editing ? button('saveProfile', icon('check') + t('Save changes', 'Lưu thay đổi'), 'btn sun full') : ''}</div>`,
  )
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
  node.innerHTML = vote
    ? `<span class="ballotBox">${icon('check', 17, 3)}</span>${t('Vote submitted', 'Đã gửi phiếu')}`
    : `<span class="launch">${face(person.avatar, 48)}</span><span>${esc(person.name)} ${kind === 'kick' ? t('was removed', 'đã rời phòng') : t('was voted out', 'đã bị loại')}</span>`
  $('.eventBanner')?.remove()
  document.body.append(node)
  setTimeout(() => node.remove(), vote ? 1000 : 1950)
}
function animateRound(prev) {
  if (!prev || S.game !== prev.game || S.phase !== prev.phase || !!S.runoff !== !!prev.runoff)
    $('.board')?.classList.add('enterPhase')
  if (prev && S.history?.length > prev.history?.length && S.history.at(-1)?.name)
    animateEvent('ejection', S.history.at(-1))
  if (S.rolesRevealed && !prev?.rolesRevealed) $('#roster')?.classList.add('showAwards')
  if (S.turn && prev?.turn !== S.turn) $('.speaker')?.classList.add('newSpeaker')
}
