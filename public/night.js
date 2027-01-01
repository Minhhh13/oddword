// Shared room controls live in app.js. Only the player who opened a private card sees its contents.
window.NightUI = (() => {
  const wolves = () => gameMode() === 'werewolf'
  const isManor = () => gameMode() === 'midnight-manor'
  const flourish = `<svg aria-hidden="true" class="manor-flourish" viewBox="0 0 220 32" fill="none" stroke="currentColor">
    <path d="M1 21H79l11 6h40l11-6h78M32 18h48l10 5h40l10-5h48M103 24 87 13l8-5 12 14-8-17 7-2 4 17 4-17 7 2-8 17 12-14 8 5-16 11"/>
    <path fill="currentColor" d="M110 17l5 7-5 7-5-7ZM75 21l4-3 4 3-4 3Zm62 0 4-3 4 3-4 3Z"/>
  </svg>`
  function cover(g) {
    if (wolves()) return window.WolfUI.cover(g)
    return `<section class="manor-title">
      ${flourish}
      <h1>Midnight <span>Manor</span></h1>
      <p>${esc(g.hook[lang])}</p>
      <div class="manor-facts">
        <span>${icon('users-round', 16)} ${g.min}–20</span>
        <span>${icon('clock-3', 16)} ${g.time} ${t('min', 'phút')}</span>
        ${button('rules', icon('book-open', 16) + t('How to play', 'Cách chơi'), 'coverRules')}
      </div></section>`
  }
  function lobbyCover(g) {
    if (wolves()) return window.WolfUI.lobbyCover(g)
    return `<div class="manor-hall">${flourish}<h1>${g.name}</h1>
      ${button('rules', icon('book-open', 16) + t('How to play', 'Cách chơi'), 'coverRules')}</div>`
  }

  // Notes are only for this player's eyes. They have no connection to votes or room state.
  let bookKey
  let suspects
  function casebook() {
    const key = [S.code, S.game, S.me].join('.')
    if (key !== bookKey) {
      bookKey = key
      suspects = new Set()
    }
    const rows = alive()
      .filter((p) => p.id !== S.me)
      .map((p) => {
        const marked = suspects.has(p.id)
        return button(
          'manorMark',
          face(p.avatar, 34) + `<span class="grow">${esc(p.name)}</span>` + icon('flag', 19),
          'manor-mark',
          p.id,
          `aria-pressed="${marked}"`,
        )
      })
      .join('')
    show(
      'manorBook',
      t('My casebook', 'Sổ tay của tôi'),
      `<div class="stack manor-book"><p class="small">${t(
        'Flag a suspect or tap again to clear. Only you can see these marks. They disappear on refresh or when a new game starts.',
        'Chạm để đánh dấu hoặc bỏ đánh dấu người đáng ngờ. Chỉ bạn thấy các dấu này. Tải lại trang hoặc bắt đầu ván mới sẽ xóa chúng.',
      )}</p>
        <div>${rows}</div>${reportBook()}</div>`,
    )
  }
  function dossier() {
    if (!isManor() || !S.secret) return privateCard()
    return `<div class="manor-dossier ${revealed ? 'expanded' : ''}">${privateCard()}
      ${button('manorBook', icon('notebook-pen', 18) + '<span>' + t('Casebook', 'Sổ tay') + '</span>', 'manor-openbook', '', tip(t('Casebook', 'Sổ tay')))}</div>`
  }
  function watchFace() {
    const ticks = Array.from(
      { length: 12 },
      (_, i) => `<path transform="rotate(${i * 30} 32 32)" d="M32 8v${i % 3 === 0 ? 6 : 3}"/>`,
    ).join('')
    return `<svg class="manor-watch" viewBox="0 0 64 64" stroke="currentColor" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="30"/><circle cx="32" cy="32" r="26"/> ${ticks}
      <path d="M22 26l10 6 9-15" stroke-width="2.7" stroke-linejoin="round"/>
      <path class="manor-hand" d="M32 39V12"/><circle cx="32" cy="32" r="2.5" fill="currentColor"/>
    </svg>`
  }
  const gameTitle = () => (wolves() ? t('Werewolf', 'Ma Sói') : t('Midnight Manor', 'Dinh thự Nửa Đêm'))
  const roles = {
    murderer: {
      name: ['Murderer', 'Sát nhân'],
      icon: 'skull',
      guide: [
        'Pick a guest to attack each night. Hide your tracks during the investigation.',
        'Mỗi đêm, chọn một vị khách để tấn công. Hãy xóa dấu vết khi mọi người điều tra.',
      ],
      action: ['Attack', 'Tấn công'],
    },
    detective: {
      name: ['Detective', 'Thám tử'],
      icon: 'file-search',
      guide: [
        'Investigate a guest each night. A Forger appears innocent on the first check.',
        'Mỗi đêm, điều tra một khách để tìm sát nhân. Giấy tờ giả có thể đánh lừa bạn một lần.',
      ],
      action: ['Investigate', 'Điều tra'],
    },
    doctor: {
      name: ['Doctor', 'Bác sĩ'],
      icon: 'heart-pulse',
      guide: [
        'Shield someone from murder. You can save yourself once. Pick a different person each night.',
        'Bảo vệ một người khỏi sát nhân. Bạn được tự cứu một lần. Không chọn cùng một người hai đêm liền.',
      ],
      action: ['Protect', 'Bảo vệ'],
    },
    witness: {
      name: ['Witness', 'Nhân chứng'],
      icon: 'binoculars',
      guide: [
        'Watch a guest’s room. At dawn, learn who visited them. A visitor could have helped or attacked.',
        'Theo dõi phòng một vị khách. Khi trời sáng, bạn sẽ biết ai đã ghé qua. Họ có thể đến để giúp hoặc tấn công.',
      ],
      action: ['Watch', 'Theo dõi'],
    },
    civil: {
      name: ['Civilian', 'Dân thường'],
      icon: 'user-round',
      guide: [
        'Predict the victim for fun. Your guess is private and won’t change the outcome. Look for contradictions by day.',
        'Thử đoán nạn nhân của đêm nay. Dự đoán chỉ mình bạn biết và không ảnh hưởng kết quả. Ban ngày, hãy tìm điểm mâu thuẫn.',
      ],
      action: ['Predict', 'Dự đoán'],
    },
    wolf: {
      name: ['Werewolf', 'Ma sói'],
      icon: 'paw-print',
      guide: [
        'Choose prey with your pack each night. Blend in with the village by day.',
        'Mỗi đêm, chọn con mồi cùng bầy sói. Ban ngày, hãy trà trộn với dân làng.',
      ],
      action: ['Hunt', 'Săn'],
    },
    seer: {
      name: ['Seer', 'Tiên tri'],
      icon: 'scan-eye',
      guide: [
        'Inspect someone at night. At dawn, learn their role. The Drunk appears as a regular wolf.',
        'Mỗi đêm, soi một người để biết vai trò của họ khi trời sáng. Người say sẽ hiện là Ma sói.',
      ],
      action: ['Inspect', 'Soi'],
    },
    protector: {
      name: ['Protector', 'Bảo vệ'],
      icon: 'shield-check',
      guide: [
        'Shield another player from wolves. Never protect the same person twice in a row. A dying Wolf Cub lets the pack bypass you for one night.',
        'Bảo vệ người khác khỏi sói. Không chọn cùng một người hai đêm liền. Sau khi Sói con chết, bầy sói có thể xuyên lá chắn của bạn một đêm.',
      ],
      action: ['Protect', 'Bảo vệ'],
    },
    hunter: {
      name: ['Hunter', 'Thợ săn'],
      icon: 'crosshair',
      guide: [
        'Mark a player each night. If you die that night or in the next vote, your last shot takes them out too, even through protection.',
        'Mỗi đêm, nhắm một người. Nếu bạn bị loại đêm đó hoặc ở lượt bỏ phiếu kế tiếp, bạn bắn luôn người đó, kể cả khi họ được bảo vệ.',
      ],
      action: ['Mark', 'Nhắm vào'],
    },
    villager: {
      name: ['Villager', 'Dân làng'],
      icon: 'flame',
      guide: [
        'Guess who will die tonight. It’s just for fun. At sunrise, help the village find the pack.',
        'Đoán xem ai sẽ chết đêm nay. Chỉ là dự đoán vui thôi! Khi trời sáng, hãy giúp cả làng tìm sói.',
      ],
      action: ['Predict', 'Dự đoán'],
    },
    alpha: {
      name: ['Alpha Wolf', 'Sói đầu đàn'],
      icon: 'crown',
      guide: [
        'Hunt with the pack. If the most popular targets tie and yours is among them, your pick wins.',
        'Săn cùng bầy. Nếu các mục tiêu dẫn đầu hòa nhau và có mục tiêu của bạn trong đó, bầy sẽ săn người bạn chọn.',
      ],
      action: ['Hunt', 'Săn'],
    },
    cub: {
      name: ['Wolf Cub', 'Sói con'],
      icon: 'paw-print',
      guide: [
        'Hunt with the pack. After you die, the wolves bypass the Protector for one night. An Elder or a ward can still survive.',
        'Săn cùng bầy. Sau khi bạn chết, bầy sói xuyên qua lá chắn của Bảo vệ trong một đêm. Già làng và bùa hộ mệnh vẫn có tác dụng.',
      ],
      action: ['Hunt', 'Săn'],
    },
    witch: {
      name: ['Witch', 'Phù thủy'],
      icon: 'flask-conical',
      guide: [
        'Poison one player once per game, even through protection. Pass to save your potion. After using it, predict like a villager.',
        'Đầu độc một người duy nhất trong ván, kể cả khi họ được bảo vệ. Bỏ lượt để giữ thuốc. Sau khi dùng, bạn sẽ dự đoán như dân làng.',
      ],
      action: ['Poison', 'Đầu độc'],
    },
    elder: {
      name: ['Elder', 'Già làng'],
      icon: 'trees',
      guide: [
        'Survive the first wolf attack that would kill you. This won’t stop a vote, poison or the Hunter. Predict the victim at night.',
        'Sống sót một lần khi sắp bị sói cắn chết. Không tránh được bầu loại, thuốc độc hay đạn của Thợ săn. Ban đêm, dự đoán nạn nhân.',
      ],
      action: ['Predict', 'Dự đoán'],
    },
    fool: {
      name: ['Fool', 'Chàng ngốc'],
      icon: 'drama',
      guide: [
        'Survive the first vote that would eliminate you. The village sees you survive. At night, predict the victim.',
        'Thoát lần đầu bị bầu loại. Cả làng sẽ biết bạn vẫn sống. Ban đêm, dự đoán nạn nhân.',
      ],
      action: ['Predict', 'Dự đoán'],
    },
    tracker: {
      name: ['Tracker', 'Truy dấu'],
      icon: 'footprints',
      guide: [
        'Follow one player. Hunting wolves visit the pack’s final target. Predictions and the Mist Wolf leave no tracks.',
        'Theo dõi một người để biết họ ghé thăm ai. Sói đi săn theo bầy. Dự đoán và Sói sương không để lại dấu vết.',
      ],
      action: ['Track', 'Theo dấu'],
    },
    twins: {
      name: ['Twins', 'Song sinh'],
      icon: 'users-round',
      guide: [
        'Two villagers know each other from the start. You both predict each night. Keep your bond secret or speak up together.',
        'Hai người dân làng biết nhau từ đầu. Cả hai đều dự đoán mỗi đêm. Giữ kín mối liên kết hoặc cùng lên tiếng.',
      ],
      action: ['Predict', 'Dự đoán'],
    },
    ranger: {
      name: ['Ranger', 'Kiểm lâm'],
      icon: 'binoculars',
      guide: [
        'Watch someone’s home. At dawn, learn who visited. The Mist Wolf leaves no tracks.',
        'Canh nhà một người. Khi trời sáng, bạn biết những ai đã ghé qua. Sói sương không để lại dấu vết.',
      ],
      action: ['Watch', 'Canh nhà'],
    },
    medium: {
      name: ['Medium', 'Đồng cốt'],
      icon: 'ghost',
      guide: [
        'Ask one eliminated player’s spirit for their true role, even if they were the Drunk. Pass if nobody has died yet.',
        'Hỏi linh hồn một người đã chết để biết vai thật, kể cả Người say. Nếu chưa ai chết, hãy bỏ lượt.',
      ],
      action: ['Contact', 'Gọi hồn'],
    },
    drunk: {
      name: ['Drunk', 'Người say'],
      icon: 'eclipse',
      guide: [
        'You belong to the village but the Seer sees a wolf. Predict at night and convince the village by day.',
        'Bạn thuộc phe dân làng nhưng Tiên tri sẽ soi ra Ma sói. Ban đêm, dự đoán nạn nhân. Ban ngày, thuyết phục cả làng tin bạn.',
      ],
      action: ['Predict', 'Dự đoán'],
    },
    mayor: {
      name: ['Mayor', 'Trưởng làng'],
      icon: 'vote',
      guide: [
        'Your ballot counts twice, even when you vote to skip. At night, predict the victim like a villager.',
        'Mỗi phiếu của bạn được tính hai lần, kể cả phiếu không loại ai. Ban đêm, dự đoán nạn nhân như dân làng.',
      ],
      action: ['Predict', 'Dự đoán'],
    },
    blacksmith: {
      name: ['Blacksmith', 'Thợ rèn'],
      icon: 'shield-plus',
      guide: [
        'Give someone else a ward that stops one wolf attack. You can forge only one per game. Pass to save it, then predict after using it.',
        'Trao bùa cho người khác để chặn một lần sói tấn công. Bạn chỉ rèn được một bùa mỗi ván. Bỏ lượt để dành bùa. Sau khi dùng, bạn sẽ dự đoán.',
      ],
      action: ['Forge a ward for', 'Trao bùa cho'],
    },
    mastermind: {
      name: ['Mastermind', 'Chủ mưu'],
      icon: 'skull',
      guide: [
        'Lead the murderers. If several attack targets tie for first place, your pick wins if it’s among them.',
        'Cầm đầu phe sát nhân. Nếu nhiều mục tiêu cùng có số phiếu cao nhất, mục tiêu bạn chọn sẽ thắng nếu nằm trong số đó.',
      ],
      action: ['Attack', 'Tấn công'],
    },
    concierge: {
      name: ['Concierge', 'Lễ tân'],
      icon: 'footprints',
      guide: [
        'Follow one guest each night to see whose room they visit. Murderers visit the final target. Predictions and desk work leave no trail.',
        'Mỗi đêm, theo dõi một người để biết họ ghé phòng ai. Sát nhân đến phòng mục tiêu cuối cùng. Dự đoán và tra hồ sơ không để lại dấu vết.',
      ],
      action: ['Follow', 'Theo dõi'],
    },
    courier: {
      name: ['Courier', 'Người đưa thư'],
      icon: 'book-open',
      guide: [
        'Send one signed letter per game. At dawn the recipient learns you are the Courier, even if you die that night. Pass to keep the letter.',
        'Mỗi ván, gửi một lá thư có chữ ký. Khi trời sáng, người nhận sẽ biết bạn là Người đưa thư, kể cả khi bạn đã chết trong đêm. Bỏ lượt để giữ thư.',
      ],
      action: ['Write to', 'Gửi thư cho'],
    },
    inspector: {
      name: ['Inspector', 'Thanh tra'],
      icon: 'vote',
      guide: [
        'From night two, secretly read one living guest’s final ballot from yesterday. You can tell a vote to skip from a missing ballot.',
        'Từ đêm thứ hai, bí mật xem lá phiếu cuối cùng của một người còn sống trong ngày trước. Phân biệt được phiếu không loại ai và không bỏ phiếu.',
      ],
      action: ['Check vote of', 'Xem phiếu của'],
    },
    direwolf: {
      name: ['Dire Wolf', 'Sói dữ'],
      icon: 'paw-print',
      guide: [
        'Join a successful hunt to learn your prey’s true role, even if roles are hidden. If you pass or the hunt fails, you learn nothing.',
        'Tham gia săn thành công để biết vai thật của con mồi, kể cả khi ẩn vai. Nếu bỏ lượt hoặc săn thất bại, bạn không biết vai.',
      ],
      action: ['Hunt', 'Săn'],
    },
    bard: {
      name: ['Bard', 'Thi sĩ'],
      icon: 'footprints',
      guide: [
        'Listen for footsteps at one home. You’ll hear if the resident went out, without knowing where. Predictions and the Mist Wolf are silent.',
        'Lắng nghe tiếng bước chân tại một nhà. Bạn biết chủ nhà có ra ngoài hay không nhưng không biết họ đi đâu. Dự đoán và Sói sương không gây tiếng động.',
      ],
      action: ['Listen to', 'Nghe ngóng'],
    },
    forger: {
      name: ['Forger', 'Kẻ giả mạo'],
      icon: 'pencil',
      guide: [
        'Join the murderers. Your forged papers fool the Detective once. Further checks expose you.',
        'Cùng phe sát nhân. Giấy tờ giả giúp bạn qua mặt Thám tử một lần. Lần kiểm tra sau sẽ làm lộ bạn.',
      ],
      action: ['Attack', 'Tấn công'],
    },
    prowler: {
      name: ['Prowler', 'Kẻ rình mò'],
      icon: 'footprints',
      guide: [
        'Join the attack to learn which guests visited the victim’s room, even if the attack fails. Passing gives you no visitor list.',
        'Tham gia tấn công để biết khách nào đã ghé phòng mục tiêu, kể cả khi tấn công thất bại. Bỏ lượt thì không có danh sách.',
      ],
      action: ['Attack', 'Tấn công'],
    },
    locksmith: {
      name: ['Locksmith', 'Thợ khóa'],
      icon: 'key-round',
      guide: [
        'Once per game, lock someone in their room to cancel their night action. Other murderers can still attack. Pass to keep your key.',
        'Một lần mỗi ván, khóa cửa phòng một người để ngăn hành động đêm đó. Các sát nhân khác vẫn có thể tấn công. Bỏ lượt để giữ chìa khóa.',
      ],
      action: ['Lock in', 'Khóa cửa phòng'],
    },
    coroner: {
      name: ['Coroner', 'Pháp y'],
      icon: 'file-search',
      guide: [
        'Examine one eliminated player each night. Learn their true role and whose room they visited on their last night. Pass if nobody has died.',
        'Mỗi đêm, khám nghiệm một người đã chết để biết vai thật và phòng họ ghé thăm trong đêm cuối. Nếu chưa ai chết, hãy bỏ lượt.',
      ],
      action: ['Examine', 'Khám nghiệm'],
    },
    barrister: {
      name: ['Barrister', 'Luật sư'],
      icon: 'book-open',
      guide: [
        'Give another person an alibi once per game. They survive the next day’s vote, including a runoff. It expires at dusk. Pass to save it.',
        'Một lần mỗi ván, tạo chứng cứ ngoại phạm cho người khác để họ thoát bầu loại ngày mai, kể cả khi bầu lại. Hết hạn lúc chạng vạng. Bỏ lượt để dành.',
      ],
      action: ['Defend', 'Bào chữa cho'],
    },
    valet: {
      name: ['Valet', 'Quản gia'],
      icon: 'shield',
      guide: [
        'Stand guard for another player. If the murderers attack them and the Doctor cannot stop it, you die in their place.',
        'Đứng gác cho người khác. Nếu họ bị sát nhân tấn công và Bác sĩ không cứu được, bạn sẽ chết thay họ.',
      ],
      action: ['Guard', 'Canh gác cho'],
    },
    mistwolf: {
      name: ['Mist Wolf', 'Sói sương'],
      icon: 'cloud-moon',
      guide: [
        'Hunt with the pack without leaving tracks. The Tracker and Ranger never see your visits, but the Seer can identify you.',
        'Săn cùng bầy mà không để lại dấu vết. Truy dấu và Kiểm lâm không thấy bạn ghé thăm ai, nhưng Tiên tri vẫn soi ra bạn.',
      ],
      action: ['Hunt', 'Săn'],
    },
    oracle: {
      name: ['Oracle', 'Nhà tiên đoán'],
      icon: 'eclipse',
      guide: [
        'Choose a player. Learn whether either of their two living neighbors is a wolf. You receive both names, but no individual verdict.',
        'Chọn một người. Bạn sẽ biết tên hai người còn sống ngồi cạnh họ và liệu trong hai người đó có sói hay không. Bạn không biết cụ thể ai là sói.',
      ],
      action: ['Read neighbors of', 'Xem hai người cạnh'],
    },
  }
  const packRoles = ['alpha', 'cub', 'mistwolf', 'direwolf']
  const villageRoles = [
    'witch',
    'tracker',
    'ranger',
    'medium',
    'blacksmith',
    'elder',
    'fool',
    'twins',
    'drunk',
    'mayor',
    'oracle',
    'bard',
  ]
  const killers = ['forger', 'prowler', 'mastermind']
  const guestRoles = ['locksmith', 'coroner', 'barrister', 'valet', 'concierge', 'courier', 'inspector']
  const wolfCrests = [...packRoles, ...villageRoles]
  const lineup = () =>
    wolves()
      ? { enemy: 'wolf', investigator: 'seer', guard: 'protector', extra: 'hunter', base: 'villager' }
      : {
          enemy: 'murderer',
          investigator: 'detective',
          guard: 'doctor',
          extra: 'witness',
          base: 'civil',
        }
  const roleName = (r) => (roles[r] ? t(...roles[r].name) : t('Spectator', 'Khán giả'))
  const team = (bad) =>
    wolves()
      ? bad
        ? t('Wolf pack', 'Bầy sói')
        : t('Village', 'Phe dân làng')
      : bad
        ? t('Murderers', 'Phe sát nhân')
        : t('Guests', 'Phe khách')
  // Each optional role has an engraved badge. Its face is used only in public
  // role guides, settings and the owner's opened hand.
  const dies = {
    mastermind:
      '<path d="M11 19l9 6L30 13l10 12 9-6-6 21H17ZM17 46h26M18 34h24"/><circle cx="30" cy="26" r="3"/><circle cx="30" cy="11" r="2" fill="currentColor"/>',
    concierge: '<path d="M10 39h40M14 35a16 16 0 0 1 32 0ZM30 18v-6m-5 0h10M23 25l-3 5M13 44h34"/>',
    courier:
      '<path d="M10 17h40v27H10ZM10 17l20 16 20-16M10 44l14-15m26 15L36 29"/><circle cx="30" cy="33" r="4" fill="currentColor"/>',
    inspector: '<path d="M11 30h38v15H11ZM16 30l-4-14 22-5 4 19M19 21l4 3 8-7M18 37h24"/>',

    forger:
      '<path d="M12 43l9-2 25-25-7-7-25 25Z M16 30l8 8m11-25 7 7M27 43h20M9 17h14M9 23h8"/><path d="m12 43 3-7 4 4Z" fill="currentColor"/>',
    prowler:
      '<path d="M7 24q23-23 46 0-23 29-46 0Z M19 18a12 12 0 1 0 22 0 M10 35l-4 3m15 5-2 5m11-4v7m9-8 2 5m9-13 4 3"/><circle cx="30" cy="25" r="6" fill="currentColor"/>',
    locksmith:
      '<circle cx="21" cy="21" r="11"/><circle cx="21" cy="21" r="4"/><path d="m29 29 19 19m-5-5 6-6m-12 1 5-5M41 9v11m-5-5h10M10 40h11m-6-5v10"/>',
    coroner:
      '<path d="M13 17h23M17 17v10L9 42q-3 7 6 7h25M31 17v7M17 35h9M19 12h10"/><circle cx="36" cy="32" r="11"/><path d="m44 40 8 8M32 32h8m-4-4v8"/>',
    barrister:
      '<path d="M30 9v38M11 20l19-5 19 5M18 47h24M14 20 6 35h16Zm32 0-8 15h16ZM6 35q8 10 16 0M38 35q8 10 16 0"/><circle cx="30" cy="15" r="4" fill="currentColor"/>',
    valet:
      '<path d="m30 9 18 6v13q0 12-18 23-18-11-18-23V15Z M17 20l13 7 13-7v14l-13-7-13 7Z"/><circle cx="30" cy="37" r="1.5" fill="currentColor"/>',
  }
  function manorCrest(role) {
    return `<span aria-hidden="true" class="nv-seal manor-die nv-${role}"><svg viewBox="0 0 60 60" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="30" cy="30" r="28" stroke-width="1"/><circle cx="30" cy="30" r="26.5" stroke-width=".7" stroke-dasharray="1 3"/>
      ${dies[role]}</svg></span>`
  }
  const seal = (role, size = 21) =>
    dies[role]
      ? manorCrest(role)
      : wolfCrests.includes(role)
        ? window.WolfUI.crest(role)
        : `<span class="nv-seal nv-${role}" aria-hidden="true">${icon(roles[role].icon, size, 2.2)}</span>`
  const nightLabel = (n) => t('Night ', 'Đêm ') + n
  const dayLabel = (n) => t('Day ', 'Ngày ') + n

  function guide() {
    const all = wolves()
      ? ['wolf', ...packRoles, 'villager', 'seer', 'protector', 'hunter', ...villageRoles]
      : ['murderer', ...killers, 'civil', 'detective', 'doctor', 'witness', ...guestRoles]
    const list = all
      .map((r) => {
        const evil = r === lineup().enemy || packRoles.includes(r) || killers.includes(r)
        return `<div class="role roleGuideItem" data-team="${evil ? 'pack' : 'town'}">
        ${seal(r)}
        <div class="roleTitle"><b>${roleName(r)}</b>
          <span class="teamTag ${evil ? 'spy' : ''}">${team(evil)}</span>
        </div>
        <p class="small">${t(...roles[r].guide)}</p>
      </div>`
      })
      .join('')
    const filters = `<div class="wolf-filters" role="group" aria-label="${t('Team', 'Phe')}">
      ${[
        ['all', t('All', 'Tất cả')],
        ['pack', team(true)],
        ['town', team(false)],
      ]
        .map(([key, label]) => button('wolfFilter', label, '', key, `aria-pressed="${key === 'all'}"`))
        .join('')}
    </div>`
    show(
      'roles',
      t('Role guide', 'Hướng dẫn vai trò'),
      `<div class="stack nv-guide">${filters}${list}</div>`,
    )
  }
  const guideButton = () =>
    button('roles', icon('circle-question-mark', 17) + t('Role guide', 'Xem vai trò'), 'textLink')
  function rules() {
    const steps = [
      [
        'venetian-mask',
        t('Keep your role secret', 'Giữ kín vai trò'),
        wolves()
          ? t(
              'With 4–20 players, hunt down every wolf before the pack equals or outnumbers the other survivors.',
              'Chơi từ 4–20 người. Loại hết sói trước khi số sói còn sống bằng hoặc nhiều hơn số người còn lại.',
            )
          : t(
              'With 4–20 players, catch every murderer before they equal or outnumber the other guests.',
              'Chơi từ 4–20 người. Tìm hết sát nhân trước khi số sát nhân bằng hoặc nhiều hơn số khách còn lại.',
            ),
      ],
      [
        'moon',
        t('Act in silence', 'Hành động trong im lặng'),
        t(
          'Everyone acts at the same time. Look only at your screen, pick or pass, then close your eyes until dawn. Attackers see each other’s picks. The top target is attacked. The Mastermind can break a tie, otherwise it’s random.',
          'Mọi người hành động cùng lúc. Chỉ nhìn màn hình của mình, chọn mục tiêu hoặc bỏ lượt, rồi nhắm mắt đến khi trời sáng. Phe tấn công thấy lựa chọn của nhau. Người được chọn nhiều nhất bị tấn công. Nếu hòa, Chủ mưu có thể phân định, nếu không thì chọn ngẫu nhiên.',
        ),
      ],
      [
        'sunrise',
        t('Compare stories', 'Đối chiếu lời khai'),
        t(
          'Check your private report at dawn. Talk out loud or use room chat. Listen for details that don’t add up. Eliminated players watch in silence.',
          'Xem báo cáo riêng khi trời sáng. Trò chuyện trực tiếp hoặc trong khung chat. Chú ý những chi tiết vô lý. Ai bị loại chỉ được theo dõi.',
        ),
      ],
      [
        'vote',
        t('Decide together', 'Cùng bỏ phiếu'),
        t(
          'Vote one player out or vote to skip. If Skip beats every player, nobody leaves. A tied vote gets one runoff. Another tie spares everyone.',
          'Bầu loại một người hoặc chọn không loại ai. Nếu phiếu bỏ qua dẫn đầu, không ai bị loại. Nếu hòa, bầu lại một lần. Hòa lần nữa thì không ai bị loại.',
        ),
      ],
      [
        'hourglass',
        t('Before time runs out', 'Trước khi hết giờ'),
        t(
          'Missing a night choice or ballot means you sit it out. The host can move the game along. Three full rounds without an elimination end in a draw.',
          'Bạn sẽ mất lượt nếu hết giờ mà chưa chọn. Chủ phòng có thể chuyển lượt sớm. Ba vòng trọn vẹn không ai bị loại thì hòa.',
        ),
      ],
    ]
    if (wolves()) {
      steps[1][2] = t(
        'Everyone acts at the same time. Look only at your screen, choose a target or pass, then close your eyes until dawn.',
        'Mọi người hành động cùng lúc. Chỉ nhìn màn hình của mình, chọn mục tiêu hoặc bỏ lượt, rồi nhắm mắt đến khi trời sáng.',
      )
      steps.splice(2, 0, [
        'paw-print',
        t('Hunt as a pack', 'Bầy sói đi săn'),
        packRules() + ' ' + packTies(),
      ])
    }
    show(
      'rules',
      gameTitle(),
      `<div class="guide stack">
      ${button('roles', icon('venetian-mask') + t('Meet the roles', 'Tìm hiểu vai trò'), 'btn plum full')}
      ${steps.map(([symbol, heading, detail]) => `<div class="row role"><span class="badgeIcon">${icon(symbol, 20)}</span><div class="grow"><b>${heading}</b><p class="small">${detail}</p></div></div>`).join('')}
      </div>`,
    )
  }

  function seating(o) {
    const keys = ['investigator', 'guard', 'extra']
    const enemyOptions = wolves() ? packRoles : killers
    const allyOptions = wolves() ? villageRoles : guestRoles
    const additions = [...enemyOptions, ...allyOptions]
    const pack = enemyOptions.filter((key) => o[key]).length
    const special =
      keys.filter((key) => o[key]).length +
      allyOptions.filter((key) => o[key]).length +
      Number(!!o.twins)
    const auto = (count) => Math.max(1, pack, Math.min(Math.floor(count / 4), 20 - special))
    const invalidPack = !!o.enemies && o.enemies < pack
    let minimum = 4
    for (; minimum <= 20; minimum++) {
      const enemies = o.enemies || auto(minimum)
      if (!invalidPack && enemies * 2 < minimum && enemies + special <= minimum) break
    }
    return { keys, enemyOptions, allyOptions, additions, pack, special, auto, invalidPack, minimum }
  }
  const minimum = (options) => seating(options).minimum

  function settings() {
    const o = S.options
    const n = S.players.filter((p) => p.online).length
    const lineupByOption = lineup()
    const { keys, enemyOptions, allyOptions, additions, pack, special, auto, invalidPack, minimum } =
      seating(o)
    const enemies = o.enemies || auto(n)
    const needed = minimum - n
    const overCapacity = minimum > 20
    const block = invalidPack || needed > 0
    const select = (key, title, values) => `<label>${title}
      <span class="selectWrap">${icon('chevron-down', 16)}
      <select class="full" data-set="${key}" ${host ? '' : 'disabled'}>
      ${values
        .map((v) => {
          const label =
            key === 'enemies'
              ? v || t('Auto', 'Tự động') + ' · ' + auto(n)
              : v
                ? v + (wolves() ? t('s', ' giây') : t(' sec', ' giây'))
                : t('Off', 'Tắt')
          return `<option value="${v}" ${v === o[key] ? 'selected' : ''}>${label}</option>`
        })
        .join('')}</select></span></label>`
    const cards = (group) =>
      group
        .map((key) => {
          const role = lineupByOption[key] || key
          const check = host && o[key] ? `<span class="checkbox">${icon('check', 13, 3.5)}</span>` : ''
          const label =
            seal(role, 19) + `<span>${roleName(role)}${role === 'twins' ? ' ×2' : ''}</span>` + check
          const cls = 'roleOption' + (o[key] ? ' on' : '')
          return host
            ? button('toggle', label, cls, key, `aria-pressed="${o[key]}"`)
            : o[key]
              ? `<div class="${cls}">${label}</div>`
              : ''
        })
        .join('')
    const chosenExtras = additions.filter((key) => o[key])
    const roleOptions = cards(!host ? [...keys, ...chosenExtras] : keys)
    const moreRoles = !host
      ? ''
      : `<details class="wolf-more" data-keep="wolf-more">
      <summary>${icon('sparkles', 18)}<b class="grow">${t('More roles', 'Thêm vai trò')}</b>
        <span>${chosenExtras.length}/${additions.length}</span>${icon('chevron-down', 16)}</summary>
      <div class="wolf-groups">
        <div><b>${team(true)}</b><p>${wolves() ? t('Replace regular wolves. Auto adjusts the pack size.', 'Thay thế sói thường. Chọn Tự động để đủ chỗ trong bầy.') : t('Replace regular murderers. Auto makes room for your picks.', 'Thay sát nhân thường. Chọn Tự động để đủ chỗ cho các vai đã chọn.')}</p></div>
        <div class="roleGrid nv-options wolf-pair">${cards(enemyOptions)}</div>
        <div><b>${team(false)}</b><p>${wolves() ? t('The Twins need two seats.', 'Song sinh cần hai chỗ.') : t('Each takes one guest seat.', 'Mỗi vai dành cho một vị khách.')}</p></div>
        <div class="roleGrid nv-options">${cards(allyOptions)}</div>
        ${guideButton()}
      </div></details>
      ${chosenExtras.length ? `<p class="wolf-selected">${chosenExtras.map(roleName).join(' · ')}</p>` : ''}`
    const lineupText = invalidPack
      ? t(
          `Choose Auto or at least ${pack} ${wolves() ? 'wolves' : 'murderers'}.`,
          `Chọn Tự động hoặc ít nhất ${pack} ${wolves() ? 'sói' : 'sát nhân'}.`,
        )
      : overCapacity
        ? t(
            'This setup needs over 20 seats. Choose Auto or remove a role.',
            'Cấu hình vượt quá 20 người. Chọn Tự động hoặc bớt một vai.',
          )
        : needed > 0
          ? t(`This setup needs ${minimum} players.`, `Cần ${minimum} người cho cấu hình này.`)
          : [
              [enemies, wolves() ? t('Wolves', 'Sói') : t('Murderers', 'Sát nhân')],
              [
                special,
                wolves()
                  ? t('Special villagers', 'Dân đặc biệt')
                  : t('Special guests', 'Khách đặc biệt'),
              ],
              [
                n - enemies - special,
                wolves() ? t('Villagers', 'Dân thường') : t('Civilians', 'Dân thường'),
              ],
            ]
              .map(([count, title]) => `<span><b>${count}</b>${title}</span>`)
              .join('')
    const toggle = (key, label) =>
      host
        ? button(
            'toggle',
            `<span class="grow">${label}</span><span class="switch"></span>`,
            'toggle',
            key,
            `id="toggle-${key}" role="switch" aria-checked="${o[key]}"`,
          )
        : `<div class="between small"><span>${label}</span><b>${o[key] ? t('On', 'Bật') : t('Off', 'Tắt')}</b></div>`
    const start = invalidPack
      ? wolves()
        ? t('Increase wolf count', 'Tăng số sói')
        : t('Add a murderer', 'Thêm sát nhân')
      : overCapacity
        ? t('Too many roles', 'Quá nhiều vai')
        : needed > 0
          ? icon('users-round', 19) +
            t(
              'Waiting for ' + needed + ' more player' + (needed === 1 ? '' : 's'),
              'Cần thêm ' + needed + ' người chơi',
            )
          : icon('play') + t('Start game', 'Bắt đầu')
    return `<section class="panel stack settings nv-settings ${host ? '' : 'guest'}">
      <h2 class="row">${icon('settings-2', 23)}${t('Game settings', 'Cài đặt ván chơi')}</h2>
      <div class="nv-numbers">
      ${select('enemies', wolves() ? t('Wolves', 'Số sói') : t('Murderers', 'Sát nhân'), [0, 1, 2, 3, 4, 5, 6])}
      ${select('nightTimer', t('Night', 'Ban đêm'), [20, 30, 45, 60, 90])}
      ${select('dayTimer', t('Discussion', 'Thảo luận'), [0, 30, 60, 90, 120, 180])}</div>
      <div class="between roleHeading"><b>${t('Special roles', 'Vai đặc biệt')}</b>${guideButton()}</div>
      ${roleOptions ? `<div class="roleGrid nv-options">${roleOptions}</div>` : `<small>${t('No special roles', 'Không có vai đặc biệt')}</small>`}
      ${moreRoles}
      <small class="wolf-lineup ${block ? 'needs' : ''}" role="status">${lineupText}</small>
      <details class="revealOptions" data-keep="night-reveal">
        <summary>${icon('eye', 19)}<span class="grow">${t('Role reveals', 'Hiện vai trò')}</span>${icon('chevron-down', 17)}</summary>
        <div class="switches">${toggle('reveal', t('Reveal eliminated roles', 'Hiện vai người bị loại'))}
        ${toggle('autoReveal', t('Show all roles at the end', 'Hiện tất cả vai khi hết ván'))}</div>
      </details>
      ${
        host
          ? `<div class="stack starter">${button('start', start, 'btn sun full', '', block ? 'disabled' : '')}</div>
        <div class="defaultControls" aria-live="polite">${defaultControls()}</div>`
          : ''
      }
    </section>`
  }

  // The sun climbs over the pines when the village wakes.
  const pine = (x, y, scale) =>
    `<path transform="translate(${x},${y}) scale(${scale})" d="M0 0L-7 15l4-1-8 13 6-2-9 15h12v10h4V40h11L5 25l6 2-8-13 4 1Z"/>`
  const forest = `<g fill="currentColor">
    ${pine(46, 36, 0.82)}${pine(67, 21, 1.1)}${pine(84, 41, 0.7)}${pine(137, 4, 1.3)}
    <path d="M0 80Q42 51 109 68T160 50V80Z"/></g>
    <g fill="#0e1b2d">${pine(28, 51, 0.77)}${pine(56, 39, 1.03)}${pine(79, 45, 0.89)}${pine(126, 31, 1)}${pine(151, 14, 1.43)}
    <path d="M72 80l12-17 1-20 9 7q9-3 17 0l9-8-1 20 9 18Z"/></g>
    <path class="nv-eyes" fill="#ffd56a" d="M91 58l8 3q-7 5-8-3Zm22 0-8 3q7 5 8-3Z"/>`
  function scene() {
    return `<svg class="nv-sky" viewBox="0 0 160 80" aria-hidden="true">
      <circle class="nv-orb" cx="101" cy="31" r="22"/>
      <path class="nv-mist" fill="#fff" d="M8 44q41-14 60-8l51-3-38 7q-19 8-73 4Zm96-25 22-4 23 2-27 3Z"/>
      ${forest}
    </svg>`
  }
  // This is the owner's three-step night, never a tally of other players' actions.
  function nightTrail() {
    const step = S.secret.target ? 2 : revealed ? 1 : 0
    const steps = [
      ['eye', t('Look', 'Xem')],
      [wolves() ? 'footprints' : 'key-round', t('Choose', 'Chọn')],
      ['moon', t('Sleep', 'Ngủ')],
    ]
    return `<ol class="nv-trail" aria-label="${t('Your night', 'Đêm của bạn')}">${steps
      .map(
        ([symbol, label], i) =>
          `<li ${i === step ? 'aria-current="step"' : i < step ? 'class="done"' : ''}>${icon(i < step ? 'check' : symbol, 15)} ${label}</li>`,
      )
      .join('')}</ol>`
  }
  // A carved eye on the forest moon, or a brass eye above the manor mantel.
  const eye = `<g stroke="currentColor" fill="none" stroke-linecap="round" stroke-width="2">
    <g class="nv-iris">
      <path d="M125 47Q160 14 195 47Q160 80 125 47Z" stroke-width="2.4"/>
      <circle cx="160" cy="47" r="12"/><circle cx="160" cy="47" r="7" fill="currentColor"/>
      <circle cx="164" cy="43" r="3.4" fill="#2b1519" stroke="none"/>
      <path d="M160 24V18M143 27l-3-5M177 27l3-5"/>
    </g>
    <path class="nv-lid" d="M127 43Q160 70 193 43M138 51l-5 6M148 55l-2 7M160 57v7M172 55l2 7M182 51l5 6" stroke-width="2.6"/>
    </g>`
  const sconce = `<g stroke="#c39958" stroke-width="1.25" fill="none">
    <path d="M19 85h46M26 81h32M28 77q14 0 14-17 0 17 14 17M42 64V52m-9 0h18m-15 4h12"/>
    <path d="M38 52V33l4 2 4-2v19Z" fill="#d8ac6d"/>
    <path d="M42 35v-6"/>
    <path class="manor-spark" fill="#fff0b9" stroke="none" d="M42 30C33 27 43 21 42 14C45 19 49 28 42 30Z"/>
    <path class="manor-smoke" stroke="#efdac3" d="M42 31C56 23 29 21 44 10"/>
    </g>`
  const mantel = `<svg class="nv-nocturne manor-mantel" viewBox="0 0 320 95" aria-hidden="true">
    <g stroke="currentColor" fill="none">
      <path d="M4 42H24M4 47H24M296 42H316M296 47H316M56 42H101L160 4 219 42H264M56 47H103L160 10 217 47H264M56 52H101L160 90 219 52H264M110 52L160 84 210 52" opacity=".8"/>
      <path d="M77 47l6 7 6-7-6-7Zm154 0 6 7 6-7-6-7Z" fill="currentColor"/>
    </g>${sconce}<g transform="translate(320 0) scale(-1 1)">${sconce}</g>${eye}</svg>`
  function nightScene() {
    const sleeping = !!S.secret?.target
    const waiting = sleeping || !me.alive
    const headline = waiting
      ? sleeping
        ? t('Close your eyes', 'Nhắm mắt lại')
        : wolves()
          ? t('The village sleeps', 'Dân làng đang ngủ')
          : t('The manor sleeps', 'Dinh thự chìm vào giấc ngủ')
      : wolves()
        ? t('Night in the village', 'Đêm trong làng')
        : t('Midnight strikes', 'Đã điểm nửa đêm')
    const detail = waiting
      ? sleeping
        ? t('Choice locked. Wait for dawn in silence.', 'Đã chốt. Giữ im lặng đến khi trời sáng.')
        : t(
            'Dawn comes when everyone has chosen or time runs out.',
            'Trời sáng khi mọi người chọn xong hoặc hết giờ.',
          )
      : t(
          'Look only at your screen. Everyone acts in silence.',
          'Chỉ nhìn màn hình của mình. Mọi người cùng giữ im lặng.',
        )
    return `<div class="nv-nightScene ${waiting ? 'nv-locked' : ''}">
      ${wolves() ? window.WolfUI.moonWatch(eye) : mantel}
      <div role="status"><h3>${headline}</h3><p>${detail}</p></div>
      ${me.alive ? button('reveal', icon(sleeping ? 'lock' : 'eye', 18) + (sleeping ? t('Review my choice', 'Xem lại lựa chọn') : t('Choose my action', 'Chọn hành động')), sleeping ? 'nv-review' : 'btn sun full', '', 'aria-expanded="false"') : ''}
      </div>`
  }

  function banner() {
    const n = S.players.filter((p) => p.alive).length
    const title = {
      reveal: t('Secret roles', 'Vai bí mật'),
      night: nightLabel(S.round),
      discuss: dayLabel(S.round),
      vote: S.runoff ? t('Runoff', 'Bầu lại') : t('Vote', 'Bỏ phiếu'),
      recap: t('Dusk', 'Hoàng hôn'),
    }[S.phase]
    const clock = S.deadline
      ? `<span class="nv-clock" role="timer">${icon('timer', 15)}<b id="clock"></b></span>`
      : ''
    const progress = S.deadline ? '<span aria-hidden="true" class="nv-time"><i></i></span>' : ''
    if (isManor())
      return `<div class="manor-chapter">${progress}${watchFace()}
        <div class="grow"><small>Midnight Manor</small><h2>${title}</h2></div>
        <div class="manor-count">${clock}<span>${t(n + ' alive', 'Còn ' + n + ' người')}</span></div></div>`
    return `<div class="nv-scenery">${progress}
      ${scene()}
      <div class="nv-skyText">
        <h2>${title}</h2>
        <div class="nv-digits">${clock}<span>${t(n + ' alive', 'Còn ' + n + ' người')}</span></div>
      </div>
    </div>`
  }

  function tick(seconds) {
    const bar = document.querySelector('.nv-time i')
    if (!bar) return
    const full =
      S.phase === 'night'
        ? S.options.nightTimer
        : S.phase === 'discuss'
          ? S.options.dayTimer
          : S.phase === 'recap'
            ? 20
            : 60
    bar.style.transform = `scaleX(${Math.max(0, Math.min(1, seconds / full))})`
    bar.parentElement.classList.toggle('urgent', seconds <= 10)
  }
  function reportText(r) {
    const name = `<b>${esc(r.name)}</b>`
    switch (r.kind) {
      case 'detective':
        return (
          name +
          (r.evil ? t(' is a murderer.', ' là sát nhân.') : t(' appears innocent.', ' có vẻ vô tội.'))
        )
      case 'locked':
        return t(
          'Your door was locked. Your action was blocked.',
          'Cửa phòng bị khóa. Hành động của bạn đã bị chặn.',
        )
      case 'locksmith':
        return t('You locked in ', 'Bạn đã khóa cửa phòng ') + name + '.'
      case 'coroner':
        return (
          name +
          ' · ' +
          roleName(r.role) +
          (r.destination
            ? t('. Last visit · ', '. Lần ghé cuối · ') + esc(r.destination)
            : t('. No visit on their last night.', '. Đêm cuối không ghé phòng ai.'))
        )
      case 'barrister':
        return (
          t('An alibi protects ', 'Chứng cứ ngoại phạm bảo vệ ') +
          name +
          t(' in today’s vote.', ' trong lượt bầu hôm nay.')
        )
      case 'valet':
        return r.success
          ? t('You died protecting ', 'Bạn đã chết thay ') + name + '.'
          : t('You guarded ', 'Bạn đã đứng gác cho ') + name + '.'
      case 'oracle':
        return (
          (r.evil
            ? t('At least one wolf among ', 'Có ít nhất một sói trong hai người ')
            : t('No wolves among ', 'Không có sói trong hai người ')) +
          r.neighbors.map(esc).join(t(' and ', ' và ')) +
          '.'
        )
      case 'courier':
        return t('You sent your letter to ', 'Bạn đã gửi thư cho ') + name + '.'
      case 'letter':
        return (
          t('A signed letter confirms ', 'Thư có chữ ký xác nhận ') +
          name +
          t(' is the Courier.', ' là Người đưa thư.')
        )
      case 'inspector':
        return (
          name +
          (!r.ballot
            ? t(' cast no ballot yesterday.', ' không bỏ phiếu hôm qua.')
            : r.ballot.abstain
              ? t(' voted to skip yesterday.', ' đã bầu không loại ai hôm qua.')
              : t(' voted yesterday against ', ' hôm qua đã bầu loại ') + esc(r.ballot.name) + '.')
        )
      case 'bard':
        return (
          name +
          (r.active
            ? t(' went out last night.', ' đã ra ngoài đêm qua.')
            : t(' made no sound last night.', ' không gây tiếng động đêm qua.'))
        )
      case 'concierge':
      case 'tracker':
        return (
          name +
          (r.visitors.length
            ? t(' visited ', ' đã ghé thăm ') + esc(r.visitors[0]) + '.'
            : t(' left no tracks.', ' không để lại dấu vết.'))
        )
      case 'witch':
        return t('You poisoned ', 'Bạn đã đầu độc ') + name + '.'
      case 'blacksmith':
        return t('You gave a ward to ', 'Bạn đã trao bùa cho ') + name + '.'
      case 'medium':
      case 'seer':
        return name + ' · ' + roleName(r.role)
      case 'doctor':
      case 'protector':
        return r.success
          ? t('You blocked the attack on ', 'Bạn đã chặn đòn tấn công nhắm vào ') + name + '.'
          : t('Your shield on ', 'Lá chắn của bạn dành cho ') +
              name +
              t(' blocked no attacks.', ' không chặn đòn nào.')
      case 'ranger':
      case 'witness':
        return r.visitors.length
          ? t('Visitors to ', 'Người ghé phòng ') + name + ' · ' + r.visitors.map(esc).join(', ')
          : t('No visitors seen at ', 'Không thấy ai ghé phòng ') + name + '.'
      case 'hunter':
        return t('You marked ', 'Bạn đã nhắm ') + name + '.'
      case 'alpha':
      case 'cub':
      case 'wolf':
      case 'mastermind':
      case 'direwolf':
      case 'mistwolf':
      case 'forger':
      case 'prowler':
      case 'murderer':
        return (
          (r.success
            ? name + t(' fell to your team.', ' đã bị phe bạn loại.')
            : t('Your attack on ', 'Đòn tấn công của bạn nhắm vào ') +
              name +
              t(' was blocked.', ' đã bị chặn.')) +
          (r.role ? t(' True role · ', ' Vai thật · ') + roleName(r.role) + '.' : '') +
          (r.visitors
            ? r.visitors.length
              ? t(' Guests who visited · ', ' Khách ghé thăm · ') + r.visitors.map(esc).join(', ')
              : t(' No guests visited.', ' Không có khách ghé thăm.')
            : '')
        )
      default:
        return (
          name +
          ' · ' +
          (r.success
            ? t('Correct prediction!', 'Đoán đúng!')
            : t('Missed this time.', 'Lần này đoán sai.'))
        )
    }
  }

  function reportBook() {
    const reports = S.secret.reports
    if (!reports.length) return ''
    const shown = reports.filter((r) => r.round === reports.at(-1).round).length
    const rows = [...reports].reverse().map(
      (r) => `<div class="nv-report">
      <strong>${icon('notebook-pen', 15)}${nightLabel(r.round)}</strong>
      <span>${reportText(r)}</span></div>`,
    )
    return (
      rows.slice(0, shown).join('') +
      (rows.length > shown
        ? `<details class="nv-past" data-keep="private-${S.round}"><summary>${t('Earlier notes', 'Ghi chép trước đó')} · ${rows.length - shown}</summary>${rows.slice(shown).join('')}</details>`
        : '')
    )
  }
  function targetName(id) {
    if (id === 'skip') return t('Passed', 'Bỏ lượt')
    if (id === S.me) return t('You', 'Bạn')
    return esc(player(id)?.name || t('Waiting…', 'Đang chờ…'))
  }
  function allies() {
    const allies = S.secret.allies
    if (!allies.length) return ''
    const night = S.phase === 'night'
    const waiting = allies.filter((a) => !night || !a.target).map((a) => esc(a.name))
    // Group identical decisions so a full pack doesn't repeat a long name
    // before the player can reach their own choices on a small screen.
    const picks = new Map()
    if (night)
      for (const ally of allies) {
        if (!ally.target) continue
        if (!picks.has(ally.target)) picks.set(ally.target, [])
        picks.get(ally.target).push(esc(ally.name))
      }
    return `<div class="nv-allies">
      <strong>${wolves() ? t('Your pack', 'Bầy sói của bạn') : t('Accomplices', 'Đồng phạm')}</strong>
      ${waiting.length ? `<span>${night ? t('Waiting for ', 'Đang chờ ') : ''}${waiting.join(', ')}</span>` : ''}
      ${[...picks].map(([id, names]) => `<div class="nv-allyChoice"><span>${names.join(', ')}</span> <b>${icon('arrow-right', 14)} ${targetName(id)}</b></div>`).join('')}
    </div>`
  }
  // A concise prompt leaves room for target buttons, even on small phones.
  const instructions = {
    mastermind: [
      'Choose an attack target to break a tie.',
      'Chọn mục tiêu tấn công để phân định khi hòa.',
    ],
    concierge: ['See whose room this person visits.', 'Xem người này ghé phòng ai.'],
    courier: [
      'Reveal your role to one person. Pass to keep the letter.',
      'Tiết lộ vai của bạn cho một người. Bỏ lượt để giữ thư.',
    ],
    inspector: [
      'Read one player’s final vote from yesterday.',
      'Xem phiếu cuối cùng hôm qua của một người.',
    ],
    direwolf: ['Join the hunt to learn the victim’s role.', 'Tham gia đi săn để biết vai của nạn nhân.'],
    bard: ['Hear if someone leaves their home.', 'Nghe xem ai đó có ra khỏi nhà không.'],
    prowler: ['Attack and see who else visits.', 'Tấn công để biết khách nào ghé thăm.'],
    locksmith: [
      'Cancel one night action. Pass to keep your key.',
      'Chặn một hành động đêm nay. Bỏ lượt để giữ chìa khóa.',
    ],
    coroner: ['Learn their role and last visit.', 'Xem vai và lần ghé thăm cuối của người đã chết.'],
    barrister: [
      'Save someone from today’s vote. Pass to keep your alibi.',
      'Cứu một người khỏi bầu loại hôm nay. Bỏ lượt để dành.',
    ],
    valet: ['If the attack succeeds, you die in their place.', 'Nếu họ bị ám sát, bạn chết thay họ.'],
    oracle: [
      'Check both living neighbors of one player for wolves.',
      'Chọn một người. Xem hai người còn sống cạnh họ có sói không.',
    ],
    murderer: ['Choose a guest to attack.', 'Chọn khách để tấn công.'],
    detective: [
      'Find out if someone is a murderer.',
      'Chọn một người để biết họ có phải sát nhân không.',
    ],
    doctor: [
      'Shield a guest. You can save yourself once.',
      'Bảo vệ một vị khách. Bạn được tự cứu một lần.',
    ],
    witness: ['Watch a room to learn who visits.', 'Theo dõi một phòng để biết ai ghé qua.'],
    civil: [
      'Predict the victim for fun. It won’t change the outcome.',
      'Đoán vui ai sẽ là nạn nhân. Dự đoán không ảnh hưởng kết quả.',
    ],
    wolf: ['Choose someone to hunt.', 'Chọn con mồi cho đêm nay.'],
    alpha: ['Pick prey to break a tie.', 'Chọn con mồi để phân định khi hòa.'],
    seer: ['Learn someone’s role at dawn.', 'Chọn một người để biết vai của họ khi trời sáng.'],
    protector: ['Shield another player from the pack.', 'Bảo vệ người khác khỏi bầy sói.'],
    hunter: [
      'If you die tonight or in the next vote, you shoot this player.',
      'Nếu bị loại đêm nay hoặc ở lượt bầu kế tiếp, bạn sẽ bắn người này.',
    ],
    witch: [
      'One potion. Pass to save it. Poison bypasses all protection.',
      'Chỉ có một liều thuốc độc, xuyên mọi bảo vệ. Bỏ lượt để dành.',
    ],
    tracker: ['Find out whom this player visits.', 'Tìm hiểu người này ghé thăm ai.'],
    ranger: ['Learn who visits this home.', 'Xem ai ghé thăm nhà này.'],
    medium: ['Learn an eliminated player’s true role.', 'Hỏi vai thật của một người đã chết.'],
    blacksmith: [
      'Give someone one ward against a wolf attack. Pass to save it.',
      'Trao một bùa chống sói. Bỏ lượt để dành bùa.',
    ],
    villager: [
      'Guess who dies tonight. It won’t change the outcome.',
      'Đoán vui ai sẽ chết đêm nay. Dự đoán không ảnh hưởng kết quả.',
    ],
  }
  function actionRole(s) {
    if (s.role === 'cub' || s.role === 'mistwolf') return 'wolf'
    if (s.role === 'forger') return 'murderer'
    if (s.spent && ['locksmith', 'barrister', 'courier'].includes(s.role)) return 'civil'
    if (!instructions[s.role] || (['witch', 'blacksmith'].includes(s.role) && s.spent)) return 'villager'
    return s.role
  }
  function privateNotes(s) {
    const facts = []
    if (s.twin) facts.push(t('Your twin', 'Người song sinh') + ' · ' + esc(s.twin.name))
    if (s.empowered)
      facts.push(
        t('The pack bypasses the Protector tonight.', 'Đêm nay bầy sói xuyên qua lá chắn của Bảo vệ.'),
      )
    if (s.spent) {
      const note = {
        forger: ['Your forged papers have been used.', 'Giấy tờ giả của bạn đã được dùng.'],
        courier: ['Letter sent.', 'Đã gửi thư.'],
        locksmith: ['Key used.', 'Đã dùng chìa khóa.'],
        barrister: ['Alibi used.', 'Đã dùng chứng cứ ngoại phạm.'],
        witch: ['Potion used.', 'Đã dùng thuốc độc.'],
        blacksmith: ['Ward given.', 'Đã trao bùa.'],
        elder: ['You used your extra life.', 'Bạn đã dùng mạng dự phòng.'],
        fool: ['You used your second chance.', 'Bạn đã dùng cơ hội thứ hai.'],
      }[s.role]
      if (note) facts.push(t(...note))
    }
    if (s.role === 'mayor' && S.phase === 'vote')
      facts.push(t('Your vote counts twice.', 'Phiếu của bạn được tính hai lần.'))
    return facts.length ? `<div class="nv-facts">${facts.join(' · ')}</div>` : ''
  }
  function privateCard() {
    const s = S.secret
    if (!s) return ''
    const night = S.phase === 'night'
    const dealing = S.phase === 'reveal'
    const unplayed = night && me.alive && !s.target
    const latestReport = s.reports.at(-1)?.round === S.round
    const label = dealing ? t('Reveal my role', 'Xem vai của tôi') : t('Private report', 'Báo cáo riêng')
    const back = dealing
      ? isManor()
        ? `<span class="manor-wax" aria-hidden="true"><i>M</i></span>`
        : `<span class="wolfBack" aria-hidden="true"><span class="nv-seal nv-hidden"></span></span>`
      : ''
    const hide = button(
      'reveal',
      icon('eye-off', 18) + `<span>${t('Hide', 'Ẩn')}</span>`,
      'nv-hide',
      '',
      `aria-expanded="true" aria-label="${t('Hide', 'Ẩn')}"`,
    )
    const heading = `<div class="center nv-identity">${seal(s.role, 25)}
      <div><small>${team(s.team === 'evil')}</small><h3>${roleName(s.role)}</h3></div>${hide}</div>`
    const contents = revealed
      ? `<div class="nv-revealed">
      ${heading}
      ${dealing || unplayed ? `<p>${t(...(dealing ? roles[s.role].guide : instructions[actionRole(s)]))}</p>` : ''}
      ${privateNotes(s)}
      ${allies()}
      ${s.target ? `<p>${t('Your choice', 'Bạn đã chọn')} · <b>${targetName(s.target)}</b></p>` : ''}
      ${!night && !dealing ? (latestReport ? '' : `<p>${t('No new findings tonight.', 'Đêm nay không có tin mới.')}</p>`) + reportBook() : ''}
      </div>`
      : ''
    return `<div class="secret nv-private stack ${back ? 'deal' : ''} ${revealed ? 'opened' : ''}">
      ${contents}
      ${revealed ? '' : button('reveal', back + `<span class="row">${icon(dealing ? 'eye' : 'lock', 18)}<span>${label}</span></span>`, 'full', '', 'aria-expanded="false" ' + tip(label))}
    </div>`
  }
  const alive = () => S.players.filter((p) => p.alive)
  function ready(label) {
    const count = alive().filter((p) => !p.ready).length
    return me.alive && !me.ready
      ? button('ready', icon('check') + label, 'btn sun full')
      : `<p class="small center" role="status">${t('Waiting for ' + count + ' more…', 'Chờ thêm ' + count + ' người…')}</p>`
  }
  function targetGrid(night) {
    const candidates = (night ? S.players : alive()).filter((p) =>
      night ? S.secret.targets.includes(p.id) : p.id !== S.me && (!S.runoff || S.runoff.includes(p.id)),
    )
    return `<div class="voteGrid nv-targets" role="group" aria-label="${night ? t('Night targets', 'Mục tiêu đêm nay') : t('Candidates', 'Người được bầu')}">${candidates
      .map((p) => {
        const support = night ? S.secret.allies.filter((a) => a.target === p.id).length : 0
        const badge = support
          ? `<span class="nv-support" aria-label="${t('Allies targeting this player', 'Đồng đội đã chọn người này')}">${icon(wolves() ? 'paw-print' : 'crosshair', 13)}${support}</span>`
          : ''
        return button(
          night ? 'night' : 'vote',
          face(p.avatar, 36) + `<span class="grow">${targetName(p.id)}</span>` + badge,
          'choice' + (support ? ' nv-backed' : ''),
          p.id,
        )
      })
      .join('')}</div>`
  }
  const packRules = () =>
    t(
      'With two or more wolves alive, tap a target to share your vote with the pack. No typing. Change it until you lock it. Your last pick counts even if the timer runs out or the host ends the night early. Pass to abstain.',
      'Khi còn ít nhất hai sói, chạm vào mục tiêu để cả bầy thấy phiếu. Không cần gõ chữ. Bạn được đổi ý trước khi chốt. Lựa chọn cuối vẫn tính khi hết giờ hoặc chủ phòng kết thúc đêm sớm. Bỏ lượt thì không tính phiếu.',
    )
  const packTies = () =>
    t(
      'The pack hunts the top target. If the Alpha picked a tied leader, that pick wins. Other ties are random.',
      'Bầy săn mục tiêu nhiều phiếu nhất. Nếu hòa, bầy theo Sói đầu đàn nếu sói này đã chọn một trong các mục tiêu dẫn đầu. Nếu không, chọn ngẫu nhiên.',
    )
  // The pack exists only in a living wolf's private night view. All displayed
  // votes, including our own, come from the same server snapshot.
  function packBallot(s) {
    const { members, leaders, winner, alpha } = s.pack
    const mine = members.find((m) => m.id === S.me)
    const pass = t('Pass', 'Bỏ lượt')
    const pickName = (id) => (id === 'skip' ? pass : id ? targetName(id) : t('Choosing…', 'Đang chọn…'))
    const leading = winner
      ? (leaders.length > 1 ? t('Alpha decides', 'Sói đầu đàn chọn') : t('Leading', 'Dẫn đầu')) +
        ' · ' +
        targetName(winner)
      : leaders.length
        ? t('Split vote · random if tied', 'Đang hòa · chọn ngẫu nhiên')
        : members.every((m) => m.pick === 'skip')
          ? t('All passed · no hunt', 'Cả bầy bỏ lượt · không săn')
          : t('No target yet', 'Chưa có mục tiêu')
    const crew = members
      .map((m) => {
        const badge = m.id === alpha ? icon('crown', 13) : ''
        return `<div class="nv-packMember" role="listitem" data-member="${esc(m.id)}" title="${targetName(m.id)} → ${pickName(m.pick)}" data-locked="${m.locked}">
      ${face(player(m.id)?.avatar, 30)}<div><strong>${badge}${targetName(m.id)}</strong>
      <span>${m.locked ? `<i ${tip(t('Locked', 'Đã chốt'))}>${icon('lock', 12)}</i>` : icon('arrow-right', 12)}${pickName(m.pick)}</span></div></div>`
      })
      .join('')
    const options = s.targets
      .map((id) => {
        const votes = members.filter((m) => m.pick === id).length
        const tally = votes
          ? `<b class="nv-packCount">${icon(mine.pick === id ? 'check' : 'paw-print', 13, 3)}${votes}</b>`
          : ''
        return button(
          'packPick',
          face(player(id)?.avatar, 31) + `<span class="grow">${targetName(id)}</span>` + tally,
          'choice',
          id,
          `aria-pressed="${mine.pick === id}"`,
        )
      })
      .join('')
    const hint =
      mine.pick === 'skip'
        ? t('Pass adds no vote to the hunt.', 'Bỏ lượt không tính phiếu săn.')
        : mine.pick
          ? t('Tap another name to change your pick.', 'Chạm tên khác để đổi phiếu.')
          : t('Tap a name. Only wolves see your pick.', 'Chạm tên để chọn. Chỉ sói thấy phiếu.')
    const lock = t('Lock vote', 'Chốt phiếu')
    return `<section class="nv-pack" aria-label="${t('Pack vote', 'Phiếu bầy sói')}">
       <div class="nv-packHead secret opened">
        ${seal(s.role, 22)}
        <div class="grow"><h3>${t('Pack vote', 'Phiếu bầy sói')}</h3><small>${roleName(s.role)}</small></div>
        <details class="nv-packRules" data-keep="pack-${S.round}">
          <summary ${tip(t('How pack voting works', 'Cách bầy sói bỏ phiếu'))}>${icon('info', 19)}${icon('x', 19)}</summary>
          <div><strong>${t('Only your pack can see this', 'Chỉ bầy sói thấy phiếu')}</strong><p>${packRules()}</p><p>${packTies()}</p>${['wolf', 'alpha'].includes(s.role) ? '' : `<p>${t(...roles[s.role].guide)}</p>`}</div>
        </details>
        ${button('reveal', icon('eye-off', 19), 'nv-hide', '', tip(t('Hide', 'Ẩn')) + ' aria-expanded="true"')}
       </div>
       <div class="nv-packList" role="list" aria-label="${t('Your pack', 'Bầy sói của bạn')}">${crew}</div>
       <div class="nv-packLead" role="status">${icon(leaders.length > 1 && !winner ? 'shuffle' : 'crosshair', 16)}<span>${leading}</span></div>
       ${privateNotes(s)}
       ${
         mine.locked
           ? `<div class="nv-packLocked">${icon('lock', 19)}<b>${t('Vote locked', 'Đã chốt')} · ${pickName(mine.pick)}</b><p>${t('Watch the pack’s picks until dawn.', 'Theo dõi lựa chọn của bầy cho tới sáng.')}</p></div>`
           : `<div class="nv-packBallot">
           <div class="voteGrid nv-targets" role="group" aria-label="${t('Tap a target', 'Chạm để chọn mục tiêu')}">${options}</div>
           <p class="nv-packHint">${hint}</p>
           <div class="nv-packActions">
             ${button('packPick', icon(mine.pick === 'skip' ? 'check' : 'skip-forward', 16) + pass, 'nv-pass', 'skip', `aria-pressed="${mine.pick === 'skip'}"`)}
             ${button('packLock', icon('lock', 16) + lock, 'btn sun nv-packLock', mine.pick || '', mine.pick ? '' : 'disabled')}
           </div>
         </div>`
       }
    </section>`
  }
  // Don't commit the old mark if the player changes targets on a slow connection.
  let marking = null
  function nightAction() {
    const s = S.secret
    if (!me.alive || !revealed) return nightScene()
    if (wolves() && s.pack) return packBallot(s)
    if (s.target) return privateCard()
    const role = actionRole(s)
    const shortLabels = {
      inspector: ['Check vote', 'Xem phiếu'],
      bard: ['Listen', 'Lắng nghe'],
      courier: ['Send letter', 'Gửi thư'],
      oracle: ['Read signs', 'Xem điềm'],
      locksmith: ['Lock door', 'Khóa cửa'],
      barrister: ['Defend', 'Bào chữa'],
      blacksmith: ['Forge ward', 'Trao bùa'],
    }
    const action = t(...(shortLabels[role] || roles[role].action))
    const previous = player(s.previous)
    const limits = []
    if (!s.targets.length)
      limits.push(
        role === 'inspector'
          ? t(
              'Pass tonight. Ballots are available from night two.',
              'Bỏ lượt đêm nay. Từ đêm thứ hai mới có phiếu.',
            )
          : t('No eligible targets. Pass to sleep.', 'Chưa có mục tiêu. Bỏ lượt để đi ngủ.'),
      )
    if (s.selfUsed) limits.push(t('You used your self-save.', 'Bạn đã dùng lượt tự cứu.'))
    if (previous?.alive && previous.id !== me.id)
      limits.push(esc(previous.name) + t(' was protected last night.', ' đã được bảo vệ đêm qua.'))
    return `${privateCard()}
      <div class="nv-pick">
        <div class="between"><h3>${icon(roles[role].icon, 19)} ${action}</h3>
        ${button('night', icon('skip-forward', 16) + t('Pass', 'Bỏ lượt'), 'nv-pass', 'skip')}</div>
        ${limits.length ? '<small>' + limits.join(' ') + '</small>' : ''}
        ${targetGrid(true)}
      </div>`
  }
  function nightBoard() {
    return (
      (me.alive ? nightTrail() : '') +
      nightAction() +
      advance(t('End night early', 'Kết thúc đêm sớm'), 'textLink') +
      (S.secret?.target || !me.alive
        ? `<details class="nv-solo" data-keep="night-puzzle"><summary>${icon('gamepad-2', 17)}${t('Play while waiting', 'Chơi trong lúc chờ')}${icon('chevron-down', 15)}</summary>${waitGame()}</details>`
        : '')
    )
  }
  function dawn(current) {
    const text = wolves()
      ? t('Wake up, village!', 'Dân làng ơi, dậy thôi!')
      : t('Open your eyes', 'Mở mắt ra nào')
    return `<div class="nv-dawn" role="status"><strong>${icon('sunrise', 19)}${text}</strong>${current}</div>`
  }
  function vote() {
    const total = alive().length,
      voted = alive().filter((p) => p.voted).length
    const counter = `<div class="between"><h3>${S.runoff ? t('Tie! Vote again', 'Hòa! Bầu lại') : t('Cast your vote', 'Bỏ phiếu loại')}</h3><span class="chip">${voted}/${total}</span></div>`
    let controls = ''
    if (me.alive) {
      if (me.voted) {
        const choice = !revealed
          ? t('Vote locked in', 'Đã chốt phiếu')
          : S.secret.vote === 'abstain'
            ? t('You voted to skip', 'Bạn đã bầu không loại ai')
            : t('Your vote', 'Phiếu của bạn') + ' · ' + targetName(S.secret.vote)
        controls = `<p class="note row">${icon('check-check')}${choice}</p>`
      } else {
        const text = S.runoff
          ? t('Another tie means everyone stays.', 'Hòa lần nữa thì không ai bị loại.')
          : t('If Skip leads, everyone stays.', 'Nếu phiếu bỏ qua dẫn đầu, không ai bị loại.')
        controls = `<p class="small">${text}</p>${abstainButton()}${targetGrid(false)}`
      }
    }
    return counter + controls + voteTools() + (me.voted || !me.alive ? waitGame() : '')
  }

  function outcome(event) {
    if (event.saved) return esc(event.saved.name) + t(' survived the vote.', ' đã thoát bầu loại.')
    if (event.name)
      return (
        esc(event.name) +
        (event.type === 'night'
          ? t(' died overnight', ' đã chết trong đêm')
          : t(' was voted out', ' đã bị bầu loại')) +
        (event.role ? ' · ' + roleName(event.role) : '')
      )
    if (event.type === 'night') return t('Everyone survived the night.', 'Đêm qua không ai chết.')
    if (event.tie) return t('Tied again. Nobody leaves.', 'Lại hòa. Không ai bị loại.')
    return event.abstained
      ? t('Skip wins. Nobody leaves.', 'Đa số chọn không loại ai.')
      : t('Vote skipped.', 'Đã bỏ qua bầu chọn.')
  }
  function summary(event) {
    if (!event) return ''
    const shot = event.shot
    const second = event.second
    const votes = event.totals.length || event.abstained ? voteBars(event) : ''
    return `<div class="nv-summary stack">
      <div class="row">${event.name ? face(event.avatar, 35) : icon(event.type === 'night' ? 'check-check' : 'hand', 24)}
        <b class="grow">${outcome(event)}</b></div>
      ${second ? `<div class="row">${icon('moon', 20)}<span class="grow">${esc(second.name)}${t(' also died overnight', ' cũng đã chết trong đêm')}${second.role ? ' · ' + roleName(second.role) : ''}.</span></div>` : ''}
      ${shot ? `<div class="row">${icon('crosshair', 20)}<span class="grow">${t('The hunter also shot ', 'Thợ săn cũng bắn ')}<b>${esc(shot.name)}</b>${shot.role ? ' · ' + roleName(shot.role) : ''}.</span></div>` : ''}
      ${votes}
      </div>`
  }
  function history() {
    if (!S.history.length) return ''
    return `<section class="panel history nv-history">
      <details data-keep="night-history"><summary>${icon('book-open-text', 20)}
        <span class="grow">${wolves() ? t('Village chronicle', 'Nhật ký làng') : t('Case file', 'Hồ sơ vụ án')}</span>${icon('chevron-down', 17)}</summary>
      ${[...S.history]
        .reverse()
        .map(
          (event) =>
            `<section><h3>${event.type === 'night' ? nightLabel(event.round) : dayLabel(event.round)}</h3>${summary(event)}</section>`,
        )
        .join('')}</details></section>`
  }

  function results() {
    const winners = wolves()
      ? { evil: t('The pack wins!', 'Bầy sói thắng!'), good: t('The village wins!', 'Dân làng thắng!') }
      : { evil: t('Murderers win!', 'Sát nhân thắng!'), good: t('Guests win!', 'Phe khách thắng!') }
    const title = winners[S.winner] || t('Draw', 'Hòa')
    const note =
      S.winner === 'draw'
        ? S.stalemate >= 3
          ? t('Three rounds passed without an elimination.', 'Ba vòng trôi qua mà không ai bị loại.')
          : t('No survivors.', 'Không còn ai sống sót.')
        : t(
            'Every winning teammate earns 1 point, even if eliminated.',
            'Mỗi người phe thắng được 1 điểm, kể cả khi đã bị loại.',
          )
    const controls = host
      ? (S.rolesRevealed
          ? ''
          : button('revealRoles', icon('eye') + t('Reveal roles', 'Hiện vai trò'), 'btn sun full')) +
        button(
          'again',
          icon('rotate-ccw', 18) + t('Back to lobby', 'Về phòng chờ'),
          S.rolesRevealed ? 'btn sun full' : 'textLink',
        )
      : S.rolesRevealed
        ? waiting()
        : `<p class="small center">${t('The host can reveal everyone’s roles.', 'Chủ phòng có thể hiện vai của mọi người.')}</p>`
    const verdict = isManor()
      ? `<div class="victory manor-verdict">${flourish}
      <span>${S.winner === 'draw' ? t('Unsolved', 'Chưa phá án') : t('Case closed', 'Khép lại vụ án')}</span><h2>${title}</h2></div>`
      : window.WolfUI.verdict(title)
    return `${verdict}
      ${summary(S.history.at(-1))}
      <p class="small center nv-endNote">${note}</p>
      ${privateCard()}
      <div class="stack resultActions">${controls}</div>`
  }

  function board() {
    if (S.phase === 'end') return results()
    const current = summary(S.history.at(-1))
    const status = me.alive
      ? ''
      : `<p class="note small center">${
          me.watch
            ? t('Watching this game', 'Bạn đang xem ván này')
            : t('You’re out. Watch quietly.', 'Bạn đã bị loại. Hãy im lặng theo dõi.')
        }</p>`
    const warning =
      S.stalemate === 2
        ? `<p class="small center nv-warning">${t('One more round without an elimination means a draw.', 'Thêm một vòng không ai bị loại là hòa.')}</p>`
        : ''
    const header = banner() + status
    switch (S.phase) {
      case 'reveal':
        return (
          header +
          privateCard() +
          (revealed
            ? `<p class="small center nv-reminder">${t('Act silently at night, then close your eyes.', 'Đêm đến, hãy chọn trong im lặng rồi nhắm mắt.')}</p>`
            : '') +
          ready(t('I’m ready', 'Sẵn sàng')) +
          advance(t('Start the night now', 'Bắt đầu đêm ngay'), 'textLink') +
          (me.ready || !me.alive ? waitGame() : '')
        )
      case 'night':
        return header + nightBoard()
      case 'discuss':
        return (
          header +
          `<div class="nv-briefing">${dawn(current)}${dossier()}</div>` +
          warning +
          meetingTable() +
          discussionQuirks() +
          `<div class="discussActions">${button('chat', icon('message-circle', 19) + t('Chat', 'Chat'), 'btn')}${ready(t('Ready to vote', 'Sẵn sàng bỏ phiếu'))}</div>` +
          voteTools()
        )
      case 'vote':
        return header + dossier() + vote()
      case 'recap':
        return (
          header +
          current +
          warning +
          (host
            ? advance(icon('moon', 19) + t('Next night', 'Đêm tiếp theo'), 'btn sun full')
            : `<p class="small center">${t('Night begins when the timer ends.', 'Đêm bắt đầu khi hết giờ.')}</p>`)
        )
    }
    return ''
  }

  function nightHint(role, target) {
    if (target === 'skip') return t('You won’t act this night.', 'Bạn sẽ không hành động đêm nay.')
    if (target === S.me)
      return t('You can do this once per game.', 'Bạn chỉ được tự cứu một lần mỗi ván.')
    if (role === 'oracle') {
      // Preview public seats only. The server checks living neighbors again at dawn.
      const seats = S.players.filter((p) => p.alive)
      const i = seats.findIndex((p) => p.id === target)
      const left = seats[(i + seats.length - 1) % seats.length].name
      const right = seats[(i + 1) % seats.length].name
      return t(
        `Current neighbors · ${left} and ${right}`,
        `Hai người cạnh họ lúc này · ${left} và ${right}`,
      )
    }
    const hints = {
      courier: [
        'Your role will be revealed to this person at dawn.',
        'Người này sẽ biết vai của bạn khi trời sáng.',
      ],
      locksmith: ['This spends your only key.', 'Bạn chỉ có một chìa khóa.'],
      barrister: ['This spends your only alibi.', 'Bạn chỉ có một lần bào chữa.'],
      valet: ['You risk dying in their place.', 'Bạn có thể chết thay họ.'],
      witch: ['This spends your only potion.', 'Bạn sẽ dùng hết thuốc độc.'],
      blacksmith: ['This spends your only ward.', 'Bạn sẽ dùng hết bùa.'],
    }
    return t(...(hints[role] || ['You can’t change this choice.', 'Bạn không thể đổi lựa chọn này.']))
  }

  function act(a, v, b) {
    if (a === 'ready' && revealed) {
      // Hide the card while the server acknowledges the player's readiness.
      revealed = false
      render()
    }
    if (isManor() && a === 'manorBook' && S?.secret) {
      casebook()
      return true
    }
    if (isManor() && a === 'manorMark' && modal === 'manorBook') {
      if (suspects.has(v)) suspects.delete(v)
      else suspects.add(v)
      b.setAttribute('aria-pressed', String(suspects.has(v)))
      return true
    }
    if (a === 'wolfFilter' && modal === 'roles') {
      dialog.querySelector('.modal').scrollTop = 0
      for (const filter of dialog.querySelectorAll('[data-a=wolfFilter]'))
        filter.setAttribute('aria-pressed', String(filter.dataset.v === v))
      for (const row of dialog.querySelectorAll('.roleGuideItem'))
        row.hidden = v !== 'all' && v !== row.dataset.team
      return true
    }
    if (a === 'roles') {
      guide()
      return true
    }
    if (a === 'packPick' || a === 'packLock') {
      const s = S?.secret
      const mine = s?.pack?.members.find((m) => m.id === S.me)
      if (
        !revealed ||
        !wolves() ||
        S?.phase !== 'night' ||
        !me.alive ||
        !mine ||
        mine.locked ||
        !v ||
        (v !== 'skip' && !s.targets.includes(v))
      )
        return true
      if (a === 'packPick') {
        const token = { prompt: S.prompt }
        marking = token
        const lock = $('.nv-packLock')
        if (lock) lock.disabled = true
        doAction('packPick', v, null, () => {
          if (marking !== token) return
          marking = null
          if (lock?.isConnected) lock.disabled = !mine.pick
        })
      } else if (v === mine.pick && (!marking || marking.prompt !== S.prompt)) {
        revealed = false
        render()
        doAction('night', mine.pick)
      }
      return true
    }
    if (a === 'night') {
      const s = S.secret
      if (!s || s.target || !me.alive || !revealed) return true
      const skip = v === 'skip'
      if (!skip && !s.targets.includes(v)) return true
      const title = skip
        ? t('Pass tonight?', 'Bỏ lượt đêm nay?')
        : v === S.me
          ? t('Protect yourself?', 'Tự bảo vệ mình?')
          : t(...roles[actionRole(s)].action) + ' ' + esc(player(v)?.name) + '?'
      confirmAction(title, 'night', v, nightHint(actionRole(s), v))
      return true
    }
    if (a === 'advance' && v === 'night') {
      confirmAction(
        t('End night early?', 'Kết thúc đêm sớm?'),
        a,
        v,
        t('Anyone who hasn’t picked yet will miss their turn.', 'Ai chưa chọn sẽ mất lượt.'),
      )
      return true
    }
    if (a === 'confirm' && b.dataset.action === 'night') {
      // Conceal the card even if the network takes a while to acknowledge the pick.
      revealed = false
      render()
    }
    return false
  }

  function after(prev) {
    if (S.phase === 'night' && prev?.phase === 'night' && !prev.secret?.target && S.secret?.target) {
      const sleep = $('.nv-locked')
      sleep?.classList.add('nv-sealed')
      if (sleep && sleep.getBoundingClientRect().top < 0) window.scrollTo(0, 0)
    }
    if (
      S.phase === 'night' &&
      prev?.secret?.target &&
      me.alive &&
      !S.secret?.target &&
      prev.round === S.round
    )
      toast(t('Your target left. Choose again.', 'Mục tiêu đã rời phòng. Hãy chọn lại.'))
  }

  // Keep the casebook private in the app switcher.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && isManor() && modal === 'manorBook') closeModal()
  })
  return { minimum, settings, board, history, rules, act, after, tick, roleName, cover, lobbyCover }
})()
