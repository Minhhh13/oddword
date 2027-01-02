import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { get } from 'node:http'
import { test } from 'node:test'
import express from 'express'
import { domainRoutes, primary } from '../domain.js'

const old = 'oddword-party.onrender.com'
const host = new URL(primary).hostname

async function site(t, verify) {
  const app = express()
  domainRoutes(app, verify)
  app.use((req, res) => res.send('game'))
  const server = app.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  return (hostname, path = '/', method = 'GET') =>
    new Promise((resolve, reject) => {
      get(
        {
          hostname: '127.0.0.1',
          port: server.address().port,
          headers: { host: hostname },
          path,
          method,
        },
        (res) => {
          let body = ''
          res.setEncoding('utf8')
          res.on('data', (chunk) => (body += chunk))
          res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body }))
          res.on('error', reject)
        },
      ).on('error', reject)
    })
}

test('www keeps paths and query strings on the fixed HTTPS origin without a readiness probe', async (t) => {
  let probes = 0
  const visit = await site(t, () => probes++)
  for (const method of ['GET', 'HEAD']) {
    for (const path of [
      '/',
      '/index.html',
      '/?room=ABC23',
      '/pass.html',
      '/healthz',
      '/oddword/?room=ABC23&name=An%20B&name=Duy',
      '/another/path?next=https%3A%2F%2Fexample.org',
      '//example.org/path',
    ]) {
      const res = await visit('WWW.' + host + ':443', path, method)
      assert.equal(res.statusCode, 308)
      assert.equal(res.headers.location, primary + path)
      assert.equal(new URL(res.headers.location).origin, primary)
      if (method === 'HEAD') assert.equal(res.body, '')
    }
  }
  assert.equal((await visit(host, '/healthz')).body, 'ok')
  assert.equal(probes, 0)
})

test('the portal and game have separate entry points while room invitations open Oddword', async (t) => {
  const visit = await site(t)
  const portal = readFileSync('public/portal.html', 'utf8')
  const game = readFileSync('public/index.html', 'utf8')
  assert.notEqual(portal, game)
  for (const path of ['/', '/index.html', '/?lang=vi']) {
    assert.equal((await visit(host, path)).body, portal, path)
  }
  for (const path of ['/oddword', '/oddword?scan=1', '/?room=ABC23', '/index.html?room=abc23']) {
    const res = await visit(host, path)
    assert.equal(res.statusCode, 200, path)
    assert.equal(res.body, game, path)
  }
  const slash = await visit(host, '/oddword/?room=ABC23&scan=1')
  assert.equal(slash.statusCode, 308)
  assert.equal(slash.headers.location, '/oddword?room=ABC23&scan=1')
})

test('rooms load the vector party logo or a full-size game illustration', async (t) => {
  const visit = await site(t)
  const hub = await visit(host, '/?create=1')
  assert.match(hub.body, /class="spyOrbit"><img src="\/party\/logo\.svg"/)
  assert.match(readFileSync('public/party/logo.svg', 'utf8'), /<svg[^>]+viewBox=/)
  for (const game of ['midnight-manor', 'werewolf', 'double-trouble', 'starfall-crew']) {
    const { body } = await visit(host, '/' + game)
    assert.ok(body.includes('class="spyOrbit"><img src="/party/' + game + '.webp"'), game)
    assert.ok(body.includes('rel="icon" href="/worlds/' + game + '.png"'), game)
  }
})

test('legacy links follow the same HTTPS deployment and preserve rooms and pass-and-play', async (t) => {
  let checks = 0
  const visit = await site(t, async (url, opts) => {
    checks++
    assert.equal(url, primary + '/healthz')
    assert.equal(opts.redirect, 'error')
    const res = await visit(host, '/healthz')
    return new Response(null, { headers: res.headers })
  })
  assert.equal((await visit(host)).statusCode, 200)
  assert.equal((await visit('localhost')).statusCode, 200)
  assert.equal((await visit(old, '/move.html')).statusCode, 200)
  assert.equal(checks, 0)
  for (const [path, expected] of [
    ['/', '/'],
    ['/?room=ABC23&token=private', '/?room=ABC23'],
    ['/?room=https://example.org', '/'],
    ['/oddword', '/oddword'],
    ['/pass.html', '/pass.html'],
  ]) {
    const res = await visit(old, path)
    assert.equal(res.statusCode, 302)
    assert.equal(res.headers.location, primary + expected)
    assert.match(res.headers['cache-control'], /no-store/)
  }
  assert.equal(checks, 1)
})
test('the old URL stays playable during DNS, HTTPS and service failures', async (t) => {
  for (const check of [
    async () => {
      throw new Error('DNS failure')
    },
    async () => new Response(null, { status: 503 }),
    async () => new Response(null, { headers: { 'X-Oddword-Instance': 'wrong' } }),
  ]) {
    const visit = await site(t, check)
    assert.equal((await visit(old, '/?room=ABC23')).statusCode, 200)
    assert.equal((await visit(old, '/pass.html')).statusCode, 200)
  }
})
