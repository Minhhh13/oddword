import { normalize, pairsData } from './deck-core.js'

// Index aliases by the English label. Accent folding alone can turn unrelated
// Vietnamese words into the same key, e.g. “bò” and “bơ”.
const aliases = {
  pineapple: ['thơm', 'khóm'],
  'passion fruit': ['chanh leo'],
  'green mango': ['xoài'],
  'wax apple': ['trái mận', 'mận'],
  kumquat: ['tắc', 'hạnh'],
  sapodilla: ['sa pô chê'],
  'sugar apple': ['mãng cầu ta'],
  tangerine: ['mandarin', 'mandarin orange'],
  cucumber: ['dưa leo'],
  pumpkin: ['bí ngô'],
  broccoli: ['súp lơ xanh'],
  cauliflower: ['bông cải trắng'],
  spinach: ['rau chân vịt', 'rau bina'],
  zucchini: ['courgette'],
  eggplant: ['aubergine'],
  cilantro: ['coriander', 'rau mùi', 'ngò rí'],
  scallion: ['spring onion', 'green onion'],
  'soy sauce': ['xì dầu'],
  'chili sauce': ['tương ớt cay'],
  mayonnaise: ['mayo'],
  corn: ['maize', 'bắp', 'ngô'],
  peanut: ['groundnut', 'đậu phộng', 'lạc'],
  soybeans: ['soya beans', 'đậu nành', 'đậu tương'],
  yogurt: ['yoghurt', 'da ua', 'yaourt'],
  omelet: ['omelette', 'trứng chiên', 'trứng rán'],
  balut: ['hột vịt lộn', 'trứng vịt lộn'],
  pork: ['thịt heo', 'heo', 'lợn'],
  beef: ['bò'],
  chicken: ['gà'],
  duck: ['vịt'],
  shrimp: ['prawn', 'prawns'],
  clam: ['nghêu', 'ngao'],
  'hue beef noodles': ['bún bò'],
  'crab noodle soup': ['bún riêu'],
  'tofu noodles with shrimp paste': ['bún đậu'],
  'instant noodles': ['mì gói', 'mì tôm'],
  'seafood fried rice': ['cơm rang hải sản'],
  'yangzhou fried rice': ['cơm rang dương châu'],
  hamburger: ['burger', 'bánh mì kẹp thịt'],
  'french fries': ['fries', 'khoai tây chiên'],
  'potato chips': ['crisps'],
  popcorn: ['bắp rang bơ', 'bắp rang'],
  doughnut: ['donut'],
  'ice cream': ['kem', 'cà rem'],
  flan: ['bánh flan', 'caramen'],
  cola: ['coke', 'coca cola'],
  'still water': ['nước suối không ga', 'nước thường'],
  'milk tea': ['boba tea', 'bubble tea', 'boba'],
  'sparkling water': ['soda water', 'carbonated water'],
  'iced milk coffee': ['cà phê đá sữa', 'iced coffee with milk'],
  'pearl milk tea': ['boba', 'boba tea', 'bubble tea', 'trà sữa'],
  fridge: ['refrigerator'],
  fork: ['dĩa', 'nĩa'],
  bowl: ['chén'],
  plate: ['dĩa'],
  takeout: ['takeaway'],
  reservation: ['booking'],
  appetizer: ['starter'],
  sofa: ['couch', 'settee', 'ghế sô pha'],
  wardrobe: ['closet'],
  bookcase: ['bookshelf'],
  blanket: ['mền'],
  'trash can': ['bin', 'rubbish bin', 'garbage can', 'trash bin'],
  flashlight: ['torch'],
  umbrella: ['dù', 'ô'],
  wrench: ['spanner'],
  sweater: ['jumper', 'pullover'],
  sneakers: ['trainers'],
  eyeglasses: ['glasses', 'spectacles', 'mắt kính'],
  backpack: ['rucksack'],
  teacher: ['thầy giáo', 'cô giáo', 'thầy cô'],
  eraser: ['rubber', 'cục gôm', 'cục tẩy'],
  résumé: ['cv', 'curriculum vitae'],
  colleague: ['coworker'],
  doctor: ['physician'],
  nurse: ['y tá'],
  lawyer: ['attorney'],
  'police officer': ['cop', 'policeman', 'công an'],
  programmer: ['coder', 'developer'],
  smartphone: ['phone', 'mobile phone', 'cellphone', 'mobile', 'điện thoại', 'điện thoại di động'],
  laptop: ['notebook computer'],
  'desktop computer': ['desktop', 'pc', 'máy tính bàn'],
  television: ['tv', 'ti vi'],
  microphone: ['mic', 'micro'],
  soccer: ['football', 'association football', 'đá banh', 'bóng đá'],
  goalkeeper: ['keeper', 'goalie'],
  photograph: ['photo', 'picture', 'hình chụp'],
  'action movie': ['action film'],
  'adventure movie': ['adventure film'],
  'film director': ['director', 'đạo diễn'],
  'tv series': ['tv show', 'series'],
  happiness: ['joy', 'happy', 'vui vẻ', 'niềm vui'],
  sadness: ['sad', 'sorrow', 'buồn'],
  anger: ['angry', 'rage', 'giận'],
  fear: ['scared', 'afraid', 'sợ'],
  brave: ['courageous', 'can đảm'],
  clever: ['smart', 'intelligent', 'thông minh'],
  funny: ['humorous', 'hài hước'],
  mother: ['mom', 'mum', 'mama', 'mommy', 'má', 'mẹ'],
  father: ['dad', 'daddy', 'papa', 'ba', 'cha'],
  grandmother: ['grandma', 'bà ngoại', 'bà nội'],
  grandfather: ['grandpa', 'ông nội', 'ông ngoại'],
  'lunar new year': ['tết', 'tết âm lịch', 'tết ta'],
  "new year's day": ['tết tây'],
  ghost: ['spirit', 'ma', 'bóng ma'],
  zombie: ['xác sống', 'thây ma'],
  tiger: ['cọp', 'hùm'],
  hippo: ['hippopotamus'],
  rhino: ['rhinoceros'],
  orca: ['killer whale'],
  dog: ['doggy', 'doggie', 'canine', 'cún'],
  cat: ['kitty', 'feline', 'miu'],
  pig: ['heo', 'lợn'],
  rabbit: ['bunny'],
  downpour: ['heavy rain', 'mưa lớn', 'mưa to'],
  autumn: ['fall'],
  summit: ['peak'],
  usa: ['us', 'america', 'united states', 'united states of america', 'hoa kỳ', 'nước mỹ'],
  'south korea': ['korea', 'nam hàn'],
  'ho chi minh city': ['hcmc', 'hcm', 'tp hcm', 'sài gòn', 'ho chi minh'],
  'hoan kiem lake': ['hồ gươm'],
  'shopping mall': ['mall', 'shopping centre', 'shopping center'],
  pharmacy: ['drugstore', 'chemist', 'tiệm thuốc'],
  zoo: ['vườn thú', 'thảo cầm viên'],
  cinema: ['movie theater', 'movie theatre', 'rạp phim'],
  vacation: ['holiday'],
  bicycle: ['bike', 'cycle'],
  motorcycle: ['motorbike', 'xe mô tô', 'mô tô'],
  car: ['auto', 'automobile', 'xe hơi', 'xe ô tô'],
  taxi: ['cab', 'taxicab'],
  truck: ['lorry'],
  sidewalk: ['pavement', 'lề đường'],
  airplane: ['plane', 'aeroplane', 'phi cơ'],
  helicopter: ['chopper', 'máy bay trực thăng'],
  subway: ['metro', 'underground'],
  train: ['tàu lửa', 'tàu hỏa'],
  astronaut: ['cosmonaut', 'phi hành gia'],
  stomach: ['bao tử'],
  gray: ['grey', 'ghi', 'xám'],
  noon: ['midday', 'trưa'],
}

const compact = (text) => normalize(text).replaceAll(' ', '')

// Adjacent key swaps count as a single typo, just like a missing or extra letter.
function distance(a, b) {
  let previous
  let row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && b[j - 1] === a[i - 2])
        next[j] = Math.min(next[j], previous[j - 2] + 1)
    }
    previous = row
    row = next
  }
  return row.at(-1)
}

function plural(word) {
  if (/[^aeiou]y$/.test(word)) return word.slice(0, -1) + 'ies'
  if (/(?:s|x|z|ch|sh|mango|potato|tomato)$/.test(word)) return word + 'es'
  return word + 's'
}

function forms([en, vi]) {
  const english = compact(en)
  return new Set([
    english,
    compact(vi),
    plural(english),
    ...(aliases[en.toLowerCase()] || []).map(compact),
  ])
}

const broad = new Set(
  'black white green yellow brown orange fresh spicy sweet sauce fruit juice cream sugar grilled roasted fried boiled chicken noodle noodles water flower paper dried golden small large south north street market'.split(
    ' ',
  ),
)

function distinctive(guess, labels) {
  if (guess.length < 5 || broad.has(guess)) return false
  return labels.some((label) => {
    const parts = normalize(label).split(' ')
    if (parts.length < 2 || guess.length < compact(label).length * 0.5) return false
    // Accept one omitted modifier, as in “mango” for “green mango”.
    return parts.slice(1).join('') === guess || parts.slice(0, -1).join('') === guess
  })
}

let deckWords
function quality(guess, labels) {
  // Build lazily so the offline deck is also available. Keep other words from
  // the deck (e.g. “boat” for “goat” or “coat” from “coat rack”) out of typo matching.
  if (!deckWords) {
    deckWords = new Set()
    for (const { words } of pairsData) {
      for (const label of words.flat()) {
        const tokens = normalize(label).split(' ')
        deckWords.add(tokens.join(''))
        for (const token of tokens) deckWords.add(token)
      }
    }
  }
  if (deckWords.has(guess)) return 0
  let best = 0
  for (const label of labels) {
    const target = compact(label)
    const limit = target.length >= 13 ? 3 : target.length >= 8 ? 2 : target.length >= 4 ? 1 : 0
    if (Math.abs(guess.length - target.length) > limit || guess.length < 4) continue
    const edits = distance(guess, target)
    if (edits <= limit) best = Math.max(best, 1 - edits / target.length)
  }
  return best
}

export function matchesGhostGuess(guess, { common, odd }) {
  const text = normalize(guess)
  if (!text) return false
  const target = forms(common)
  const spy = forms(odd)
  const answer = compact(text)
  // Literal labels take precedence over all aliases, even for very similar pairs.
  if (odd.some((w) => compact(w) === answer)) return false
  if (common.some((w) => compact(w) === answer)) return true
  const bare = compact(text.replace(/^(?:(?:a|an|the|mot|cai|con|chiec|qua|trai) )+/, ''))
  if (!bare || spy.has(answer) || spy.has(bare) || plural(bare) === compact(odd[0])) return false
  if (target.has(answer) || target.has(bare) || plural(bare) === compact(common[0])) return true
  // The shared part of two phrases cannot tell us which word they meant.
  if (odd.some((word) => compact(word).includes(bare))) return false
  if (distinctive(bare, common)) return true
  if (distinctive(bare, odd)) return false
  const score = quality(bare, common)
  return score > 0 && score > quality(bare, odd)
}
