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
  // The moon's eye closes only after this player locks a choice.
  function moonWatch(eye) {
    const trees = `<g fill="#0b302f">
      <path d="M0 39 16 28 12 36 49 20 82 50 100 41 128 69V96H0Z" fill="#235253"/>
      <path d="M0 62 14 54 29 58 45 44 62 52 74 49 95 70 122 77 139 96H0Z" fill="#153f41"/>
      <path d="M0 73 33 58 84 78 130 90 168 96H0Z"/>
      <path d="M5 0 23 44 15 41 30 60 18 58 36 79H0V8Zm40 42 13 27-6-3 12 20H27l15-24-5 3Zm27 7 10 23-5-2 11 17H58l11-18-5 2Zm25 15 7 16-3-2 9 13H84l8-13-4 3Z" fill="#071d21"/>
    </g>`
    return `<svg class="nv-nocturne wolf-moon" viewBox="0 0 320 96" aria-hidden="true">
      <g fill="#fce7a6"><path d="M66 10l2 4 4 2-4 1-2 5-1-5-4-1 4-2ZM218 12l1 4 4 1-4 2-1 4-2-4-4-2 4-1Z"/>
        <circle cx="100" cy="25" r="1.3"/><circle cx="255" cy="36" r="1.2"/><circle cx="46" cy="7" r="1"/><circle cx="209" cy="50" r="1.4"/><circle cx="291" cy="7" r="1.4"/>
      </g>
      <circle class="wolf-full" cx="160" cy="46" r="42" fill="#ffe8ac"/>
      <path fill="#b97432" opacity=".18" d="M142 12Q174 7 198 39 196 9 164 5ZM119 52Q128 85 162 87L139 74 128 56Z"/>
      ${eye}
      <path class="nv-mist" fill="#b2fff8" d="M32 58 110 49 143 57 61 58ZM167 79 239 60 296 68 244 76Z"/>
      ${trees}<g transform="translate(320 0) scale(-1 1)">${trees}</g>
    </svg>`
  }
  // Hand-cut emblems. A single lantern-colored rim keeps the new badges readable at 42px.
  const emblems = {
    alpha: [
      '#d25838',
      `
      <path d="M16 23 29 29 36 26 43 29 56 23 52 39 57 43 47 44 49 50 36 59 23 50 25 44 15 43 20 39Z"/>
      <path fill="#ffe398" d="M25 23 22 12 30 18 36 9 42 18 50 12 47 23Z"/>
      <path fill="#ffc05f" stroke="none" d="M22 35 32 38 31 41 25 40ZM50 35 40 38 41 41 47 40Z"/>
      <path fill="#d25838" stroke="none" d="M36 33 43 49 36 56 29 49Z"/><path d="M33 47h6l-3 3Z"/>`,
    ],
    cub: [
      '#dc8350',
      `
      <path d="M18 17Q23 15 31 24H41Q49 15 54 17L52 34 57 43 51 42 53 47 43 54Q36 61 29 54L19 47 21 42 15 43 20 34Z"/>
      <path fill="#f3ba76" stroke="none" d="m21 21 7 6-6 4Zm30 0-7 6 6 4ZM24 43Q36 50 48 43L41 51 36 54 31 51Z"/>
      <circle cx="27" cy="37" r="3.5" fill="#ffe495"/><circle cx="45" cy="37" r="3.5" fill="#ffe495"/>
      <path fill="#fff2bb" d="M33 43h6l-3 4Z"/>`,
    ],
    witch: [
      '#b888e7',
      `
      <path d="M29 15h14v6l-3 2v7c20 10 14 28-4 28S12 40 32 30v-7l-3-2Z"/>
      <path fill="#e1acf9" stroke="none" d="M24 41C33 34 36 47 48 40Q50 53 36 54T24 41"/>
      <circle fill="#fff1b3" cx="32" cy="43" r="2.4" stroke="none"/>
      <path d="m53 13 1 5 6 2-6 2-1 5-2-5-5-2 5-2Zm-35 9 2 4 4 1-4 2-2 4-1-4-5-2 5-1Z"/>
      <path fill="#fff0bb" stroke="none" d="M31 17h10v3H31Z"/>`,
    ],
    elder: [
      '#87ba78',
      `
      <path d="M36 14Q44 14 46 22 57 21 56 31 65 44 49 44L37 39 28 44Q10 48 15 33 10 21 24 22 26 14 36 14Z"/>
      <path fill="#ffe6a1" d="m34 37-8-9 9 5 2-12 2 12 9-5-9 11 1 10 11 7-12-2-3 5-4-5-11 2 11-7Z"/>`,
    ],
    fool: [
      '#df6f94',
      `
      <path d="M22 47 13 26Q24 25 28 34 24 17 39 15L38 31Q47 22 57 24L50 47Z"/>
      <path fill="#ffe09b" d="M22 47Q36 41 50 47L48 54Q36 51 24 54Z"/>
      <path fill="#dc7088" stroke="none" d="m25 32 4 4-3 6-4-6Zm11-8 4 9-4 8-4-8Zm11 8 3 5-4 5-3-6Z"/>
      <g fill="#fff0af"><circle cx="13" cy="27" r="3.2"/><circle cx="39" cy="15" r="3.2"/><circle cx="57" cy="25" r="3.2"/></g>`,
    ],
    tracker: [
      '#63b7b7',
      `
      <path d="M18 27C14 16 23 10 30 18Q35 22 32 33L21 36ZM21 40l11-3q5 9-3 11t-8-8"/>
      <path transform="translate(72 8) scale(-1 1)" d="M17 27C13 16 22 10 29 18Q34 22 31 33L20 36ZM20 40l11-3q5 9-3 11t-8-8"/>
      <path stroke="#ffe29b" fill="none" d="m19 26 10-3m-8 7 8-2m14 3 10 3m-10 2 8 2"/>`,
    ],
    twins: [
      '#82bfd7',
      `
      <path d="M26 15Q11 24 15 40C18 53 29 55 42 51Q20 46 26 15Z"/>
      <path d="M46 57Q61 48 57 32C54 19 43 17 30 21Q52 26 46 57Z"/>
      <path fill="#fff1b4" d="m36 25 3 8 7 3-7 3-3 8-3-8-7-3 7-3Z"/>`,
    ],
    ranger: [
      '#aeca7d',
      `
      <path d="M23 53V33H17L36 14 55 33H49V53H39V42H33V53Z"/>
      <path d="M13 53 23 34 29 46 29 53Zm46 0L49 34 43 46 43 53Z"/>
      <circle cx="36" cy="32" r="5" fill="#ffcf72"/><path stroke="#142028" d="M36 27v10m-5-5h10"/>`,
    ],
    medium: [
      '#a798ee',
      `
      <circle cx="36" cy="32" r="18"/>
      <path fill="#d9bffe" stroke="none" d="M36 18Q24 20 25 33T46 43Q31 48 38 34L31 35Q23 26 36 18"/>
      <path fill="#fff7c1" stroke="none" d="M43 19l2 7 6 2-6 2-2 7-3-7-6-2 6-2Z"/>
      <path d="M24 49H48L53 55H19Z"/>`,
    ],
    drunk: [
      '#e8a348',
      `
      <path d="M21 25H47V31H54Q61 44 47 48V55H21Z"/>
      <path fill="#ffd78d" d="M20 32Q14 26 21 22 23 12 33 18 40 11 47 18 53 16 52 27L45 31 37 26 32 29 29 40 25 31Z"/>
      <path stroke="#f8c45f" fill="none" d="M48 35h4q3 7-4 9M29 44v6m6-16v16m6-16v16"/>`,
    ],
    mayor: [
      '#e4ad56',
      `
      <path d="M15 47 43 19 51 27 23 55 13 57Z"/>
      <path fill="#ffdc95" d="m23 20 8-8 25 25-8 8ZM20 23l5-5 9 9-5 5Zm20 20 5-5 9 9-5 5Z"/>
      <path d="M34 54h20l3 4H31Z"/>`,
    ],
    blacksmith: [
      '#98afbc',
      `
      <path d="M13 31H55V40H47L42 48 50 54H24L30 48 27 42Z"/>
      <path fill="#ffc673" d="m29 14 17 7-3 7-17-7Z"/><path d="m36 23-4 8-4-2 4-8Z"/>
      <path stroke="#fff0b0" d="M17 17l4 5m-7 4 5 1m31-9 4-4m-2 11h5M24 35h24"/>`,
    ],
    direwolf: [
      '#a4b6ce',
      `<path d="M13 15l14 9 9-6 9 6 14-9-5 23 4 7-11 1-11 13-11-13-11-1 4-7Z"/>
       <path fill="#ffb457" stroke="none" d="m19 31 13 3-3 5Zm34 0-13 3 3 5Z"/>
       <path fill="#f8ecbd" stroke="none" d="M23 42l6 2 1 8Zm26 0-6 2-1 8Z"/><path stroke="#eee5c4" d="m33 44 3 3 3-3"/>`,
    ],
    bard: [
      '#92b977',
      `<path d="M16 16q6 18 3 26c-1 10 10 14 17 14s18-4 17-14q-3-8 3-26l-8 5v20q0 9-12 9t-12-9V21Z"/>
       <path stroke="#ffe59e" d="M28 26v19m5-19v21m6-21v21m5-21v19"/>
       <path stroke-width="3" d="M22 25h28M36 49v8M26 59h20"/><path d="m36 12 3 5-3 5-3-5Z"/>`,
    ],
    mistwolf: [
      '#85b6cb',
      `<path d="M15 14 29 24l12-2 14-9-3 18 5 4-15 5-3 7-9-4-13 3 3-9-5-6Z"/>
       <path stroke="none" fill="#f9db85" d="m20 29 12 4-4 3Zm18 4 11-4-6 7Z"/>
       <g fill="none" stroke="#defaff" stroke-width="3"><path d="M16 41h29l9-3M11 47h33M23 53h25l7-3"/></g>`,
    ],
    oracle: [
      '#dca1e7',
      `<path d="M35 11c6 9 16 18 24 23-5 10-11 17-24 26-10-7-17-15-22-26 8-6 15-13 22-23Z"/>
       <path fill="#ffe6bf" d="M17 35q18-22 38 0-20 23-38 0Z"/>
       <circle cx="36" cy="35" r="7"/>
       <path stroke="#ffe9bb" d="M36 17v5m0 26v5m-18-30-3-3m39 3 3-3"/>`,
    ],
  }
  function crest(role) {
    const [enamel, art] = emblems[role]
    return `<span class="nv-seal nv-crest nv-${role}" aria-hidden="true"><svg viewBox="0 0 72 72">
      <circle cx="36" cy="36" r="34" fill="#17232a" stroke="#c89f5f" stroke-width="1.4"/>
      <circle cx="36" cy="36" r="30" stroke="#fae2a3" stroke-width="1.2" fill="${enamel}"/>
      <path d="M6 34Q17 61 38 61T66 34Q66 66 36 66T6 34" fill="#1b1f2b" opacity=".26"/>
      <circle cx="36" cy="36" r="32" fill="none" stroke="#ecd5a1" stroke-width="1.5" stroke-dasharray="2 6"/>
      <g fill="#111e27" stroke="#101e26" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${art}</g>
    </svg></span>`
  }
  return { cover, lobbyCover, moons, fire, verdict, moonWatch, crest }
})()
