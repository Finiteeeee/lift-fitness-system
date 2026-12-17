import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepareInterviewPreview } from '../scripts/interview-preview-package.mjs'

test('preview snapshots use fresh project paths, retain current compiled bytes and reject an old host', () => {
  const root = mkdtempSync(join(tmpdir(), 'lift-preview-'))
  try {
    const source = join(root, 'build'),
      output = join(root, 'snapshots')
    mkdirSync(join(source, 'utils'), { recursive: true })
    writeFileSync(join(source, 'app.json'), '{}')
    writeFileSync(join(source, 'project.config.json'), '{"appid":"fixture","projectname":"Lift"}')
    writeFileSync(join(source, 'project.private.config.json'), '{"old-cache":"excluded"}')
    const requestPath = join(source, 'utils', 'request.js')
    writeFileSync(requestPath, 'https://current.example 演示接口 v1')
    const first = prepareInterviewPreview(source, output, 'https://current.example')
    const same = prepareInterviewPreview(source, output, 'https://current.example')
    assert.notEqual(first.project, same.project)
    assert.equal(first.fingerprint, same.fingerprint)
    assert.equal(existsSync(join(first.project, 'project.private.config.json')), false)
    writeFileSync(requestPath, 'https://current.example 演示接口 v2')
    const next = prepareInterviewPreview(source, output, 'https://current.example')
    assert.notEqual(first.fingerprint, next.fingerprint)
    assert.equal(
      readFileSync(join(first.project, 'utils', 'request.js'), 'utf8'),
      'https://current.example 演示接口 v1'
    )
    assert.equal(
      readFileSync(join(next.project, 'utils', 'request.js'), 'utf8'),
      'https://current.example 演示接口 v2'
    )
    const config = JSON.parse(readFileSync(join(next.project, 'project.config.json'), 'utf8'))
    assert.equal(config.appid, 'fixture')
    assert.ok(config.projectname.includes(next.fingerprint))
    assert.throws(
      () => prepareInterviewPreview(source, output, 'https://old.example'),
      /缺少当前演示域名/
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
