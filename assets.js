import { readFileSync } from 'node:fs'
const icons = new Set([...readFileSync('icons.txt', 'utf8').trim().split(/\s+/)])
let sprite = '<svg xmlns="http://www.w3.org/2000/svg">'
for (const name of icons) {
  const { default: shapes } = await import('./node_modules/lucide/dist/esm/icons/' + name + '.mjs')
  sprite +=
    '<symbol id="' +
    name +
    '" viewBox="0 0 24 24">' +
    shapes
      .map(
        ([tag, attrs]) =>
          '<' +
          tag +
          ' ' +
          Object.entries(attrs)
            .map(([a, b]) => a + '="' + b + '"')
            .join(' ') +
          '/>',
      )
      .join('') +
    '</symbol>'
}
sprite += '</svg>'
export { sprite }
