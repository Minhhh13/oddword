import { build } from 'esbuild'
import { readFileSync as read, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { sprite } from '../assets.js'
import { categories } from '../deck.js'
import { pairsData } from '../deck-core.js'
const text = (path) => read(path, 'utf8')
const inline = (path, type) => 'data:' + type + ';base64,' + read(path).toString('base64')
const logo = inline('public/mark.svg', 'image/svg+xml')
const nightScene = text('public/index.html').match(
  /<div class="nightScene"[\s\S]*?(?=<div id="shell">)/,
)[0]
const css = ['style', 'themes', 'motion', 'city', 'waitgame', 'meeting', 'portraits', 'skins/odd']
  .map((name) => text('public/' + name + '.css'))
  .join('\n')
  .replace(/url\((['"]?)\/([a-z0-9.-]+)\1\)/gi, (_, quote, file) => {
    if (file.endsWith('.webp')) return 'url(' + inline('public/' + file, 'image/webp') + ')'
    const path =
      file === 'lilita.woff2'
        ? '@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2'
        : '@fontsource-variable/' + (file.startsWith('nunito') ? 'nunito' : 'baloo-2') + '/files/' + file
    return 'url(' + inline('node_modules/' + path, 'font/woff2') + ')'
  })
// The online entry screen only loads this decoder when a player chooses to scan.
await build({
  entryPoints: ['jsqr'],
  bundle: true,
  format: 'esm',
  minify: true,
  outfile: 'public/qr-decoder.js',
  banner: {
    js:
      '/*! jsQR by Cosmo Wolfe, Jefff Nelson and contributors\n' +
      text('node_modules/jsqr/LICENSE') +
      '\n*/',
  },
})
// Embed a separate deck for local play. Live room assignments stay on the server.
const engine = await build({
  stdin: {
    contents: `
 import {Room} from './game.js'
 import {pairsData,categories} from './deck-core.js'
 categories.push(...${JSON.stringify(categories)})
 pairsData.push(...${JSON.stringify(pairsData)})
 window.passPlay={room:new Room('LOCAL'),categories,logo:${JSON.stringify(logo)}}
 `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  minify: true,
  write: false,
  plugins: [
    {
      name: 'local-deck',
      setup(b) {
        b.onResolve({ filter: /^(node:crypto|\.\/deck\.js)$/ }, (args) => ({
          path: args.path,
          namespace: 'offline',
        }))
        b.onLoad({ filter: /.*/, namespace: 'offline' }, (args) => ({
          resolveDir: process.cwd(),
          contents:
            args.path === 'node:crypto'
              ? 'let seq=0; export const randomInt=n=>Math.floor(Math.random()*n), randomUUID=()=>String(++seq)'
              : "import {makeDeal} from './deck-core.js'; import {randomInt} from 'node:crypto'; export {categories,normalize} from './deck-core.js'; export const deal=r=>makeDeal(r,randomInt)",
        }))
      },
    },
  ],
})
// Serve the same pinned renderer locally and inside the standalone pass-and-play page.
const morphdom = text('node_modules/morphdom/dist/morphdom-umd.min.js')
const license = text('node_modules/morphdom/LICENSE')
writeFileSync('public/morphdom.js', '/*!\n' + license + '\n*/\n' + morphdom)
const code = [
  morphdom,
  engine.outputFiles[0].text,
  text('public/portraits.js'),
  text('scripts/local.js'),
  text('public/extras.js'),
  text('public/waitgame.js'),
  text('public/meeting.js'),
  text('public/app.js'),
]
  .join('\n;\n')
  .replace(/<\/script/gi, '<\\/script')
const hash = createHash('sha256').update(code).digest('base64')
const licenses = [
  '@fontsource-variable/nunito',
  '@fontsource-variable/baloo-2',
  '@fontsource/lilita-one',
  'lucide',
  'morphdom',
]
  .map((d) => text('node_modules/' + d + '/LICENSE'))
  .join('\n')
writeFileSync(
  'public/pass.html',
  `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="script-hash" content="${hash}">
<title>Oddword • Pass &amp; play</title><link rel="icon" href="${logo}"><style>${css}</style></head>
<body>${sprite.replaceAll('<symbol id="', '<symbol id="icon-').replace('<svg ', '<svg style="position:absolute;width:0;height:0" ')}
${nightScene}<div id="shell"><header></header><main></main></div><dialog></dialog><div id="toast" role="status"></div>
<script>${code}</script><!--\n${licenses.replaceAll('--', '—')}\n--></body></html>`,
)
