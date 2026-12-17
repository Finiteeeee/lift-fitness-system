import test from 'node:test'
import assert from 'node:assert/strict'
import { verifyInterviewConnection } from '../scripts/interview-connection.mjs'

test('public demo verification samples actual API bodies over time and detects a later tunnel outage', async () => {
  const good = () => new Response(JSON.stringify({ code: 200, data: Array(48).fill({}) }))
  const calls = [],
    delays = []
  await verifyInterviewConnection('https://example.test', {
    fetcher: async (url) => {
      calls.push(url)
      return good()
    },
    pause: async (ms) => {
      delays.push(ms)
    }
  })
  assert.equal(calls.length, 4)
  assert.ok(calls.every((url) => url === 'https://example.test/api/action/list'))
  assert.deepEqual(delays, [10000, 10000, 10000])
  let count = 0
  await assert.rejects(
    verifyInterviewConnection('https://example.test', {
      fetcher: async () => (++count === 1 ? good() : new Response('1033', { status: 530 })),
      pause: async () => {}
    }),
    /HTTP 530/
  )
  assert.equal(count, 2)
})

test('public demo verification rejects HTML, empty catalog and network failures', async () => {
  for (const fetcher of [
    async () => new Response('<html>error</html>'),
    async () => new Response(JSON.stringify({ code: 200, data: [] })),
    async () => {
      throw Error('network unavailable')
    }
  ]) {
    await assert.rejects(verifyInterviewConnection('https://example.test', { fetcher }))
  }
})
