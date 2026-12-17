import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('the WeChat avatar is a square PNG with enough resolution for cropping', () => {
  const png = readFileSync(new URL('../assets/brand/lift-wechat-avatar-v5.png', import.meta.url))
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(png.toString('ascii', 12, 16), 'IHDR')
  const width = png.readUInt32BE(16)
  assert.equal(width, png.readUInt32BE(20))
  assert.equal(width, 1024)
})
