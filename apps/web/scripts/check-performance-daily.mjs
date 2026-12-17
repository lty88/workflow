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

const { createCleanDemoSeed } = await import(await moduleUrl(resolve(root, 'src/performance/seed.ts')))
const engine = await import(await moduleUrl(resolve(root, 'src/performance/engine.ts')))
const { validateBackup } = await import(await moduleUrl(resolve(root, 'src/performance/storage.ts')))
const { reminderActivities } = await import(await moduleUrl(resolve(root, 'src/performance/activity.ts')))
/** 构造仅含一个指定员工每日固定工作的状态。@returns 隔离测试状态 */
function fixture() {
  const s = createCleanDemoSeed()
  s.templates = [
    {
      id: 'daily-fixture',
      name: '每日费用核对',
      department: '行政人事部',
      kind: 'routine',
      catalogId: 'c1',
      frequency: 'daily',
      dueTime: '18:00',
      ownerIds: ['qiao'],
      weekdays: [1, 2, 3, 4, 5],
      active: true,
      version: 1,
    },
  ]
  return s
}
const initial = fixture()
if (!engine.refreshDailyRoutines) {
  console.log('BASELINE: templates configured; no automatic daily refresh entry; tasks=' + initial.tasks.length)
  process.exit(0)
}
const refresh = engine.refreshDailyRoutines
let count = 0
/** 执行一组固定工作断言。@param name 场景 @param fn 检查函数 */
function check(name, fn) {
  fn()
  count++
  console.log('PASS ' + name)
}
check('普通员工打开页面可补齐职能固定事项，指定员工准确且即时提醒', () => {
  const s = refresh(initial, 'lin')
  assert.equal(s.tasks.length, 1)
  assert.equal(s.tasks[0].owner, 'qiao')
  assert.equal(s.tasks[0].reviewer, 'he')
  assert.equal(s.tasks[0].status, 'active')
  assert.ok(s.tasks[0].due.includes('18:00'))
  assert.equal(s.notices.length, 1)
  assert.equal(s.notices[0].userId, 'qiao')
  assert.equal(s.ledger.length, 0)
})
check('同日反复检查、刷新和模板升版不重复、不刷修订号', () => {
  const s = refresh(initial, 'qiao')
  assert.equal(refresh(s, 'lin'), s)
  const restored = validateBackup(JSON.parse(JSON.stringify(s)))
  assert.equal(refresh(restored, 'qiao'), restored)
  s.templates[0].version = 2
  assert.equal(refresh(s, 'qiao'), s)
})
check('第二天生成新事项、前一天未完成保留，提醒不重复', () => {
  let s = refresh(initial, 'qiao')
  s.clock = '2026-12-03T09:00:00+08:00'
  s = refresh(s, 'qiao')
  assert.equal(s.tasks.length, 2)
  assert.equal(s.notices.filter((n) => n.at.startsWith('2026-12-03')).length, 2)
  assert.equal(s.ledger.length, 0)
})
check('完成后退出提醒，其他员工及部门不接收本人提醒', () => {
  let s = refresh(initial, 'qiao')
  s = engine.execute(s, 'qiao', { type: 'submit', id: s.tasks[0].id, text: '已核对费用', files: [] })
  assert.equal(s.tasks[0].status, 'done')
  assert.equal(
    reminderActivities(
      s,
      s.people.find((p) => p.id === 'qiao')
    ).length,
    0
  )
  assert.equal(
    reminderActivities(
      s,
      s.people.find((p) => p.id === 'lin')
    ).length,
    0
  )
})
check('周末、停用模板或员工不生成；不限员工时按部门全员生成', () => {
  let s = fixture()
  s.clock = '2026-12-05T09:00:00+08:00'
  assert.equal(refresh(s, 'qiao'), s)
  s = fixture()
  s.templates[0].active = false
  assert.equal(refresh(s, 'qiao'), s)
  s = fixture()
  s.people.find((p) => p.id === 'qiao').active = false
  assert.equal(refresh(s, 'lin'), s)
  s = fixture()
  s.templates[0].ownerIds = []
  assert.equal(refresh(s, 'qiao').tasks.length, s.people.filter((p) => p.active && p.role === 'employee' && p.department === '行政人事部').length)
})
check('自动生成遵守封账核对及报表月份分流，不推动演示时钟', () => {
  for (const status of ['review', 'sealed']) {
    const s = fixture()
    s.period.status = status
    assert.equal(refresh(s, 'qiao'), s)
  }
  let s = fixture()
  s.period.month = '2027-01'
  s.period.status = 'sealed'
  const next = refresh(s, 'lin')
  assert.equal(next.tasks.length, 1)
  assert.equal(next.period.month, '2027-01')
  assert.equal(next.period.status, 'sealed')
  assert.equal(next.clock, s.clock)
})
check('HR可配置员工和执行日，越权或跨部门人员配置被拒绝', () => {
  const s = fixture()
  const hr = s.people.find((p) => p.role === 'hr').id
  assert.throws(() => engine.execute(s, 'he', { type: 'template', template: s.templates[0], expectedVersion: 1 }))
  for (const change of [{ ownerIds: ['lin'] }, { weekdays: [7] }, { weekdays: [1, 1] }])
    assert.throws(() => engine.execute(s, hr, { type: 'template', template: { ...s.templates[0], ...change }, expectedVersion: 1 }))
  const next = engine.execute(s, hr, { type: 'template', template: { ...s.templates[0], dueTime: '17:00' }, expectedVersion: 1 })
  assert.equal(next.templates[0].version, 2)
  assert.ok(refresh(next, 'qiao').tasks[0].due.includes('17:00'))
})
check('备份保留执行员工及周设置，恶意备份拒绝，HR手动生成与自动检查不重复提醒', () => {
  let s = refresh(fixture(), 'qiao')
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(s))), s)
  for (const change of [{ ownerIds: ['lin'] }, { weekdays: [-1] }]) {
    const bad = structuredClone(s)
    Object.assign(bad.templates[0], change)
    assert.throws(() => validateBackup(bad))
  }
  s = fixture()
  s = engine.execute(s, s.people.find((p) => p.role === 'hr').id, { type: 'generate' })
  const next = refresh(s, 'qiao')
  assert.equal(next.tasks.length, s.tasks.length)
  assert.equal(next.notices.length, s.notices.length)
})
console.log(`DAILY_CHECK ${count}/8 passed`)
