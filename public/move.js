// Copy between windows without putting profile data in URLs, cookies or server storage.
const destination = 'https://partygames.us.com'
const details = document.querySelector('#details')
const copy = document.querySelector('#copy')
const cancel = document.querySelector('#cancel')
cancel.onclick = () => window.close()
if (window.opener && location.origin === 'https://oddword-party.onrender.com') {
  const values = {}
  try {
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
      const value = localStorage.getItem(key)
      if (value !== null) values[key] = value
    }
  } catch {}
  const vi = values.lang === 'vi'
  document.documentElement.lang = vi ? 'vi' : 'en'
  cancel.textContent = vi ? 'Đóng' : 'Close'
  if (!Object.keys(values).length) {
    details.textContent = vi
      ? 'Không tìm thấy hồ sơ cũ trên trình duyệt này.'
      : 'No saved profile found. Try the browser you used to play Oddword.'
  } else {
    const name = values.nickname ? ' (' + values.nickname + ')' : ''
    details.textContent = vi
      ? 'Sao chép hồ sơ' +
        name +
        ' và cài đặt sang partygames.us.com trên trình duyệt này? Cài đặt mới sẽ bị thay thế.'
      : 'Copy your profile' +
        name +
        ' and settings to partygames.us.com in this browser? This replaces matching settings there.'
    copy.hidden = false
    copy.textContent = vi ? 'Sao chép hồ sơ' : 'Copy profile'
    copy.onclick = () => {
      window.opener.postMessage({ type: 'oddword-profile', values }, destination)
      copy.disabled = true
    }
  }
}
