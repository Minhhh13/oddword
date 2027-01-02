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
      if (
        url.origin !== location.origin &&
        ![
          'https://partygames.us.com',
          'https://www.partygames.us.com',
          'https://oddword-party.onrender.com',
        ].includes(url.origin)
      )
        return null
      value = url.searchParams.get('room') || ''
    } catch {
      return null
    }
  }
  return /^[A-HJ-NP-Z2-9]{5}$/i.test(value) ? value.toUpperCase() : null
}
async function scanInvite(file, signal, accept) {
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
    accept(room)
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
