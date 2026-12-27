import { readFileSync, readdirSync } from 'node:fs'
import { randomInt } from 'node:crypto'
const dir = new URL('./data/', import.meta.url)
import { categories, pairsData as pairs, makeDeal } from './deck-core.js'
export { categories, normalize } from './deck-core.js'
for (const file of readdirSync(dir)
  .filter((s) => s.endsWith('.txt'))
  .sort()) {
  let cat
  for (const line of readFileSync(new URL(file, dir), 'utf8').trim().split(/\r?\n/)) {
    if (!line.trim()) continue
    if (line.startsWith('#')) {
      const name = line
        .slice(1)
        .split('|')
        .map((s) => s.trim())
      cat = { name, group: file.split('.')[0], id: categories.length, count: 0 }
      categories.push(cat)
    } else {
      const a = line.split('|').map((s) => s.trim())
      if (!cat || a.length !== 4 || !a.every(Boolean)) throw Error(line)
      pairs.push({ id: pairs.length, cat: cat.id, words: [a.slice(0, 2), a.slice(2)] })
      cat.count++
    }
  }
}
export const deal = (room) => makeDeal(room, randomInt)
