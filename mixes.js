// Only role options go into a mix. Browsers merge them with the current timers,
// reveal preferences and deck. The room still enforces its deal constraints.
const classic = ['Classic', 'Cổ điển']
function lineup(keys, choices, auto = false) {
  return choices.map(([name, icon, min, selected]) => ({
    name,
    icon,
    min,
    options: {
      ...(auto ? { enemies: 0 } : {}),
      ...Object.fromEntries(keys.map((k) => [k, selected.includes(k)])),
    },
  }))
}
const night = ['investigator', 'guard', 'extra']
export const mixes = {
  'midnight-manor': lineup(
    [
      ...night,
      'forger',
      'prowler',
      'locksmith',
      'coroner',
      'barrister',
      'valet',
      'mastermind',
      'courier',
      'inspector',
      'concierge',
    ],
    [
      [classic, 'key-round', 4, ['investigator', 'guard']],
      [
        ['False alibi', 'Ngoại phạm giả'],
        'file-search',
        4,
        ['forger', 'investigator', 'coroner', 'guard'],
      ],
      [['Behind closed doors', 'Sau cánh cửa'], 'lock', 4, ['prowler', 'extra', 'locksmith', 'valet']],
      [
        ['Trial at dawn', 'Phiên tòa lúc bình minh'],
        'sunrise',
        7,
        ['forger', 'prowler', 'investigator', 'guard', 'extra', 'barrister', 'coroner'],
      ],
      [
        ['Midnight post', 'Thư lúc nửa đêm'],
        'send',
        5,
        ['mastermind', 'concierge', 'courier', 'inspector', 'guard'],
      ],
    ],
    true,
  ),
  werewolf: lineup(
    [
      ...night,
      'alpha',
      'cub',
      'mistwolf',
      'witch',
      'elder',
      'fool',
      'tracker',
      'twins',
      'ranger',
      'medium',
      'drunk',
      'mayor',
      'blacksmith',
      'oracle',
      'direwolf',
      'bard',
    ],
    [
      [classic, 'moon', 4, ['investigator', 'guard']],
      [['In the mist', 'Trong màn sương'], 'cloud-moon', 4, ['mistwolf', 'oracle', 'tracker', 'guard']],
      [['Blood moon', 'Trăng máu'], 'flame', 5, ['cub', 'blacksmith', 'extra', 'witch', 'elder']],
      [
        ['Divided village', 'Làng chia rẽ'],
        'trees',
        9,
        ['alpha', 'mistwolf', 'investigator', 'guard', 'twins', 'drunk', 'mayor', 'medium'],
      ],
      [
        ['Song of the woods', 'Khúc ca rừng sâu'],
        'moon',
        5,
        ['direwolf', 'bard', 'ranger', 'guard', 'investigator'],
      ],
    ],
    true,
  ),
  'double-trouble': lineup(
    ['relay', 'scout', 'jammer', 'analyst', 'tracker', 'warden'],
    [
      [classic, 'hat-glasses', 5, []],
      [['Crossed wires', 'Nhiễu sóng'], 'radio-tower', 5, ['relay', 'jammer']],
      [['Counterspy', 'Phản gián'], 'scan-search', 5, ['scout', 'analyst']],
      [['All channels', 'Mở mọi kênh'], 'radio', 5, ['relay', 'scout', 'jammer', 'analyst']],
      [['Safe house', 'Nhà an toàn'], 'shield-check', 5, ['relay', 'warden', 'tracker', 'scout']],
    ],
  ),
  'starfall-crew': lineup(
    ['engineer', 'scout', 'navigator', 'envoy', 'jammer', 'corsair', 'analyst', 'hijacker'],
    [
      [classic, 'rocket', 5, ['engineer', 'scout']],
      [['Split decision', 'Lá phiếu quyết định'], 'vote', 5, ['scout', 'envoy', 'jammer']],
      [['Deep space', 'Không gian sâu'], 'orbit', 5, ['engineer', 'navigator', 'corsair']],
      [
        ['Full fleet', 'Toàn hạm đội'],
        'satellite',
        6,
        ['engineer', 'scout', 'navigator', 'envoy', 'jammer', 'corsair'],
      ],
      [['Mutiny', 'Nổi loạn'], 'crown', 5, ['analyst', 'hijacker', 'engineer', 'scout']],
    ],
  ),
}
