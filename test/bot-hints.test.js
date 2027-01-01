import test from 'node:test'
import assert from 'node:assert/strict'
import { categories, normalize } from '../deck.js'
import { pairsData } from '../deck-core.js'
import { botClue, clueMatches, ghostGuess } from '../bot-hints.js'

function checkPair(clue, words = []) {
  assert.equal(clue.length, 2)
  for (const part of clue) {
    assert.ok(typeof part === 'string' && part.trim().length > 0 && part.length <= 90)
    for (const solution of words.flat()) {
      assert.ok(
        !(' ' + normalize(part) + ' ').includes(' ' + normalize(solution) + ' '),
        part + ' disclosed ' + solution,
      )
    }
  }
}

test('All printed hands have several bilingual clues without giving away either answer', () => {
  const covered = new Set()
  const direct = new Set()
  const phrases = new Set()
  for (const { cat, words } of pairsData)
    for (const word of words) {
      covered.add(cat)
      const state = { cat, secret: { word }, clues: [] }
      for (let i = 0; i < 4; i++) {
        if (i === 2) delete state.cat
        const pair = botClue(state)
        checkPair(pair, words)
        if (clueMatches(state, { text: pair[0] })) direct.add(word.join('|'))
        assert.ok(!state.clues.some((c) => c.text === pair[0] || c.translation === pair[1]))
        phrases.add(pair[0])
        state.clues.push({ text: pair[0], translation: pair[1] })
      }
    }
  assert.equal(covered.size, categories.length)
  assert.ok(direct.size > 1400)
  assert.ok(phrases.size > 580)
})

test('Specific clues recognize a seat’s own associations in either language, never general context', () => {
  const me = { secret: { word: ['Mango', 'Xoài'] } }
  assert.ok(clueMatches(me, { text: 'Large flat pit!' }))
  assert.ok(clueMatches(me, { text: '', translation: 'Hat to det' }))
  assert.ok(!clueMatches(me, { text: 'Market stall' }))
  assert.ok(!clueMatches(me, { text: 'Another fruit' }))
  assert.ok(!clueMatches({ secret: { word: null } }, { text: 'Large flat pit' }))
  assert.ok(!clueMatches(me, { kind: 'voice' }))
})

test('Ghost guesses use visible clues and visible category only, including translated clues', () => {
  const hidden = {
    get words() {
      throw Error('Not a public deal')
    },
    get secret() {
      throw Error('No private information needed')
    },
    get players() {
      throw Error('No roster needed')
    },
    get options() {
      throw Error('Do not read hidden category settings')
    },
  }
  const infer = (clues, cat) =>
    ghostGuess(Object.create(hidden, { clues: { value: clues }, cat: { value: cat } }))
  assert.equal(infer([{ text: 'Large flat pit' }, { text: 'Yellow flesh' }]), 'Mango')
  assert.equal(infer([{ translation: 'Hạt to dẹt' }]), 'Mango')
  const wild = categories.find((c) => c.name[0] === 'Wild mammals').id
  assert.equal(infer([{ text: 'Big cat' }, { text: 'Stripes' }], wild), 'Tiger')
  assert.equal(infer([{ text: 'Ngà' }, { text: 'Vòi' }], wild), 'Elephant')
  const fallback = infer([{ kind: 'voice', text: '' }], wild)
  assert.ok(pairsData.some((p) => p.cat === wild && p.words.some((w) => w[0] === fallback)))
  assert.ok(infer([]).length > 0)
})

test('Ghost can bluff when categories are hidden, and long games still have usable clues', () => {
  const secret = { role: 'blank', word: null }
  checkPair(botClue({ secret, clues: [] }))
  const clues = [{ text: 'Large flat pit' }]
  const bluff = botClue({ secret, clues })
  assert.notEqual(bluff[0], clues[0].text)
  checkPair(bluff, [['Mango', 'Xoài']])
  const pair = pairsData[0]
  const state = { cat: pair.cat, secret: { word: pair.words[0] }, clues }
  for (let i = 0; i < 45; i++) {
    const clue = botClue(state)
    checkPair(clue, pair.words)
    clues.push({ text: clue[0], translation: clue[1] })
  }
})

test('Ghost bluffing avoids every printed answer in its visible category', () => {
  for (const c of categories) {
    const words = pairsData.filter((p) => p.cat === c.id).flatMap((p) => p.words)
    const state = { cat: c.id, secret: { word: null }, clues: [] }
    for (let i = 0; i < 4; i++) {
      const clue = botClue(state)
      checkPair(clue, words)
      state.clues.push({ text: clue[0], translation: clue[1] })
    }
  }
})
