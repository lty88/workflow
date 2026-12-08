import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { createRequire } from 'node:module'
const root = resolve(process.argv[2] || new URL('..', import.meta.url).pathname)
const require = createRequire('/Users/codesun/qh_workspace/work-flow/apps/web/package.json')
const ts = require('typescript')
const cache = new Map()
/** 只转译局部业务模块，不构建应用或接触浏览器。@param file TS文件 @returns 可导入模块URL */
async function moduleUrl(file) {
  if (cache.has(file)) return cache.get(file)
  let js = ts.transpileModule(await readFile(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: true },
  }).outputText
  for (const match of [...js.matchAll(/from ['"]([.][^'"]+)['"]/g)])
    js = js.replaceAll(match[0], `from '${await moduleUrl(resolve(dirname(file), match[1] + '.ts'))}'`)
  const url = 'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
  cache.set(file, url)
  return url
}

const seed = await import(await moduleUrl(resolve(root, 'src/performance/seed.ts')))
const { execute, actionsFor, canViewWork } = await import(await moduleUrl(resolve(root, 'src/performance/engine.ts')))
const { validateBackup } = await import(await moduleUrl(resolve(root, 'src/performance/storage.ts')))
const list = await import(await moduleUrl(resolve(root, 'src/performance/work-list.ts')))
/** 创建无样例注入的局部内存状态。@returns 独立空白状态 */
function fresh() {
  const state = seed.createCleanDemoSeed()
  state.templates = []
  return state
}
/** 构造主管发布的执行模式。@param mode 模式 @param extra 表单覆盖 @returns 发布表单 */
function draft(mode = 'team', extra = {}) {
  return {
    kind: 'project',
    title: '部门任务模式校验',
    owners: [],
    department: '技术研发部',
    due: '2026-12-10T18:00:00+08:00',
    description: '交付目标',
    criteria: '验收标准',
    catalogId: 'c2',
    points: 20,
    priority: 'normal',
    publish: true,
    assignment: {
      mode,
      leadId: 'chen',
      capacity: mode === 'single' ? 1 : 2,
      slots:
        mode === 'team'
          ? [
              { ownerId: '', role: '前端开发', share: 40 },
              { ownerId: '', role: '后端开发', share: 60 },
            ]
          : [],
    },
    ...extra,
  }
}
/** 根据表单发布主管任务。@param data 发布输入 @returns 独立状态 */
function publish(data = draft()) {
  return execute(fresh(), 'chen', { type: 'create', draft: data })
}
/** 从当前人视角列出部门大厅。@param state 当前状态 @param actorId 成员标识 @returns 大厅任务 */
function hall(state, actorId = 'lin') {
  return list.hallWork
    ? list.hallWork(
        state,
        state.people.find((p) => p.id === actorId)
      )
    : state.tasks.filter((t) => t.status === 'open' && t.department === state.people.find((p) => p.id === actorId).department)
}
/** 领取一个固定名额。@param state 当前状态 @param actorId 员工 @param index 名额序号 @returns 执行后的独立状态 */
function claim(state, actorId, index = 0) {
  return execute(state, actorId, { type: 'claim', id: state.tasks[index].id })
}
let probe = publish()
probe = claim(probe, 'lin')
let secondClaim = false
try {
  probe = claim(probe, 'yun', probe.tasks.length > 1 ? 1 : 0)
  secondClaim = true
} catch {
  /* 基线不支持第二人领取，保留可观察差异。 */
}
console.log('ASSIGNMENT_BEHAVIOR ' + JSON.stringify({ records: probe.tasks.length, secondClaim, hallAfterClaim: hall(probe).length }))
if (!(await readFile(resolve(root, 'src/performance/engine.ts'), 'utf8')).includes('prepareAssignment')) {
  console.log('BASELINE: one hall task, first claim closes entry; no mode distinction')
  process.exit(0)
}
let count = 0
/** 运行一组局部业务断言。@param label 场景名 @param action 断言 */
function check(label, action) {
  action()
  count++
  console.log('PASS ' + label)
}
/** 完成研发执行记录的独立交付、验收及计分链。@param state 当前状态 @param index 执行记录序号 @returns 计分后的状态 */
function finish(state, index) {
  const task = state.tasks[index]
  state = execute(state, task.owner, { type: 'submit', id: task.id, text: '完成本分工交付', files: ['交付记录'] })
  state = execute(state, task.reviewer, { type: 'accept', id: task.id, reason: '符合验收标准' })
  return execute(state, task.reviewer, { type: 'score', id: task.id, amount: 0, values: [100, 100, 100, 100, 100], reason: '按贡献计分' })
}
check('单人模式只开放一个名额，领取后仍在部门大厅', () => {
  let state = publish(draft('single'))
  assert.equal(state.tasks.length, 1)
  state = claim(state, 'lin')
  assert.throws(() => claim(state, 'yun'))
  assert.equal(hall(state, 'yun').length, 1)
  assert.equal(hall(state, 'yun')[0].owner, 'lin')
  assert.ok(
    !actionsFor(
      state,
      state.people.find((p) => p.id === 'yun'),
      state.tasks[0]
    ).some((a) => a.value === 'claim')
  )
  assert.throws(() => publish(draft('single', { owners: ['lin', 'yun'] })))
})
check('多人协作按分工领取、不可重复占位，工作量共享20W', () => {
  let state = publish()
  assert.deepEqual(
    state.tasks.map((t) => t.points),
    [8, 12]
  )
  assert.equal(hall(state).length, 1)
  state = claim(state, 'lin')
  assert.throws(() => claim(state, 'lin', 1))
  assert.equal(hall(state, 'yun')[0].id, state.tasks[1].id)
  state = claim(state, 'yun', 1)
  assert.equal(hall(state, 'lin').length, 1)
  assert.equal(hall(state, 'yun').length, 1)
  assert.equal(
    state.tasks.reduce((sum, t) => sum + t.points, 0),
    20
  )
  assert.deepEqual(
    state.tasks.map((t) => t.assignment.role),
    ['前端开发', '后端开发']
  )
  validateBackup(state)
})
check('独立模式每人获得20W标准并分别提交、验收和计分', () => {
  let state = publish(draft('independent'))
  state = claim(state, 'lin')
  state = claim(state, 'yun', 1)
  state = finish(state, 0)
  assert.equal(state.tasks[1].status, 'active')
  state = finish(state, 1)
  assert.deepEqual(
    state.ledger.filter((e) => e.key.startsWith('score:')).map((e) => e.amount),
    [20, 20]
  )
  assert.equal(hall(state).length, 1)
  validateBackup(state)
})
check('协作实际贡献30/70调整后按6W和14W记账，已有账本锁定分配', () => {
  let state = publish()
  state = claim(state, 'lin')
  state = claim(state, 'yun', 1)
  const shares = state.tasks.map((t, i) => ({ id: t.id, share: i ? 70 : 30 }))
  state = execute(state, 'chen', { type: 'allocate-work', id: state.tasks[0].id, shares, reason: '按实际交付确认' })
  assert.deepEqual(
    state.tasks.map((t) => t.points),
    [6, 14]
  )
  state = finish(state, 0)
  assert.throws(() => execute(state, 'chen', { type: 'allocate-work', id: state.tasks[0].id, shares, reason: '重复分配' }))
  state = finish(state, 1)
  assert.equal(
    state.ledger.filter((e) => e.key.startsWith('score:')).reduce((sum, e) => sum + e.amount, 0),
    20
  )
  validateBackup(state)
})
check('贡献调整校验权限、总额、重复ID及空原因，失败不更改源状态', () => {
  const state = publish()
  const original = JSON.stringify(state)
  const shares = state.tasks.map((t) => ({ id: t.id, share: 50 }))
  const command = { type: 'allocate-work', id: state.tasks[0].id, shares, reason: '重新分配' }
  assert.throws(() => execute(state, 'lin', command))
  assert.throws(() => execute(state, 'chen', { ...command, reason: '' }))
  assert.throws(() => execute(state, 'chen', { ...command, shares: [shares[0], shares[0]] }))
  assert.throws(() => execute(state, 'chen', { ...command, shares: shares.map((s) => ({ ...s, share: 80 })) }))
  assert.equal(JSON.stringify(state), original)
  const sealed = structuredClone(state)
  sealed.period.status = 'sealed'
  assert.throws(() => execute(sealed, 'chen', command))
})
check('指定人员与大厅名额可以混合，独立模式指定人数决定执行数', () => {
  const mixed = draft()
  mixed.assignment.slots[0].ownerId = 'lin'
  let state = publish(mixed)
  assert.equal(state.tasks[0].status, 'active')
  assert.equal(state.tasks[1].status, 'open')
  assert.throws(() => claim(state, 'lin', 1))
  state = claim(state, 'yun', 1)
  validateBackup(state)
  const appointed = publish(draft('independent', { owners: ['lin', 'yun'] }))
  assert.equal(appointed.tasks.length, 2)
  assert.deepEqual(
    appointed.tasks.map((t) => t.points),
    [20, 20]
  )
  validateBackup(appointed)
})
check('跨部门、非项目成员和目录不匹配不能领取，旁观人无执行或计分权', () => {
  const state = publish()
  assert.throws(() => claim(state, 'su'))
  assert.ok(
    !actionsFor(
      state,
      state.people.find((p) => p.id === 'chen'),
      state.tasks[0]
    ).some((a) => ['claim', 'score'].includes(a.value))
  )
  const project = fresh()
  project.projects = [{ id: 'test-project', name: '授权组', managerId: 'chen', members: ['chen', 'lin'] }]
  const grouped = execute(project, 'chen', { type: 'create', draft: draft('single', { projectId: 'test-project', visibility: 'project' }) })
  assert.throws(() => claim(grouped, 'yun'))
  const mismatch = publish(draft('single', { catalogId: 'c5', scoringEnabled: false }))
  mismatch.tasks[0].scoringEnabled = true
  assert.throws(() => claim(mismatch, 'lin'))
})
check('大厅保留进行中、已完成、取消，回收站剔除且不泄露其他部门', () => {
  let state = publish(draft('single'))
  state = claim(state, 'lin')
  assert.equal(hall(state, 'yun').length, 1)
  state = finish(state, 0)
  assert.equal(hall(state, 'yun')[0].status, 'done')
  assert.equal(hall(state, 'su').length, 0)
  let cancelled = publish(draft('single'))
  cancelled = execute(cancelled, 'chen', { type: 'cancel', id: cancelled.tasks[0].id, reason: '停止交付' })
  assert.equal(hall(cancelled)[0].status, 'cancelled')
  cancelled = execute(cancelled, 'chen', { type: 'delete', id: cancelled.tasks[0].id, reason: '清理' })
  assert.equal(hall(cancelled).length, 0)
})
check('历史大厅领取记录兼容，新旧工作不重写、不改变个人评价权限', () => {
  let state = publish(draft('single'))
  state = claim(state, 'lin')
  delete state.tasks[0].assignment
  delete state.tasks[0].publishedToHall
  assert.equal(hall(state, 'yun').length, 1)
  assert.ok(
    canViewWork(
      state,
      state.people.find((p) => p.id === 'yun'),
      state.tasks[0]
    )
  )
  validateBackup(state)
  const old = draft()
  delete old.assignment
  old.owners = ['lin', 'yun']
  const legacy = publish(old)
  assert.deepEqual(
    legacy.tasks.map((t) => t.points),
    [10, 10]
  )
  assert.ok(legacy.tasks.every((t) => !t.assignment))
})
check('备份往返保留名额、领取状态和分工，篡改预算及重复人被拒绝', () => {
  const state = claim(claim(publish(), 'lin'), 'yun', 1)
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(state))), state)
  for (const mutate of [
    (s) => {
      s.tasks[0].points = 20
    },
    (s) => {
      s.tasks[0].assignment.share = 90
    },
    (s) => {
      s.tasks[0].assignment.capacity = 3
    },
    (s) => {
      s.tasks[1].owner = 'lin'
    },
    (s) => {
      s.tasks[0].assignment = null
    },
  ]) {
    const bad = structuredClone(state)
    mutate(bad)
    assert.throws(() => validateBackup(bad))
  }
})
check('多人模式拒绝非法容量、空分工、重复人员和员工越权发布', () => {
  for (const config of [
    { ...draft().assignment, capacity: 1 },
    { ...draft().assignment, slots: [] },
    {
      ...draft().assignment,
      slots: [
        { ownerId: 'lin', role: '前端', share: 50 },
        { ownerId: 'lin', role: '后端', share: 50 },
      ],
    },
  ])
    assert.throws(() => publish(draft('team', { assignment: config })))
  assert.throws(() => execute(fresh(), 'lin', { type: 'create', draft: draft('team', { kind: 'collaboration', department: '市场运营部', catalogId: 'c3' }) }))
})
check('部门接收后按分工分派，同一人不能被重复分派两个名额', () => {
  const data = draft('team', { kind: 'collaboration', department: '市场运营部', catalogId: 'c3' })
  let state = publish(data)
  state = execute(state, 'zhou', { type: 'receive', id: state.tasks[0].id })
  state = execute(state, 'zhou', { type: 'receive', id: state.tasks[1].id })
  state = execute(state, 'zhou', { type: 'dispatch', id: state.tasks[0].id, ownerId: 'su', reason: '分派第一分工' })
  assert.throws(() => execute(state, 'zhou', { type: 'dispatch', id: state.tasks[1].id, ownerId: 'su', reason: '重复占位' }))
  validateBackup(state)
})
check('非计分多人任务不产生积分，自发工作保持单人默认', () => {
  let state = publish(draft('independent', { scoringEnabled: false }))
  state = claim(state, 'lin')
  state = execute(state, 'lin', { type: 'submit', id: state.tasks[0].id, text: '交付', files: [] })
  state = execute(state, 'chen', { type: 'accept', id: state.tasks[0].id, reason: '完成' })
  assert.equal(state.tasks[0].status, 'done')
  assert.equal(state.ledger.length, 0)
  assert.ok(state.tasks.every((t) => t.points === 0))
  validateBackup(state)
})
check('总负责人在我的工作中可见协作分工，但不自动取得他人提交计分权', () => {
  const data = draft()
  data.assignment.leadId = 'lin'
  data.assignment.slots[0].ownerId = 'yun'
  const state = publish(data)
  const actor = state.people.find((p) => p.id === 'lin')
  assert.equal(list.personalWork(state, actor).length, 2)
  assert.equal(list.personalWork(state, actor, 'participating').length, 2)
  assert.equal(list.personalWork(state, actor, 'assigned').length, 0)
  assert.ok(!actionsFor(state, actor, state.tasks[0]).some((a) => ['submit', 'score'].includes(a.value)))
})
console.log(`ASSIGNMENT_CHECK ${count}/14 passed`)
