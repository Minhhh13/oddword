import assert from 'node:assert/strict'
import { once } from 'node:events'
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
  return (hostname, path = '/') =>
    new Promise((resolve, reject) => {
      get(
        { hostname: '127.0.0.1', port: server.address().port, headers: { host: hostname }, path },
        (res) => {
          res.resume()
          resolve(res)
        },
      ).on('error', reject)
    })
}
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
  for (const [source, path, expected] of [
    [old, '/', '/'],
    [old, '/?room=ABC23&token=private', '/?room=ABC23'],
    [old, '/?room=https://example.org', '/'],
    [old, '/pass.html', '/pass.html'],
    ['www.' + host, '/index.html', '/'],
  ]) {
    const res = await visit(source, path)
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
