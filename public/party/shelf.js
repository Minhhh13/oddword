// The same lineup is navigable from the public portal and the connected room.
window.partyShelf = (vi, partyStatus = '') => {
  const t = (en, vn) => (vi ? vn : en)
  const { oddword } = window.partyGames
  const guest = partyStatus === 'guest'
  const icon = (name) => `<svg aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`
  const game = (id, attrs, inner) =>
    partyStatus
      ? `<button type="button" data-a="pickGame" data-v="${id}" ${guest ? 'disabled' : ''} ${attrs}>${inner}</button>`
      : `<a href="/${id}" ${attrs}>${inner}</a>`
  const play = guest
    ? icon('clock-3')
    : '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M5 4.7c0-2 1.9-3.1 3.6-2.1l12.1 7.3c1.7 1 1.7 3.2 0 4.2L8.6 21.4C6.9 22.4 5 21.3 5 19.3Z"/></svg>'
  const label = guest ? t('Waiting for host', 'Chờ chủ phòng') : t('Play now', 'Chơi ngay')
  const count = (info) => info.min + t('–20 players', '–20 người')
  const time = (info) => info.time + t(' min', ' phút')
  const extra = partyStatus
    ? ''
    : `<div class="pgExtras">
    <button type="button" id="soon" aria-haspopup="dialog">${t('Coming soon', 'Sắp ra mắt')}${icon('chevron-right')}</button>
    <button type="button" id="share" aria-label="${t('Share with friends', 'Chia sẻ với bạn bè')}" title="${t('Share with friends', 'Chia sẻ với bạn bè')}">${icon('link')}</button>
  </div>`
  const infoButton = (id, hero = false) => {
    const label = t('How to play', 'Cách chơi')
    const fullLabel = label + ' ' + window.partyGames[id].name
    return `<button type="button" class="${hero ? 'heroInfo' : 'gameInfo'}" ${hero && !partyStatus ? 'id="rules"' : ''} data-a="gameGuide" data-v="${id}" aria-haspopup="dialog" aria-label="${fullLabel}" title="${fullLabel}">${icon('info')}${hero ? '<span>' + label + '</span>' : ''}</button>`
  }
  const library = Object.entries(window.partyGames)
    .filter(([id]) => id !== 'oddword')
    .map(
      ([id, g]) =>
        `<div class="gameCell">${infoButton(id)}${game(
          id,
          'class="tile gameLink"',
          `
      <span class="gameArt"><img src="/party/${id}.webp" alt="" width="1024" height="512">
        ${guest ? '' : '<span>' + icon('arrow-up-right') + '</span>'}
      </span>
      <b>${g.name}</b><small>${count(g)} · ${time(g)}</small>`,
        )}</div>`,
    )
    .join('')
  return `<div class="pgShelf">
    <div class="pgLineup">
      <section class="feature" aria-labelledby="game-title">
        <img class="art" src="/party/hero.webp" alt="" fetchpriority="high" width="1942" height="809">
        <div class="hero-body">
          <h1 id="game-title">Oddword</h1>
          <p>${oddword.hook[vi ? 1 : 0]}</p>
          <div class="pgFacts">
            <span>${icon('users-round')}${count(oddword)}</span><i></i>
            <span>${icon('clock-3')}${time(oddword)}</span>
          </div>
          <div class="actions">
            ${game('oddword', 'class="pgPlay" id="play"', play + '<span>' + label + '</span>')}
            ${infoButton('oddword', true)}
          </div>
        </div>
      </section>
      <section class="library" aria-labelledby="games-title">
        <div class="pgHeading"><h2 id="games-title">${t('More games', 'Trò chơi khác')}</h2>${extra}</div>
        <div id="playable">${library}</div>
      </section>
    </div>
  </div>`
}

// Short guides stay local to the reader, even in a connected party.
window.partyGuide = (id, vi) => {
  const t = (en, vn) => (vi ? vn : en)
  const g = window.partyGames[id]
  const steps = {
    oddword: [
      [
        t('Check your word', 'Xem từ bí mật'),
        t(
          'Most players share a word. The spy gets a related one. You might have “beach” while someone else has “pool”.',
          'Đa số nhận cùng một từ. Gián điệp nhận từ gần nghĩa. Ví dụ, bạn nhận “bãi biển”, người khác nhận “hồ bơi”.',
        ),
      ],
      [
        t('Give one clue', 'Gợi ý một lần'),
        t(
          'Speak or type a hint without saying your word. “Swimming” could fit both. “Waves” gives more away.',
          'Nói hoặc nhập gợi ý mà không nhắc đến từ của bạn. “Bơi” hợp với cả hai từ. “Sóng” sẽ tiết lộ nhiều hơn.',
        ),
      ],
      [
        t('Vote out the spy', 'Tìm gián điệp'),
        t(
          'Compare clues and vote someone out, or skip. Civilians win by catching the spies before the spies equal them in number.',
          'So sánh gợi ý rồi bỏ phiếu loại một người hoặc bỏ qua. Dân thường cần tìm hết gián điệp trước khi hai phe bằng số người.',
        ),
      ],
    ],
    'midnight-manor': [
      [
        t('Read your role', 'Xem vai của bạn'),
        t(
          'Murderers know each other. The guests must work out who is lying. Keep your role card private.',
          'Các sát nhân biết nhau. Khách trong dinh thự phải tìm ra ai đang nói dối. Hãy giữ kín lá bài của bạn.',
        ),
      ],
      [
        t('Act at midnight', 'Hành động lúc nửa đêm'),
        t(
          'Murderers pick a victim. The Doctor can save a guest and the Detective can investigate one. Make your choice in secret.',
          'Sát nhân chọn nạn nhân. Bác sĩ có thể cứu một người, còn Thám tử có thể điều tra một người. Hãy bí mật chọn mục tiêu.',
        ),
      ],
      [
        t('Compare stories at dawn', 'Đối chiếu lời khai'),
        t(
          'Read your report, discuss alibis and vote. Guests win by removing every murderer. Murderers win once they make up half the survivors.',
          'Đọc báo cáo, thảo luận chứng cứ ngoại phạm rồi bỏ phiếu. Khách thắng khi loại hết sát nhân. Sát nhân thắng khi chiếm ít nhất một nửa số người còn sống.',
        ),
      ],
    ],
    'double-trouble': [
      [
        t('Two spies, one word', 'Hai gián điệp, một từ'),
        t(
          'The spies share a word but don’t know each other. Everyone else has a similar word. Take turns giving clues.',
          'Hai gián điệp nhận cùng một từ nhưng không biết nhau. Những người khác nhận một từ gần nghĩa. Lần lượt đưa ra gợi ý.',
        ),
      ],
      [
        t('Send a private signal', 'Gửi tín hiệu bí mật'),
        t(
          'Listen for a matching clue. Pick someone in secret. Each spy is trying to signal the other spy.',
          'Lắng nghe gợi ý trùng khớp rồi bí mật chọn một người. Mỗi gián điệp cần gửi tín hiệu cho người đồng đội còn lại.',
        ),
      ],
      [
        t('Survive the vote', 'Vượt qua lượt bỏ phiếu'),
        t(
          'The spies win if they signal each other in the same round and both survive its vote. Civilians win by catching either spy or reaching the round limit first.',
          'Gián điệp thắng nếu gửi tín hiệu cho nhau trong cùng vòng và cả hai đều sống sót sau bỏ phiếu. Dân thường thắng nếu bắt được một gián điệp hoặc kéo dài đến hết số vòng.',
        ),
      ],
    ],
    werewolf: [
      [
        t('Find your side', 'Xem phe của bạn'),
        t(
          'The village needs to find the wolves. The pack knows its own members and tries to blend in by day.',
          'Dân làng cần tìm ra ma sói. Bầy sói biết nhau và cố hòa vào dân làng ban ngày.',
        ),
      ],
      [
        t('Choose in secret at night', 'Bí mật chọn vào ban đêm'),
        t(
          'Wolves tap a target and see the pack’s votes in private. You can change your pick until you lock it. The Seer checks a role and the Protector guards someone.',
          'Sói chạm để chọn con mồi và xem phiếu riêng của bầy. Có thể đổi trước khi chốt. Tiên tri xem vai, Bảo vệ che chở một người.',
        ),
      ],
      [
        t('Decide as a village', 'Cả làng bỏ phiếu'),
        t(
          'Discuss what happened and vote to remove a suspect or skip. Find every wolf to win. If wolves reach half the living players, the pack wins.',
          'Thảo luận và bỏ phiếu loại một nghi phạm hoặc bỏ qua. Dân làng thắng khi loại hết sói. Bầy sói thắng khi chiếm ít nhất một nửa số người còn sống.',
        ),
      ],
    ],
    'starfall-crew': [
      [
        t('Pick a flight crew', 'Chọn đội bay'),
        t(
          'Check your secret allegiance. Each flight, the captain proposes a crew. Hidden Raiders want a seat on board.',
          'Xem phe bí mật của bạn. Mỗi chuyến bay, đội trưởng đề xuất một đội. Kẻ phá hoại muốn có mặt trên tàu.',
        ),
      ],
      [
        t('Vote on the team', 'Bỏ phiếu chọn đội'),
        t(
          'Everyone votes. A majority sends the crew into space. Three rejected teams in a row cost one flight.',
          'Mọi người bỏ phiếu. Quá nửa đồng ý thì tàu cất cánh. Ba lần liên tiếp từ chối đội bay sẽ làm hỏng một chuyến.',
        ),
      ],
      [
        t('Play a secret card', 'Chọn thẻ bí mật'),
        t(
          'Only the crew on board play cards. Raiders can sabotage. One unblocked hit ruins the flight. Three safe flights win for the crew. Three failed flights win for the Raiders.',
          'Chỉ người trên tàu mới chọn thẻ. Một lần phá hoại không bị chặn sẽ làm hỏng chuyến bay. Đội bay thắng nếu thành công ba chuyến. Kẻ phá hoại thắng nếu ba chuyến thất bại.',
        ),
      ],
    ],
  }[id]
  if (!steps) return ''
  return `<div class="guideFacts"><span>${g.min}–20 ${t('players', 'người')}</span> · <span>${g.time} ${t('min', 'phút')}</span></div>
  <ol class="guideSteps">${steps.map(([title, body], i) => `<li class="step"><span aria-hidden="true" class="number">${i + 1}</span><div><strong>${title}</strong><p>${body}</p></div></li>`).join('')}</ol>`
}
