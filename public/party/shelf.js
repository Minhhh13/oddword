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
  const library = Object.entries(window.partyGames)
    .filter(([id]) => id !== 'oddword')
    .map(([id, g]) =>
      game(
        id,
        'class="tile gameLink"',
        `
      <span class="gameArt"><img src="/party/${id}.webp" alt="" width="1024" height="512">
        ${guest ? '' : '<span>' + icon('arrow-up-right') + '</span>'}
      </span>
      <b>${g.name}</b><small>${count(g)} · ${time(g)}</small>`,
      ),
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
            ${partyStatus ? '' : `<button type="button" id="rules" aria-haspopup="dialog">${icon('circle-question-mark')}<span>${t('How to play', 'Cách chơi')}</span></button>`}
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
