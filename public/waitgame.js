// This puzzle uses the illustration sheet only. It never reads the room or sends a message.
const spotting = { streak: 0, best: 0 }
function shuffleFaces() {
  const pick = (n) => Math.floor(Math.random() * n)
  const same = pick(portraits.length)
  const odd = (same + 1 + pick(portraits.length - 1)) % portraits.length
  spotting.index = pick(5)
  spotting.faces = Array(5).fill(same)
  spotting.faces[spotting.index] = odd
}

function waitGame() {
  if (!spotting.faces) {
    try {
      spotting.best = Number(preferences.spotBest) || 0
    } catch {}
    shuffleFaces()
  }
  const { streak, best, index, faces } = spotting
  const title = t(
    ...({
      'midnight-manor': ['Spot the intruder', 'Tìm kẻ đột nhập'],
      werewolf: ['Spot the wolf', 'Tìm sói'],
      'double-trouble': ['Break the code', 'Giải mật mã'],
    }[gameMode()] || ['Spot the spy', 'Tìm gián điệp']),
  )
  const run = t('Streak', 'Chuỗi đúng')
  const record = t('Best', 'Kỷ lục')
  const options = faces
    .map((n, i) =>
      button(
        'spot',
        face(n, 52),
        i === index ? 'oddOne' : '',
        i,
        `aria-label="${i + 1}. ${esc(t(...portraits[n]))}"`,
      ),
    )
    .join('')
  return `<section class="spotGame" aria-label="${title}">
    <div class="spotHead">
      <b>${title}</b>
      <span class="spotScore" ${tip(run + ' ' + streak)}>${icon('sparkles', 15)}<b class="streak">${streak}</b></span>
      <span class="spotBest" ${tip(record + ' ' + best)}>${icon('trophy', 15)}${best}</span>
    </div>
    <p class="spotPrompt" role="status">${t('Solo · Tap the odd face', 'Chơi riêng · Chạm vào mặt khác biệt')}</p>
    <div class="spotFaces">${options}</div>
  </section>`
}

function playWaitGame(b) {
  const board = b.closest('.spotGame')
  if (!board?.isConnected) return
  const i = Number(b.dataset.v)
  const hit = i === spotting.index
  const keyboard = b.matches(':focus-visible')
  spotting.streak = hit ? spotting.streak + 1 : 0
  if (spotting.streak > spotting.best) {
    spotting.best = spotting.streak
    try {
      preferences.spotBest = String(spotting.best)
    } catch {}
  }
  shuffleFaces()
  const milestone = hit && spotting.streak % 5 === 0
  const msg = !hit
    ? t('Missed! Try the next set.', 'Trượt rồi! Thử tiếp nhé.')
    : milestone
      ? t(
          spotting.streak + ' in a row! Sharp eyes!',
          'Đúng ' + spotting.streak + ' lần liên tiếp! Tinh mắt quá!',
        )
      : t('Got it! Find the next one.', 'Đúng rồi! Tìm tiếp nào.')
  // Replace only the puzzle, so an incoming turn always takes priority.
  const container = board.parentElement
  board.outerHTML = waitGame()
  const next = container.querySelector('.spotGame')
  next.querySelector('.spotPrompt').textContent = msg
  next.classList.add(hit ? 'spotHit' : 'spotMiss')
  if (milestone) next.classList.add('spotMilestone')
  const tapped = next.querySelectorAll('button')[i]
  tapped.classList.add('spotTapped')
  if (keyboard) tapped.focus({ preventScroll: true })
}
