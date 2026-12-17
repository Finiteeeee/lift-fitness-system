import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { api, demoSQL, secrets, dir } from './interview-demo.mjs'
const state = JSON.parse(readFileSync(resolve(dir, 'state.json'), 'utf8').replace(/^\uFEFF/, ''))
const base = state.publicUrl
assert.match(base, /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/)
assert.equal(demoSQL('SELECT DATABASE()'), 'fitness_interview')
const accounts = secrets().accounts
let memberId, snapshotId
const proof = []
const check = (name) => {
  proof.push(name)
  console.log('PASS ' + name)
}
try {
  assert.equal((await api('/api/action/list', null, undefined, base)).length, 48)
  check('public HTTPS action library returns 48 actions')
  const unauthorized = await fetch(base + '/api/auth/me')
  assert.equal(unauthorized.status, 401)
  const admin = await api('/api/auth/login', null, { ...accounts.admin, client: 'coach-web' }, base)
  const coach = await api('/api/auth/login', null, { ...accounts.coach, client: 'coach-web' }, base)
  const member = await api(
    '/api/auth/login',
    null,
    { username: 'interview_check_' + Date.now(), password: 'temporary-check-' + Date.now() },
    base
  )
  memberId = member.user.id
  await api('/api/admin/bind', admin.accessToken, { coachId: coach.user.id, memberId }, base)
  await api(
    '/api/profile',
    member.accessToken,
    {
      goal: '增肌',
      fitnessLevel: 'INTERMEDIATE',
      weeklyTrainingDays: 3,
      availableEquipment: '杠铃、训练凳、深蹲架、哑铃',
      trainingLimitations: '无特殊限制'
    },
    base
  )
  const recommendation = await api('/api/recommend/plan', coach.accessToken, { memberId }, base)
  assert.ok(recommendation.actions.length)
  check('role login, member binding and real rule recommendation')
  const push = await api(
    '/api/coach/push',
    coach.accessToken,
    {
      memberId,
      planName: 'HTTPS自测方案',
      coachNote: '临时自测，结束即清理',
      recommendationId: recommendation.recommendationId,
      actions: [{ actionId: 1, sets: 1, reps: 8, sortOrder: 0 }]
    },
    base
  )
  snapshotId = push.snapshotPlanId
  const accepted = await api('/api/push/accept/' + push.id, member.accessToken, {}, base)
  const repeated = await api('/api/push/accept/' + push.id, member.accessToken, {}, base)
  assert.equal(accepted.acceptedPlanId, repeated.acceptedPlanId)
  const current = await api('/api/plan/current', member.accessToken, undefined, base)
  assert.equal(current.id, accepted.acceptedPlanId)
  check('coach push and member acceptance switch current plan once')
  const session = await api(
    '/api/workout/start',
    member.accessToken,
    { planId: current.id, requestId: 'https_check_' + Date.now(), resume: true },
    base
  )
  const payload = {
    sessionId: session.id,
    version: 0,
    requestId: 'https_save_' + Date.now(),
    finish: true,
    sets: [
      {
        clientSetId: 'https_set_0001',
        actionId: 1,
        setNumber: 1,
        recordMode: 'WEIGHT_REPS',
        weight: 40,
        reps: 8,
        durationSeconds: null,
        completed: true
      }
    ]
  }
  await api('/api/workout/save', member.accessToken, payload, base)
  await api('/api/workout/save', member.accessToken, payload, base)
  const history = await api('/api/workout/history', member.accessToken, undefined, base)
  assert.equal(history.total, 1)
  const detail = await api(
    '/api/coach/member/' + memberId + '/workout/' + session.id,
    coach.accessToken,
    undefined,
    base
  )
  assert.equal(detail.session.totalVolume, 320)
  check('training save/retry and coach history use the same real record')
  const rejectedPush = await api(
    '/api/coach/push',
    coach.accessToken,
    {
      memberId,
      planName: 'HTTPS拒绝自测',
      actions: [{ actionId: 4, sets: 1, reps: 8, sortOrder: 0 }]
    },
    base
  )
  state.checkSnapshotIds = [snapshotId, rejectedPush.snapshotPlanId]
  await api('/api/push/reject/' + rejectedPush.id, member.accessToken, { reason: '自测拒绝' }, base)
  assert.equal((await api('/api/plan/current', member.accessToken, undefined, base)).id, current.id)
  check('member rejection keeps current plan')
  assert.match(await (await fetch(base + '/#/login')).text(), /<div id="app">/)
  check('public coach workbench serves compiled production HTML')
  writeFileSync(
    resolve(dir, 'https-proof.json'),
    JSON.stringify({ date: new Date().toISOString(), base, checks: proof }, null, 2)
  )
} finally {
  if (memberId) {
    assert.ok(Number.isSafeInteger(memberId) && memberId > 0)
    const snapshotIds = [
      ...new Set([snapshotId, ...(state.checkSnapshotIds || [])].filter(Number.isSafeInteger))
    ]
    demoSQL(
      `UPDATE user SET active_plan_id=NULL WHERE id=${memberId};DELETE FROM coach_member WHERE member_id=${memberId};DELETE FROM plan_push WHERE member_id=${memberId};DELETE FROM record WHERE user_id=${memberId};DELETE FROM workout_session WHERE user_id=${memberId};DELETE FROM plan WHERE user_id=${memberId};${snapshotIds.length ? 'DELETE FROM plan WHERE id IN (' + snapshotIds.join(',') + ');' : ''}DELETE FROM recommendation WHERE member_id=${memberId};DELETE FROM user WHERE id=${memberId};`
    )
    console.log('Temporary public-check member and records cleaned')
  }
}
