import test from 'node:test'
import assert from 'node:assert/strict'
import '../deck.js'
import { pairsData } from '../deck-core.js'
import { matchesGhostGuess } from '../ghost.js'

function checkGuesses(common, odd, accepted, rejected) {
  for (const guess of accepted)
    assert.ok(matchesGhostGuess(guess, { common, odd }), `Expected “${guess}” to count for ${common}`)
  for (const guess of [...rejected, ...odd])
    assert.ok(!matchesGhostGuess(guess, { common, odd }), `Expected “${guess}” to fail for ${common}`)
}

test('Both translations of every actual deal win, neither spy label does, in either orientation', () => {
  assert.ok(pairsData.length > 2000)
  for (const {
    words: [a, b],
  } of pairsData) {
    checkGuesses(a, b, a, [])
    checkGuesses(b, a, b, [])
  }
})

test('Ghost guesses accept accents, classifiers, articles, plurals and token boundaries', () => {
  checkGuesses(
    ['Mango', 'Xoài'],
    ['Papaya', 'Đu đủ'],
    ['xoai', 'trái xoài', 'một quả xoài', 'the mango', 'mangoes', 'MANGO!!'],
    ['trái đu đủ', 'the papaya', 'fruit', 'm', 'mango or papaya', '...', ''],
  )
  checkGuesses(
    ['Red bean', 'Đậu đỏ'],
    ['Green bean', 'Đậu xanh'],
    ['RED BEANS', 'redbean', 'đậu-đỏ', 'daudo'],
    ['green beans', 'dau xanh', 'beans', 'bean', 'red'],
  )
  checkGuesses(['Grapes', 'Nho'], ['Blueberry', 'Việt quất'], ['grape'], ['blueberries'])
})

test('Ghost guesses allow close spellings and adjacent key swaps', () => {
  checkGuesses(
    ['Apple', 'Táo'],
    ['Pear', 'Lê'],
    ['appel', 'aple', 'applle', 'applo'],
    ['app', 'pineapple', 'pear', 'pear apple'],
  )
  checkGuesses(
    ['Watermelon', 'Dưa hấu'],
    ['Cantaloupe', 'Dưa lưới'],
    ['watermelno', 'watermelln', 'dua hao'],
    ['dua', 'water', 'cantalop'],
  )
  checkGuesses(
    ['Ice cream', 'Kem lạnh'],
    ['Frozen yogurt', 'Sữa chua đông lạnh'],
    ['ice creme', 'kem lan', 'kem'],
    ['ice', 'cream'],
  )
})

test('Everyday English, regional Vietnamese and place name alternatives count', () => {
  checkGuesses(
    ['Pineapple', 'Dứa'],
    ['Passion fruit', 'Chanh dây'],
    ['thơm', 'khom', 'quả thơm'],
    ['chanh leo'],
  )
  checkGuesses(
    ['Soccer', 'Bóng đá'],
    ['Futsal', 'Bóng đá trong nhà'],
    ['football', 'da banh'],
    ['basketball'],
  )
  checkGuesses(
    ['Ho Chi Minh City', 'Thành phố Hồ Chí Minh'],
    ['Hanoi', 'Hà Nội'],
    ['Sài Gòn', 'tp.HCM', 'HCMC'],
    ['Hà Nội'],
  )
  checkGuesses(['Sofa', 'Ghế sofa'], ['Armchair', 'Ghế bành'], ['couch', 'ghế sô pha'], ['chair'])
  checkGuesses(['Car', 'Ô tô'], ['Truck', 'Xe tải'], ['automobile', 'xe hơi'], ['lorry', 'xe tai'])
})

test('Only distinctive shortened phrases count, shared parts do not', () => {
  checkGuesses(['Green mango', 'Xoài xanh'], ['June plum', 'Cóc'], ['mango'], ['green'])
  checkGuesses(['Dragon fruit', 'Thanh long'], ['Prickly pear', 'Quả xương rồng'], ['dragon'], ['fruit'])
  checkGuesses(
    ['Red apple', 'Táo đỏ'],
    ['Green apple', 'Táo xanh'],
    ['red aple'],
    ['apple', 'táo', 'green aple'],
  )
  checkGuesses(
    ['Black coffee', 'Cà phê đen'],
    ['Milk coffee', 'Cà phê sữa'],
    ['black coffe'],
    ['coffee', 'ca phe', 'milk'],
  )
  checkGuesses(['Beef pho', 'Phở bò'], ['Chicken pho', 'Phở gà'], ['phobo'], ['pho', 'pho ga'])
})

test('Unrelated short words, deck words, ambiguous typos and wrong-side aliases cannot win', () => {
  checkGuesses(
    ['Cat', 'Mèo'],
    ['Dog', 'Chó'],
    ['kitty', 'cats', 'con mèo'],
    ['bat', 'car', 'cún', 'canine', 'dogs'],
  )
  checkGuesses(['Goat', 'Dê'], ['Sheep', 'Cừu'], ['goats'], ['boat', 'coat', 'deer'])
  checkGuesses(['Coffee', 'Cà phê'], ['Toffee', 'Kẹo bơ'], ['cofee'], ['tofee', 'boffee'])
})
