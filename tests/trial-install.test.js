import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const installer = readFileSync(new URL('../scripts/install-lift-trial.sh', import.meta.url), 'utf8')

test('trial installer seeds legacy actions before Flyway and verifies the full catalog', () => {
  const initial = installer.indexOf('< V1__original_tables.sql')
  const seed = installer.indexOf('< seed-actions.sql')
  const start = installer.indexOf('systemctl enable --now lift-trial')
  assert.ok(initial >= 0 && initial < seed && seed < start)
  assert.match(installer, /FLYWAY_BASELINE_ON_MIGRATE=true/)
  assert.match(installer, /len\(r\["data"\]\) == 48/)
})

test('trial installer uses an isolated database and a local-only backend', () => {
  assert.match(installer, /SHOW DATABASES LIKE 'lift_trial'/)
  assert.match(installer, /GRANT ALL PRIVILEGES ON lift_trial\.\* TO 'lift_trial'@'127\.0\.0\.1'/)
  assert.match(installer, /SERVER_ADDRESS=127\.0\.0\.1/)
  assert.match(installer, /\nUser=lift-trial/)
  assert.match(installer, /install -m 600 \/dev\/null \/etc\/lift-trial\.env/)
})
