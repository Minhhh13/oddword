// Public game information shared by the portal, invitation pages and game clients.
export const games = {
  oddword: {
    name: 'Oddword',
    min: 3,
    time: '5–15',
    icon: 'venetian-mask',
    words: true,
    hook: ['Did you get the same word as your friends?', 'Bạn có cùng từ với mọi người không?'],
  },
  'midnight-manor': {
    name: 'Midnight Manor',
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
    min: 5,
    time: '15–25',
    icon: 'rocket',
    hook: [
      'Pick your crew. Who would sabotage the mission?',
      'Chọn phi hành đoàn. Ai sẽ phá hoại nhiệm vụ?',
    ],
  },
}
