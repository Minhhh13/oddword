export const categories = []
const pairs = []
export const normalize = (s) =>
  s
    .normalize('NFD')
    .toLowerCase()
    .replaceAll('đ', 'd')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/ +/g, ' ')
    .trim()
export const pairsData = pairs
export function makeDeal(room, randomInt) {
  const selected = new Set(room.options.cats)
  const pool = selected.size ? pairs.filter((p) => selected.has(p.cat)) : pairs
  let available = pool.filter((p) => !room.used.has(p.id))
  if (!available.length) {
    for (const p of pool) room.used.delete(p.id)
    available = pool
  }
  const pair = available[randomInt(available.length)]
  room.used.add(pair.id)
  const i = randomInt(2)
  return { cat: pair.cat, common: pair.words[i], odd: pair.words[1 - i] }
}
