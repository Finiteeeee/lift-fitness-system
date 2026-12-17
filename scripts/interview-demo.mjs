import { readFileSync, writeFileSync, existsSync, mkdirSync, openSync, closeSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { verifyInterviewConnection } from './interview-connection.mjs'

export const root = fileURLToPath(new URL('../', import.meta.url))
process.chdir(root)
export const dir = resolve('.backups/interview')
const stateFile = resolve(dir, 'state.json'),
  secretsFile = resolve(dir, 'secrets.json')
const backend = 'http://127.0.0.1:8082'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const readJSON = (file) =>
  existsSync(file) ? JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) : {}
const saveState = (s) => writeFileSync(stateFile, JSON.stringify(s, null, 2))
export function secrets() {
  return readJSON(secretsFile)
}
export function demoSQL(sql, bootstrap = false) {
  const s = secrets()
  const password = bootstrap
    ? readFileSync('.env.backend.properties', 'utf8')
        .split(/\r?\n/)
        .find((l) => l.startsWith('DB_PASSWORD='))
        ?.slice(12)
    : s.dbPassword
  assert.ok(password, '本机数据库密码配置缺失；请补充 .env.backend.properties')
  return execFileSync(
    'mysql',
    [
      '-h127.0.0.1',
      '-u' + (bootstrap ? 'root' : 'lift_interview'),
      '--default-character-set=utf8mb4',
      '-N',
      ...(bootstrap ? [] : ['fitness_interview'])
    ],
    {
      input: sql,
      encoding: 'utf8',
      env: { ...process.env, MYSQL_PWD: password },
      windowsHide: true
    }
  ).trim()
}
export async function api(path, token, body, base = backend) {
  const response = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {})
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(25000)
  })
  const value = await response.json()
  if (!response.ok || value.code !== 200)
    throw Error(`${path}: ${response.status} ${value.msg || '接口失败'}`)
  return value.data
}
async function ready(fn, label, seconds = 90) {
  const until = Date.now() + seconds * 1000
  while (Date.now() < until) {
    try {
      const value = await fn()
      if (value) return value
    } catch {}
    await sleep(1000)
  }
  throw Error(label + '未就绪，请查看 .backups/interview 下日志')
}
function launch(file, args, name, env = process.env) {
  const out = openSync(resolve(dir, name + '.log'), 'a'),
    err = openSync(resolve(dir, name + '.err'), 'a')
  const child = spawn(file, args, {
    cwd: root,
    env,
    detached: true,
    windowsHide: true,
    stdio: ['ignore', out, err]
  })
  child.on('error', (e) => console.error(`${name}启动失败：${e.message}`))
  child.unref()
  closeSync(out)
  closeSync(err)
  return child.pid
}
function build(command, cwd, name, env = process.env) {
  console.log('正在构建：' + name)
  const fd = openSync(resolve(dir, name + '.log'), 'w')
  try {
    execFileSync('cmd.exe', ['/d', '/s', '/c', command], {
      cwd,
      env,
      windowsHide: true,
      stdio: ['ignore', fd, fd]
    })
  } catch {
    throw Error(name + '失败，请查看 .backups/interview/' + name + '.log')
  } finally {
    closeSync(fd)
  }
}
function prepareDatabase() {
  const s = secrets()
  demoSQL(
    `CREATE DATABASE IF NOT EXISTS fitness_interview CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    CREATE USER IF NOT EXISTS 'lift_interview'@'127.0.0.1' IDENTIFIED BY '${s.dbPassword}';
    GRANT ALL PRIVILEGES ON fitness_interview.* TO 'lift_interview'@'127.0.0.1';`,
    true
  )
  assert.equal(demoSQL('SELECT DATABASE()'), 'fitness_interview')
  const migrations = Number(
    demoSQL(
      "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='flyway_schema_history'"
    )
  )
  if (!migrations) {
    // V7 upgrades the original twelve IDs; a fresh installation must seed them first.
    // Apply exactly the V1 schema and explicitly baseline V1, without editing old migrations.
    demoSQL(readFileSync('src/main/resources/db/migration/V1__original_tables.sql', 'utf8'))
    const catalog = JSON.parse(readFileSync('src/main/resources/catalog/actions.json', 'utf8'))
    const quote = (v) => "'" + String(v).replaceAll('\\', '\\\\').replaceAll("'", "''") + "'"
    for (const a of catalog.filter((a) => a.legacyId)) {
      const found = demoSQL(`SELECT name FROM action WHERE id=${a.legacyId}`)
      if (found) {
        assert.equal(found, a.name)
        continue
      }
      demoSQL(
        `INSERT INTO action(id,name,target_muscle,equipment,difficulty,description) VALUES(${a.legacyId},${[a.name, a.targetMuscle, a.equipment, a.difficulty, a.steps.join(' ')].map(quote).join(',')})`
      )
    }
  }
  writeFileSync(
    resolve(dir, 'backend.properties'),
    [
      'server.port=8082',
      'server.address=127.0.0.1',
      'spring.datasource.url=jdbc:mysql://127.0.0.1:3306/fitness_interview?useUnicode=true&characterEncoding=utf8&serverTimezone=Asia/Shanghai&allowPublicKeyRetrieval=true&useSSL=false',
      'spring.datasource.username=lift_interview',
      'spring.datasource.password=' + s.dbPassword,
      'spring.datasource.hikari.maximum-pool-size=5',
      'spring.flyway.baseline-on-migrate=true',
      'auth.jwt-secret=' + s.jwtSecret,
      'LIFT_ADMIN_USERNAME=' + s.accounts.admin.username,
      'LIFT_ADMIN_PASSWORD=' + s.accounts.admin.password
    ].join('\n')
  )
}
async function seed() {
  const s = secrets(),
    state = readJSON(stateFile)
  if (state.seeded) return
  console.log('正在准备虚构演示账号、画像、历史及教练方案')
  const accounts = {}
  for (const [role, account] of Object.entries(s.accounts))
    accounts[role] = await api('/api/auth/login', null, account)
  await api(`/api/admin/user/${accounts.coach.user.id}/role`, accounts.admin.accessToken, {
    role: 'COACH'
  })
  accounts.coach = await api('/api/auth/login', null, { ...s.accounts.coach, client: 'coach-web' })
  for (const role of ['member', 'followup']) {
    await api('/api/admin/bind', accounts.admin.accessToken, {
      coachId: accounts.coach.user.id,
      memberId: accounts[role].user.id
    })
    await api('/api/profile', accounts[role].accessToken, {
      goal: '增肌',
      fitnessLevel: 'INTERMEDIATE',
      weeklyTrainingDays: 3,
      availableEquipment:
        '杠铃、哑铃、训练凳、可调训练凳、深蹲架、引体向上杆、高位下拉器械、绳索器械、无器械',
      trainingLimitations: '无特殊限制'
    })
  }
  const member = accounts.member
  let current = await api('/api/plan/current', member.accessToken)
  if (!current)
    current = await api('/api/plan/create', member.accessToken, {
      planName: '演示样例 · 全身训练',
      actions: [
        { actionId: 1, sets: 2, reps: 8, sortOrder: 0 },
        { actionId: 4, sets: 2, reps: 8, sortOrder: 1 },
        { actionId: 9, sets: 2, reps: 12, sortOrder: 2 }
      ]
    })
  const history = await api('/api/workout/history', member.accessToken)
  if (!history.total)
    for (const days of [7, 4, 2]) {
      const session = await api('/api/workout/start', member.accessToken, {
        planId: current.id,
        requestId: 'interview_seed_day_' + days,
        resume: false
      })
      const sets = [1, 4, 9].flatMap((actionId) =>
        [1, 2].map((n) => ({
          clientSetId: `interview_${days}_${actionId}_${n}`,
          actionId,
          setNumber: n,
          recordMode: 'WEIGHT_REPS',
          weight: actionId === 9 ? 5 : 35 + (7 - days) * 2,
          reps: actionId === 9 ? 12 : 8,
          durationSeconds: null,
          completed: true
        }))
      )
      await api('/api/workout/save', member.accessToken, {
        sessionId: session.id,
        version: 0,
        requestId: 'interview_save_day_' + days,
        finish: true,
        sets
      })
      demoSQL(
        `UPDATE workout_session SET started_at=TIMESTAMP(DATE_SUB(CURDATE(),INTERVAL ${days} DAY),'18:00:00'),completed_at=TIMESTAMP(DATE_SUB(CURDATE(),INTERVAL ${days} DAY),'18:35:00') WHERE id=${session.id} AND user_id=${member.user.id}`
      )
    }
  const body = await api('/api/body', member.accessToken)
  if (!body.records.length)
    for (const [days, weight, fat, waist] of [
      [14, 70, 18, 80],
      [7, 70.3, 17.8, 79.8],
      [1, 70.5, 17.5, 79.5]
    ]) {
      const date = demoSQL(`SELECT DATE_SUB(CURDATE(),INTERVAL ${days} DAY)`)
      await api('/api/body/save', member.accessToken, {
        measuredOn: date,
        weight,
        bodyFat: fat,
        waist,
        version: 0
      })
    }
  const pushes = await api('/api/push/list', member.accessToken)
  if (!pushes.total) {
    const recommendation = await api('/api/recommend/plan', accounts.coach.accessToken, {
      memberId: member.user.id
    })
    for (const planName of ['演示样例 · 教练推荐方案', '演示样例 · 可拒绝的备选方案']) {
      await api('/api/coach/push', accounts.coach.accessToken, {
        memberId: member.user.id,
        planName,
        coachNote: '虚构面试样例：教练已调整组次，请会员自主采纳或拒绝。',
        recommendationId: recommendation.recommendationId,
        actions: [
          { actionId: 1, sets: 3, reps: 10, sortOrder: 0 },
          { actionId: 7, sets: 3, reps: 10, sortOrder: 1 }
        ]
      })
    }
  }
  state.seeded = true
  state.demoMemberId = member.user.id
  saveState(state)
}
async function start() {
  mkdirSync(resolve(dir, 'tools'), { recursive: true })
  if (!existsSync(secretsFile))
    writeFileSync(
      secretsFile,
      JSON.stringify(
        {
          dbPassword: randomBytes(24).toString('hex'),
          jwtSecret: randomBytes(32).toString('base64'),
          accounts: Object.fromEntries(
            ['admin', 'coach', 'member', 'followup'].map((role) => [
              role,
              {
                username: role === 'member' ? '演示' : 'lift_' + role,
                password: randomBytes(9).toString('hex')
              }
            ])
          )
        },
        null,
        2
      )
    )
  prepareDatabase()
  let state = readJSON(stateFile)
  const alive = async (url) => {
    try {
      return (await fetch(url, { signal: AbortSignal.timeout(2000) })).ok
    } catch {
      return false
    }
  }
  function owned(pid, marker) {
    if (!Number.isSafeInteger(pid) || pid < 1) return false
    try {
      const command = execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          `[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); (Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}').CommandLine`
        ],
        { encoding: 'utf8', windowsHide: true }
      )
      return command.toLowerCase().includes(marker.toLowerCase())
    } catch {
      return false
    }
  }
  function portOwner(port) {
    const value = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `$liftConnection = Get-NetTCPConnection -State Listen -LocalPort ${port} -ErrorAction SilentlyContinue; if ($liftConnection) { @($liftConnection)[0].OwningProcess }; exit 0`
      ],
      { encoding: 'utf8', windowsHide: true }
    )
    return Number(value.trim()) || null
  }
  const backendOwner = portOwner(8082)
  if (backendOwner && !owned(backendOwner, resolve(dir, 'backend.properties')))
    throw Error('8082已被其他服务占用，未向该服务写入任何演示数据')
  if (backendOwner) {
    state.backendPid = backendOwner
    saveState(state)
  } else {
    if (!existsSync('target/fitness-backend-0.0.1-SNAPSHOT.jar'))
      build('mvn -q -DskipTests package', root, 'build-backend')
    state.backendPid = launch(
      'java',
      [
        '-Xmx512m',
        '-jar',
        resolve('target/fitness-backend-0.0.1-SNAPSHOT.jar'),
        '--spring.config.additional-location=file:' + resolve(dir, 'backend.properties')
      ],
      'backend'
    )
    saveState(state)
  }
  await ready(() => alive(backend + '/api/action/list'), '演示后端')
  // Oracle javapath may be a launcher; stop the actual listening JVM, not its wrapper.
  state.backendPid = portOwner(8082)
  assert.ok(owned(state.backendPid, resolve(dir, 'backend.properties')))
  saveState(state)
  assert.equal((await api('/api/action/list')).length, 48, '动作库必须完整保留原始ID及48个动作')
  await seed()
  state = readJSON(stateFile)
  build('pnpm build', resolve('coach-web'), 'build-coach')
  const gatewayOwner = portOwner(5184)
  if (gatewayOwner && !owned(gatewayOwner, resolve('scripts/interview-gateway.mjs')))
    throw Error('5184已被其他服务占用')
  if (gatewayOwner) {
    state.gatewayPid = gatewayOwner
    saveState(state)
  } else {
    state.gatewayPid = launch(
      process.execPath,
      [resolve('scripts/interview-gateway.mjs')],
      'gateway'
    )
    saveState(state)
  }
  await ready(() => alive('http://127.0.0.1:5184/'), '演示入口')
  const exe = resolve(dir, 'tools/cloudflared.exe')
  if (!existsSync(exe)) {
    console.log('正在从Cloudflare官方仓库下载本地演示工具')
    const download = await fetch(
      'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe',
      { signal: AbortSignal.timeout(120000) }
    )
    assert.ok(download.ok, 'cloudflared官方下载失败')
    writeFileSync(exe, Buffer.from(await download.arrayBuffer()))
  }
  if (
    !owned(state.tunnelPid, exe) ||
    !state.publicUrl ||
    !(await alive(state.publicUrl + '/api/action/list'))
  ) {
    // Fresh log: do not reuse an expired hostname from an earlier process.
    writeFileSync(resolve(dir, 'tunnel.err'), '')
    writeFileSync(resolve(dir, 'tunnel.log'), '')
    state.tunnelPid = launch(
      exe,
      [
        'tunnel',
        '--url',
        'http://127.0.0.1:5184',
        '--protocol',
        'auto',
        '--edge-ip-version',
        '4',
        '--no-autoupdate'
      ],
      'tunnel'
    )
    saveState(state)
    state.publicUrl = await ready(
      () =>
        readFileSync(resolve(dir, 'tunnel.err'), 'utf8').match(
          /https:\/\/[a-z0-9-]+\.trycloudflare\.com/
        )?.[0],
      '临时HTTPS入口',
      120
    )
    saveState(state)
  }
  await ready(() => alive(state.publicUrl + '/api/action/list'), '公网接口', 90)
  build('pnpm build:mp-weixin', root, 'build-weixin', {
    ...process.env,
    VITE_API_BASE_URL: state.publicUrl,
    VITE_INTERVIEW_DIAGNOSTICS: 'true'
  })
  const bundle = readFileSync('dist/build/mp-weixin/utils/request.js', 'utf8')
  assert.ok(bundle.includes(state.publicUrl))
  assert.ok(!bundle.includes('192.0.2.10:8081'))
  console.log('正在连续检查公网动作接口（约30秒）')
  await verifyInterviewConnection(state.publicUrl)
  const accounts = Object.entries(secrets().accounts)
    .map(([role, a]) => `${role}: ${a.username}\r\n密码: ${a.password}\r\n`)
    .join('\r\n')
  writeFileSync(
    resolve(dir, '演示账号.txt'),
    '仅用于虚构面试演示，请勿复用真实密码。\r\n' + accounts
  )
  writeFileSync(
    resolve(dir, '当前演示地址.txt'),
    `教练/管理员工作台：${state.publicUrl}/#/login\r\n接口：${state.publicUrl}\r\n所有样例为虚构数据；电脑与隧道必须保持运行。\r\n`
  )
  console.log('演示已启动：' + state.publicUrl)
  console.log('账号文件：' + resolve(dir, '演示账号.txt'))
  build(
    'powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/preview-interview.ps1',
    root,
    'preview-weixin'
  )
  console.log('新预览码：' + resolve(dir, 'weixin-preview.png'))
  console.log('手机打开开发调试以允许临时域名。详见INTERVIEW_DEMO.md')
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
