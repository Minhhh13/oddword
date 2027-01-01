// Public game information shared by the portal, invitation pages and game clients.
export const games = {
  oddword: {
    name: 'Oddword',
    color: '#24104c',
    displayFont: 'lilita',
    min: 3,
    time: '5–15',
    icon: 'venetian-mask',
    words: true,
    hook: ['Did you get the same word as your friends?', 'Bạn có cùng từ với mọi người không?'],
  },
  'midnight-manor': {
    name: 'Midnight Manor',
    color: '#280d17',
    displayFont: 'playfair-display-latin-wght-normal',
    min: 4,
    time: '15–30',
    icon: 'castle',
    hook: [
      'A guest vanishes at midnight. Who was awake?',
      'Một vị khách biến mất lúc nửa đêm. Ai đã thức?',
    ],
  },
  'double-trouble': {
    name: 'Double Trouble',
    color: '#170e15',
    displayFont: 'barlow-condensed-latin-900-italic',
    min: 5,
    time: '10–20',
    icon: 'theater',
    words: true,
    hook: [
      'Two spies. One word. Can they find each other?',
      'Hai gián điệp, một mật từ. Liệu họ có tìm được nhau?',
    ],
  },
  werewolf: {
    name: 'Werewolf',
    color: '#051417',
    displayFont: 'metal-mania-latin-400-normal',
    min: 4,
    time: '15–30',
    icon: 'paw-print',
    hook: [
      'Hunt the pack before it takes over the village.',
      'Tìm ra bầy sói trước khi chúng chiếm cả làng.',
    ],
  },
  'starfall-crew': {
    name: 'Starfall Crew',
    color: '#061226',
    displayFont: 'chakra-petch-latin-700-normal',
    min: 5,
    time: '15–25',
    icon: 'rocket',
    hook: [
      'Pick your crew. Who would sabotage the mission?',
      'Chọn phi hành đoàn. Ai sẽ phá hoại nhiệm vụ?',
    ],
  },
}
