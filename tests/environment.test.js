import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('后端配置从环境读取数据库密码与 JWT 密钥', () => {
  const config = readFileSync('src/main/resources/application.yml', 'utf8')
  assert.ok(config.includes('password: ${DB_PASSWORD}'))
  assert.ok(config.includes('jwt-secret: ${JWT_SECRET}'))
})
