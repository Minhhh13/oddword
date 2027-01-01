// The same moon sits on the game cover, lodge doors and hidden role cards.
window.WolfUI = (() => {
  const moons = `<svg class="wolfMoons" aria-hidden="true" viewBox="0 0 244 24" fill="currentColor">
    <path d="M0 12l62-1 4 1-4 1zm244 0-62-1-4 1 4 1zM85 6a6 6 0 1 0 0 12 8 8 0 0 1 0-12m74 0a6 6 0 1 1 0 12 8 8 0 0 0 0-12M103 4a8 8 0 1 0 0 16zm38 0a8 8 0 1 1 0 16z"/>
    <circle cx="122" cy="12" r="10"/></svg>`
  const fire = `<svg class="campfire" viewBox="0 0 100 100" aria-hidden="true">
    <path stroke="#5f381f" stroke-width="12" stroke-linecap="round" d="M23 73l54 13m0-14L23 86"/>
    <path stroke="#e39a4b" stroke-width="5" stroke-linecap="round" d="M23 73l54 13m0-14L23 86"/>
    <path fill="#ff7529" d="M48 4Q75 30 63 45L75 31Q92 75 49 75 12 76 25 28L35 43Q48 32 48 4Z"/>
    <path fill="#ffdb60" d="M45 73Q23 68 39 46L43 54Q56 42 54 28L63 55 70 47Q72 80 45 73"/>
    <path fill="#fff4b9" d="M48 75Q37 72 52 53L58 67Q58 77 48 75"/></svg>`
  function cover(g) {
    return `<section class="wolfTitle">
      <h1>${g.name}</h1>
      <p>${g.hook[lang]}</p>
      <div class="wolfFacts">
        <span>${icon('users-round', 17)}${g.min}–20</span>
        <span>${icon('clock-3', 17)}${g.time} ${t('min', 'phút')}</span>
        ${button('rules', icon('book-open', 17) + t('How to play', 'Cách chơi'), 'coverRules')}
      </div></section>`
  }
  function lobbyCover(g) {
    return `<div class="wolfVillage"><div><h1>${g.name}</h1>
      ${button('rules', icon('book-open', 16) + t('How to play', 'Cách chơi'), 'coverRules')}</div></div>`
  }
  function verdict(title) {
    const role = S.winner === 'evil' ? 'wolf' : S.winner === 'good' ? 'villager' : 'hidden'
    return `<div class="wolfVictory"><span aria-hidden="true" class="nv-seal nv-${role}"></span><h2>${title}</h2>${moons}</div>`
  }
  return { cover, lobbyCover, moons, fire, verdict }
})()
