import { readdirSync, readFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'

// A new project path prevents an already-open IDE from packaging stale watched files.
export function prepareInterviewPreview(source, output, publicUrl) {
  const files = []
  function collect(directory, relative = '') {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name)
    )) {
      const name = join(relative, entry.name)
      if (entry.isDirectory()) collect(join(directory, entry.name), name)
      else if (entry.isFile() && entry.name !== 'project.private.config.json')
        files.push({ name, bytes: readFileSync(join(directory, entry.name)) })
      else if (entry.isSymbolicLink()) throw Error('预览产物不允许符号链接')
    }
  }
  collect(resolve(source))
  const request = files
    .find((file) => file.name === join('utils', 'request.js'))
    ?.bytes.toString('utf8')
  if (!request?.includes(publicUrl) || !request.includes('演示接口'))
    throw Error('微信产物缺少当前演示域名或诊断标记，请重新执行演示构建')
  if (!files.some((file) => file.name === 'app.json')) throw Error('缺少微信app.json')
  const hash = createHash('sha256')
  for (const file of files) hash.update(file.name).update('\0').update(file.bytes).update('\0')
  const fingerprint = hash.digest('hex').slice(0, 12)
  mkdirSync(output, { recursive: true })
  const project = mkdtempSync(join(resolve(output), 'weixin-package-' + fingerprint + '-'))
  for (const file of files) {
    const target = join(project, file.name)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, file.bytes)
  }
  const configPath = join(project, 'project.config.json')
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  config.projectname = 'Lift-preview-' + fingerprint
  writeFileSync(configPath, JSON.stringify(config, null, 2))
  return { project, fingerprint, files: files.length }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const state = JSON.parse(
    readFileSync('.backups/interview/state.json', 'utf8').replace(/^\uFEFF/, '')
  )
  const snapshot = prepareInterviewPreview(
    'dist/build/mp-weixin',
    '.backups/interview',
    state.publicUrl
  )
  writeFileSync('.backups/interview/preview-package.json', JSON.stringify(snapshot, null, 2))
  console.log(snapshot.project)
}
