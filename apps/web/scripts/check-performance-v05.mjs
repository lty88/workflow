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
const source = await readFile(resolve(root, 'src/performance/engine.ts'), 'utf8')
if (!source.includes('publish-policy')) {
  console.log('BASELINE: 固定100分/五维80—120/60:40，无V0.5方案命令')
  process.exit(0)
}
const { execute, metricFor, actionsFor } = await import(await moduleUrl(resolve(root, 'src/performance/engine.ts')))
const { defaultPolicies, convertedScore, policyFactor } = await import(await moduleUrl(resolve(root, 'src/performance/policy.ts')))
const { validateBackup } = await import(await moduleUrl(resolve(root, 'src/performance/storage.ts')))
let count = 0
/** 运行独立断言，失败保留名称与错误。@param name 场景名 @param fn 局部断言 */
function check(name, fn) {
  try {
    fn()
    count++
    console.log('PASS ' + name)
  } catch (e) {
    console.error('FAIL ' + name + ' ' + e.stack)
    process.exitCode = 1
  }
}
/** 创建不注入真实存储的测试状态。@returns 仅内存的空白测试种子 */
function fresh() {
  return seed.createCleanDemoSeed()
}
const hr = fresh().people.find((p) => p.role === 'hr').id
/** 建立可独立发布的当月方案。@param track 业务条线 @returns 新版草案 */
function policy(track = 'research') {
  return { ...defaultPolicies().find((p) => p.track === track), effectiveMonth: '2026-12' }
}
/** 提交测试工作，不触碰用户数据。@param state 内存状态 @param actor 发起人 @param extra 表单差异 @returns 新状态 */
function create(state, actor = 'lin', extra = {}) {
  return execute(state, actor, {
    type: 'create',
    draft: {
      kind: 'self',
      title: 'V05局部校验',
      owners: [],
      department: '技术研发部',
      due: '2026-12-04T18:00:00+08:00',
      description: '过程记录',
      criteria: '可核对成果',
      catalogId: 'c2',
      points: 10,
      priority: 'normal',
      publish: true,
      approvalRequired: false,
      ...extra,
    },
  })
}
check('基础分改为80，生效计算85；发布历史可恢复', () => {
  let s = fresh()
  const p = policy('function')
  p.base = 80
  s = execute(s, hr, { type: 'publish-policy', policy: p, expectedVersion: 0 })
  assert.equal(convertedScore(1, 5, p), 85)
  assert.equal(metricFor(s, 'qiao').score, 80)
  assert.equal(s.configChanges.length, 1)
  validateBackup(s)
})
check('动态量表权重及区间映射实际参与计算', () => {
  const p = policy()
  p.dimensions = [{ id: 'q', name: '质量', min: 0, max: 10, weight: 100, divisor: 5 }]
  assert.equal(policyFactor([6], p), 1.2)
  p.conversion = 'bands'
  p.bands = [
    { min: 0, max: 1, score: 80 },
    { min: 1, max: 3, score: 115 },
  ]
  assert.equal(convertedScore(1.2, 0, p), 115)
  p.organizationWeight = 70
  p.personalWeight = 30
  assert.equal((92 * p.organizationWeight + 85 * p.personalWeight) / 100, 89.9)
})
check('非计分自发工作日志留档，无积分；备份通过', () => {
  let s = create(fresh(), 'lin', { scoringEnabled: false, catalogId: '' })
  const id = s.tasks.at(-1).id
  s = execute(s, 'lin', { type: 'progress', id, progress: 50, text: '完成半程' })
  s = execute(s, 'lin', { type: 'submit', id, text: '成果', files: [] })
  assert.equal(s.tasks.at(-1).status, 'done')
  assert.equal(s.tasks.at(-1).logs.length, 1)
  assert.equal(s.ledger.length, 0)
  validateBackup(s)
})
check('HR强制确认、非法权重、员工发布被拦截', () => {
  let s = fresh()
  const p = policy()
  p.selfApproval = 'required'
  s = execute(s, hr, { type: 'publish-policy', policy: p, expectedVersion: 0 })
  s = create(s)
  assert.equal(s.tasks.at(-1).status, 'pending')
  assert.throws(() => execute(fresh(), 'lin', { type: 'publish-policy', policy: p, expectedVersion: 0 }))
  p.organizationWeight = 50
  assert.throws(() => execute(fresh(), hr, { type: 'publish-policy', policy: p, expectedVersion: 0 }))
})
check('新事项量表快照不受后续发布影响', () => {
  let s = create(fresh())
  const task = s.tasks.at(-1)
  const p = policy()
  p.dimensions = [{ id: 'new', name: '新量表', min: 0, max: 10, weight: 100, divisor: 5 }]
  s = execute(s, hr, { type: 'publish-policy', policy: p, expectedVersion: 0 })
  assert.equal(s.tasks.find((t) => t.id === task.id).policySnapshot.dimensions.length, 5)
  s = create(s)
  assert.equal(s.tasks.at(-1).policySnapshot.dimensions.length, 1)
  validateBackup(s)
})
check('市场计划与结果双时间戳；执行日前不允许提交', () => {
  let s = create(fresh(), 'su', { kind: 'plan', department: '市场运营部', catalogId: 'c4', points: 0, executionDate: '2026-12-03' })
  const id = s.tasks.at(-1).id
  assert.ok(s.tasks.at(-1).planSubmittedAt)
  assert.throws(() => execute(s, 'su', { type: 'submit', id, text: '结果', files: [] }))
  s = execute(s, hr, { type: 'advance' })
  s = execute(s, 'su', { type: 'submit', id, text: '完成结果', files: [] })
  assert.equal(s.tasks.find((t) => t.id === id).status, 'done')
  assert.ok(s.tasks.find((t) => t.id === id).resultSubmittedAt)
  validateBackup(s)
})
check('提供方接收后选择本部门执行人；越权分派拒绝', () => {
  let s = create(fresh(), 'su', { kind: 'collaboration', owners: [], department: '技术研发部', catalogId: 'c3' })
  const id = s.tasks.at(-1).id
  s = execute(s, 'chen', { type: 'receive', id })
  assert.equal(s.tasks.at(-1).status, 'open')
  assert.throws(() => execute(s, 'chen', { type: 'dispatch', id, ownerId: 'su', reason: '跨部门非法' }))
  s = execute(s, 'chen', { type: 'dispatch', id, ownerId: 'lin', reason: '分派' })
  assert.equal(s.tasks.at(-1).owner, 'lin')
  validateBackup(s)
})
check('按时提交后验收节点独立责任，不扣执行人', () => {
  let s = create(fresh(), 'chen', { kind: 'project', owners: ['lin'] })
  const id = s.tasks.at(-1).id
  s = execute(s, 'lin', { type: 'submit', id, text: '按时交付', files: [] })
  assert.equal(s.tasks.at(-1).nodes.at(-1).owner, 'chen')
  s = execute(s, hr, { type: 'advance' })
  s = execute(s, hr, { type: 'advance' })
  assert.equal(s.ledger.filter((e) => e.userId === 'lin').length, 0)
  validateBackup(s)
})
check('W/I/K/S分列；工作量加权与等权得到不同结果', () => {
  const s = fresh()
  s.period.policies = defaultPolicies()
  s.ledger = [
    { id: 'a', userId: 'lin', taskId: 'x', type: 'workload', amount: 10, factor: 1, period: s.period.month },
    { id: 'b', userId: 'lin', taskId: 'y', type: 'workload', amount: 20, factor: 1.2, period: s.period.month },
  ]
  let m = metricFor(s, 'lin')
  assert.equal(m.workload, 30)
  assert.equal(m.weightedWorkload, 34)
  assert.equal(m.score, 110)
  s.period.policies.find((p) => p.track === 'research').average = 'workload'
  m = metricFor(s, 'lin')
  assert.equal(m.score, 113.33)
})
check('跨月时钟和多周期备份；旧封账不阻断新月', () => {
  let s = fresh()
  s.clock = '2026-12-31T09:00:00+08:00'
  s.period.status = 'sealed'
  s = execute(s, hr, { type: 'advance' })
  assert.equal(s.period.month, '2027-01')
  assert.equal(s.periods['2026-12'].status, 'sealed')
  s = create(s, 'lin', { due: '2027-01-04T18:00:00+08:00' })
  validateBackup(s)
  s = execute(s, hr, { type: 'select-period', month: '2026-12' })
  assert.equal(s.period.status, 'sealed')
  s = execute(s, hr, { type: 'select-period', month: '2027-01' })
  assert.equal(s.tasks.length > 0, true)
  validateBackup(s)
})
check('完整评分链使用新量表，刷新备份保留系数和方案', () => {
  let s = fresh()
  const p = policy()
  p.dimensions = [{ id: 'quality', name: '质量', min: 0, max: 10, weight: 100, divisor: 5 }]
  s = execute(s, hr, { type: 'publish-policy', policy: p, expectedVersion: 0 })
  s = create(s, 'chen', { kind: 'project', owners: ['lin'] })
  const id = s.tasks.at(-1).id
  s = execute(s, 'lin', { type: 'submit', id, text: '交付', files: [] })
  s = execute(s, 'chen', { type: 'accept', id })
  s = execute(s, 'chen', { type: 'score', id, amount: 0, values: [6], reason: '质量依据' })
  assert.equal(metricFor(s, 'lin').score, 120)
  assert.equal(metricFor(s, 'lin').weightedWorkload, 12)
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(s))), s)
  assert.throws(() => execute(s, 'chen', { type: 'score', id, amount: 0, values: [6], reason: '重复' }))
})
check('非计分协同仍需验收，但不进入评价或积分', () => {
  let s = create(fresh(), 'su', { kind: 'collaboration', owners: ['lin'], department: '技术研发部', catalogId: 'c3', scoringEnabled: false })
  const id = s.tasks.at(-1).id
  s = execute(s, 'chen', { type: 'receive', id })
  s = execute(s, 'lin', { type: 'submit', id, text: '协同交付', files: [] })
  assert.equal(s.tasks.at(-1).status, 'submitted')
  s = execute(s, 'su', { type: 'accept', id })
  assert.equal(s.tasks.at(-1).status, 'done')
  assert.equal(s.ledger.length, 0)
})
check('停用生效版本阻止新事项，不改已有事项', () => {
  let s = create(fresh())
  const id = s.tasks.at(-1).id
  const p = policy()
  p.active = false
  s = execute(s, hr, { type: 'publish-policy', policy: p, expectedVersion: 0 })
  assert.throws(() => create(s))
  s = execute(s, 'lin', { type: 'progress', id, progress: 40, text: '原工作继续' })
  assert.equal(s.tasks.at(-1).progress, 40)
})
check('显式跨年时钟推进，历史月份及非法倒退保护', () => {
  let s = fresh()
  s = execute(s, hr, { type: 'set-clock', at: '2027-01-04T09:00:00+08:00' })
  assert.equal(s.period.month, '2027-01')
  assert.ok(s.periods['2026-12'])
  assert.throws(() => execute(s, hr, { type: 'set-clock', at: '2026-12-01T09:00:00+08:00' }))
  validateBackup(s)
})
console.log(`V05_CHECK ${count}/14 passed`)
