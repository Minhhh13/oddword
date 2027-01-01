// Presets and manual toggles are two views of the same room options.
// A round-trip through another game or a saved host preset needs no extra state.
function sameLineup(mix) {
  return Object.entries(mix.options).every(([k, v]) => S.options[k] === v)
}

function mixButton() {
  if (!host || !window.partyMixes?.[gameMode()]) return ''
  return button(
    'mixes',
    icon('layers', 17) + t('Role mixes', 'Bộ vai'),
    'textLink mixButton',
    '',
    'aria-haspopup="dialog"',
  )
}

function mixLabel(key) {
  const wolf = gameMode() === 'werewolf'
  const names = {
    investigator: wolf ? 'seer' : 'detective',
    guard: wolf ? 'protector' : 'doctor',
    extra: wolf ? 'hunter' : 'witness',
  }
  return roleName(names[key] || key) + (key === 'twins' ? ' ×2' : '')
}

function showMixes() {
  const list = window.partyMixes[gameMode()]
  if (!list || !host || S.phase !== 'lobby') return
  const night = 'enemies' in list[0].options
  const cards = list
    .map((mix, i) => {
      const active = sameLineup(mix)
      const label = mix.name[lang]
      const roles = Object.keys(mix.options)
        .filter((k) => mix.options[k])
        .map(mixLabel)
      const copy = roles.length
        ? roles.join(' · ')
        : t(
            'Two spies and civilians, no special powers',
            'Hai gián điệp và dân thường, không có kỹ năng đặc biệt',
          )
      return button(
        'applyMix',
        `<span class="mixStamp">${icon(mix.icon, 23, 2)}</span>
       <span class="mixSummary"><strong>${label}</strong>
         <span class="mixSeats">${icon('users-round', 14)}${mix.min}+</span>
         <span class="mixRoles">${copy}</span>
       </span>
       ${icon(active ? 'circle-check' : 'chevron-right', 19)}`,
        'mixCard',
        i,
        `aria-pressed="${active}"`,
      )
    })
    .join('')
  show(
    'mixes',
    t('Role mixes', 'Bộ vai'),
    `
    <div class="mixSheet">
      <p>${
        night
          ? gameMode() === 'werewolf'
            ? t('Each mix sets Wolves to Auto.', 'Số sói sẽ chuyển về Tự động.')
            : t('Each mix sets Murderers to Auto.', 'Số sát nhân sẽ chuyển về Tự động.')
          : t(
              'Pick a mix, then fine-tune the roles before you start.',
              'Chọn một bộ rồi chỉnh từng vai trước khi bắt đầu.',
            )
      }</p>
      ${cards}
    </div>`,
  )
}

function applyMix(value) {
  if (!host || modal !== 'mixes' || S.phase !== 'lobby') return
  const mix = window.partyMixes[gameMode()]?.[Number(value)]
  if (!mix) return
  closeModal()
  if (!sameLineup(mix)) changeOptions(mix.options)
  if (socket.connected) toast(mix.name[lang] + t(' · Roles selected', ' · Đã chọn bộ vai'))
  $('.mixButton')?.focus({ preventScroll: true })
}
