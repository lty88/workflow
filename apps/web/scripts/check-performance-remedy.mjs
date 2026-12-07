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
const { execute, actionsFor } = await import(await moduleUrl(resolve(root, 'src/performance/engine.ts')))
const engineSource = await readFile(resolve(root, 'src/performance/engine.ts'), 'utf8')
/** 创建单个逾期场景，禁用模板避免局部测试生成无关工作。@param opts 自定义字段 @returns 测试状态与事项编号 */
function fixture(opts = {}) {
  let s = seed.createCleanDemoSeed()
  s.templates = []
  s = execute(s, 'lin', {
    type: 'create',
    draft: {
      title: '补救测试',
      kind: 'self',
      owners: [],
      department: '技术研发部',
      due: '2026-12-04T18:00:00+08:00',
      description: '交付目标',
      criteria: '核对成果',
      catalogId: 'c2',
      points: 10,
      priority: 'normal',
      publish: true,
      approvalRequired: false,
      ...opts,
    },
  })
  const id = s.tasks.at(-1).id
  return { s, id }
}
if (!engineSource.includes('request-remedy')) {
  const { s, id } = fixture()
  s.clock = '2026-12-05T19:00:00+08:00'
  console.log(
    'BASELINE ' +
      JSON.stringify({
        lateExtension: actionsFor(
          s,
          s.people.find((p) => p.id === 'lin'),
          s.tasks.find((t) => t.id === id)
        ).some((a) => a.value === 'extend'),
        remedy: false,
      })
  )
  process.exit(0)
}
const { validateBackup } = await import(await moduleUrl(resolve(root, 'src/performance/storage.ts')))
const { remedyLabel, graceDeadline } = await import(await moduleUrl(resolve(root, 'src/performance/remedy.ts')))
let count = 0
/** 执行独立断言，保留具体场景失败。@param name 场景名 @param fn 断言函数 */
function check(name, fn) {
  try {
    fn()
    count++
    console.log('PASS ' + name)
  } catch (e) {
    console.error('FAIL ' + name + ' ' + e.message)
    process.exitCode = 1
  }
}
/** 为当前工作申请补救。@param s 内存状态 @param id 事项 @param kind 补救类型 @returns 新状态 */
function request(s, id, kind = 'extension') {
  return execute(s, 'lin', {
    type: 'request-remedy',
    id,
    kind,
    reason: '客观阻塞，需要协调并补办',
    due: '2026-12-10T18:00:00+08:00',
    ...(kind === 'completed' ? { occurredAt: '2026-12-04T12:00:00+08:00' } : {}),
  })
}
check('逾期仍可延期、记录和提交；保留原期限', () => {
  let { s, id } = fixture()
  s.clock = '2026-12-05T19:00:00+08:00'
  assert.ok(
    actionsFor(
      s,
      s.people.find((p) => p.id === 'lin'),
      s.tasks.find((t) => t.id === id)
    ).some((a) => a.value === 'extend')
  )
  s = execute(s, 'lin', { type: 'extend', id, due: '2026-12-10T18:00:00+08:00', reason: '补办' })
  s = execute(s, 'chen', { type: 'decide-extension', id, approve: true, reason: '同意' })
  assert.equal(s.tasks[0].originalDue, '2026-12-04T18:00:00+08:00')
  s = execute(s, 'lin', { type: 'submit', id, text: '成果', files: [] })
  assert.equal(s.tasks[0].status, 'done')
})
check('宽限期内自动扣分为0，超出后才按天计算', () => {
  let { s, id } = fixture()
  s.tasks[0].policySnapshot.overdueMode = 'auto'
  s = execute(s, 'luo', { type: 'set-clock', at: '2026-12-05T10:00:00+08:00' })
  assert.equal(s.ledger.length, 0)
  assert.equal(remedyLabel(s, s.tasks[0]), '宽限补办中')
  s = execute(s, 'luo', { type: 'set-clock', at: '2026-12-05T19:00:00+08:00' })
  assert.equal(s.ledger.length, 1)
})
check('领导确认逾期不扣员工，补救送上一级而非自批', () => {
  let { s, id } = fixture({ approvalRequired: true })
  s.tasks[0].policySnapshot.overdueMode = 'auto'
  s = execute(s, 'luo', { type: 'set-clock', at: '2026-12-06T19:00:00+08:00' })
  assert.equal(s.ledger.length, 0)
  s = request(s, id)
  assert.equal(s.tasks[0].remedies[0].approver, 'li')
  assert.throws(() => execute(s, 'lin', { type: 'decide-remedy', id, remedyId: s.tasks[0].remedies[0].id, approve: true, waive: false, reason: '自己批准' }))
})
check('申请待处理暂停扣分、重复提交和无关人员被拒绝', () => {
  let { s, id } = fixture()
  s.tasks[0].policySnapshot.overdueMode = 'auto'
  s = request(s, id)
  assert.throws(() => request(s, id))
  assert.throws(() => execute(s, 'su', { type: 'request-remedy', id, kind: 'blocker', due: '2026-12-10T18:00:00+08:00', reason: '无关人员' }))
  s = execute(s, 'luo', { type: 'set-clock', at: '2026-12-07T19:00:00+08:00' })
  assert.equal(s.ledger.length, 0)
  assert.ok(s.notices.some((n) => n.id.startsWith('remedy-escalate:')))
})
check('批准新期限并保存记录，不伪造原期限', () => {
  let { s, id } = fixture()
  s = request(s, id, 'blocker')
  s = execute(s, 'chen', { type: 'decide-remedy', id, remedyId: s.tasks[0].remedies[0].id, approve: true, waive: false, reason: '协调支持、调整期限' })
  assert.equal(s.tasks[0].due, '2026-12-10T18:00:00+08:00')
  assert.equal(s.tasks[0].originalDue, '2026-12-04T18:00:00+08:00')
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(s))), s)
})
check('退回保留原期限，审批等待时间不追扣', () => {
  let { s, id } = fixture()
  s = request(s, id)
  s.clock = '2026-12-03T09:00:00+08:00'
  const before = graceDeadline(s.tasks[0])
  s = execute(s, 'chen', { type: 'decide-remedy', id, remedyId: s.tasks[0].remedies[0].id, approve: false, waive: false, reason: '请补充资源依据' })
  assert.equal(s.tasks[0].due, '2026-12-04T18:00:00+08:00')
  assert.ok(graceDeadline(s.tasks[0]) > before)
})
check('已扣分减免采用冲正，原始记录不覆盖且不重复减免', () => {
  let { s, id } = fixture()
  s.tasks[0].policySnapshot.overdueMode = 'auto'
  s = execute(s, 'luo', { type: 'set-clock', at: '2026-12-06T19:00:00+08:00' })
  const original = JSON.stringify(s.ledger[0])
  s = request(s, id)
  s = execute(s, 'chen', { type: 'decide-remedy', id, remedyId: s.tasks[0].remedies[0].id, approve: true, waive: true, reason: '核实客观阻塞减免' })
  assert.equal(JSON.stringify(s.ledger[0]), original)
  assert.equal(
    s.ledger.reduce((n, e) => n + e.amount, 0),
    0
  )
  assert.ok(s.ledger.some((e) => e.reverses))
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(s))), s)
})
check('补录完成由上级核实，不能填未来或创建前时间', () => {
  let { s, id } = fixture()
  s.clock = '2026-12-05T10:00:00+08:00'
  s = request(s, id, 'completed')
  s = execute(s, 'chen', { type: 'decide-remedy', id, remedyId: s.tasks[0].remedies[0].id, approve: true, waive: false, reason: '成果依据吻合' })
  assert.equal(s.tasks[0].actualCompletedAt, '2026-12-04T12:00:00+08:00')
  assert.equal(s.tasks[0].status, 'active')
  assert.throws(() => request(s, id, 'completed'))
})
check('过期提议必须重新确认，封账和跨周期操作受控', () => {
  let { s, id } = fixture()
  s = request(s, id)
  s.clock = '2026-12-11T10:00:00+08:00'
  assert.throws(() => execute(s, 'chen', { type: 'decide-remedy', id, remedyId: s.tasks[0].remedies[0].id, approve: true, waive: false, reason: '已过期' }))
  s.period.status = 'sealed'
  assert.throws(() => request(s, id))
})
check('恶意备份的自批决定和补录未来时间被拒绝', () => {
  let { s, id } = fixture()
  s = request(s, id)
  const bad = structuredClone(s)
  bad.tasks[0].remedies[0].approver = 'lin'
  assert.throws(() => validateBackup(bad))
  const bad2 = structuredClone(s)
  bad2.tasks[0].remedies[0].kind = 'completed'
  bad2.tasks[0].remedies[0].occurredAt = '2099-01-01'
  assert.throws(() => validateBackup(bad2))
})
check('申请处理中可先完成，主管仍能决定并关闭申请', () => {
  let { s, id } = fixture()
  s = request(s, id)
  s = execute(s, 'lin', { type: 'submit', id, text: '已补交完整成果', files: [] })
  assert.equal(s.tasks[0].status, 'done')
  const due = s.tasks[0].due
  s = execute(s, 'chen', { type: 'decide-remedy', id, remedyId: s.tasks[0].remedies[0].id, approve: true, waive: false, reason: '已完成、确认补救' })
  assert.equal(s.tasks[0].due, due)
  assert.equal(s.tasks[0].remedies[0].status, 'approved')
  validateBackup(s)
})
check('独立上级不得批准自己的超期扣分减免', () => {
  let { s, id } = fixture()
  s = request(s, id)
  s.ledger.push({
    id: 'conflict',
    userId: 'chen',
    taskId: id,
    type: 'adjustment',
    amount: -1,
    factor: 1,
    reason: '管理责任',
    by: 'luo',
    at: s.clock,
    period: s.period.month,
    ruleVersion: 1,
    key: 'late:test-conflict',
  })
  assert.throws(() =>
    execute(s, 'chen', { type: 'decide-remedy', id, remedyId: s.tasks[0].remedies[0].id, approve: true, waive: true, reason: '本人利益冲突' })
  )
})
console.log(`REMEDY_CHECK ${count}/12 passed`)
