// Stable portrait IDs are shared by the hub, every room and pass-and-play.
const portraitSets = [
  ['Classic', 'Cổ điển'],
  ['Games', 'Trò chơi'],
  ['Party', 'Vui nhộn'],
]
const portraits = [
  ['Fedora', 'Mũ phớt'],
  ['Beanie', 'Mũ len'],
  ['Red cap', 'Mũ đỏ'],
  ['Cat', 'Mèo'],
  ['Monocle', 'Kính một mắt'],
  ['Rabbit', 'Thỏ'],
  ['Ninja', 'Ninja'],
  ['Frog', 'Ếch'],
  ['Pumpkin', 'Bí ngô'],
  ['Headphones', 'Tai nghe'],
  ['Witch', 'Phù thủy'],
  ['Pilot', 'Phi công'],
  ['Ghost', 'Bóng ma'],
  ['Jester', 'Hề'],
  ['Detective', 'Thám tử'],
  ['King', 'Vua'],
  ['Wolf', 'Sói'],
  ['Red hood', 'Khăn choàng đỏ'],
  ['Forest spirit', 'Thần rừng'],
  ['Fortune teller', 'Thầy bói'],
  ['Vampire', 'Ma cà rồng'],
  ['Countess', 'Nữ bá tước'],
  ['Butler', 'Quản gia'],
  ['Chef', 'Đầu bếp'],
  ['Astronaut', 'Phi hành gia'],
  ['Alien', 'Người ngoài hành tinh'],
  ['Robot', 'Rô bốt'],
  ['Captain', 'Thuyền trưởng'],
  ['Rose', 'Hồng'],
  ['Gold', 'Vàng'],
  ['Lightning', 'Tia chớp'],
  ['Disguise', 'Cải trang'],
  ['Red panda', 'Gấu trúc đỏ'],
  ['Shark', 'Cá mập'],
  ['Axolotl', 'Kỳ giông'],
  ['Panda', 'Gấu trúc'],
  ['Conical hat', 'Nón lá'],
  ['Pineapple', 'Dứa'],
  ['Boba', 'Trà sữa'],
  ['Phở', 'Phở'],
  ['Strawberry', 'Dâu tây'],
  ['Avocado', 'Bơ'],
  ['Fried egg', 'Trứng ốp la'],
  ['Banana', 'Chuối'],
  ['Dragon', 'Rồng'],
  ['Puppy', 'Cún con'],
  ['Crab', 'Cua'],
  ['Sleepy', 'Ngái ngủ'],
]
function portraitSprite(id) {
  const n = Number.isInteger(id) && portraits[id] ? id : 0
  return {
    sheet: Math.floor(n / 16),
    position: ((n % 4) * 100) / 3 + '% ' + (Math.floor((n % 16) / 4) * 100) / 3 + '%',
  }
}
function portraitPicker(container, value, onSet) {
  const tabs = document.createElement('div')
  tabs.className = 'portraitSets'
  tabs.setAttribute('role', 'group')
  tabs.setAttribute('aria-label', t('Avatar collections', 'Bộ ảnh đại diện'))
  container.before(tabs)
  const activate = (set) => {
    for (const [i, b] of Array.from(tabs.children).entries())
      b.setAttribute('aria-pressed', String(i === set))
    container.replaceChildren()
    onSet(Array.from({ length: 16 }, (_, i) => set * 16 + i))
  }
  for (const [i, name] of portraitSets.entries()) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = t(...name)
    b.dataset.collection = i
    b.onclick = () => activate(i)
    tabs.append(b)
  }
  activate(portraitSprite(Number(value)).sheet)
}
