import assert from 'node:assert/strict'
import { readFile, readdir, access } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { legacyOrganizationFixture } from './performance-fixtures.mjs'
import { parse, compileScript, compileTemplate } from 'vue/compiler-sfc'
const web = resolve(process.argv[2] || resolve(dirname(fileURLToPath(import.meta.url)), '..'))
const failures = []
let checks = 0
/**
 * 编译独立纯函数模块用于必要局部校验，不构建应用。
 * @param file 模块路径
 * @param replacements 运行时依赖映射
 * @returns 可导入的模块URL
 */
async function moduleUrl(file, replacements = {}) {
  let source = await readFile(file, 'utf8')
  if (source.includes("from './assignment'"))
    source = source.replaceAll("from './assignment'", `from '${await moduleUrl(resolve(dirname(file), 'assignment.ts'))}'`)
  for (const [from, to] of Object.entries(replacements)) source = source.replaceAll(`from '${from}'`, `from '${to}'`)
  if (source.includes("from './policy'") && !replacements['./policy'])
    source = source.replaceAll("from './policy'", `from '${await moduleUrl(resolve(dirname(file), 'policy.ts'))}'`)
  if (source.includes("from './remedy'")) source = source.replaceAll("from './remedy'", `from '${await moduleUrl(resolve(dirname(file), 'remedy.ts'))}'`)
  if (source.includes("from './period'")) source = source.replaceAll("from './period'", `from '${await moduleUrl(resolve(dirname(file), 'period.ts'))}'`)
  const result = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: true },
    reportDiagnostics: true,
  })
  assert.equal(result.diagnostics?.length || 0, 0)
  return `data:text/javascript;base64,${Buffer.from(result.outputText).toString('base64')}`
}
/**
 * 执行独立断言组并保留具体错误。
 * @param name 校验名称
 * @param action 校验函数
 */
async function check(name, action) {
  try {
    await action()
    checks++
    console.log(`PASS ${name}`)
  } catch (error) {
    failures.push(name)
    console.error(`FAIL ${name}: ${String(error.message || error)}`)
  }
}
try {
  await access(resolve(web, 'performance-demo.html'))
} catch {
  console.log('BASELINE: performance-demo.html absent; existing application unchanged.')
  process.exit(0)
}
const seedUrl = await moduleUrl(resolve(web, 'src/performance/seed.ts'))
const { createDemoSeed: createSampleSeed } = await import(seedUrl)
/**
 * 构造已进入测试模式的局部业务夹具，避免业务回归被首次清理流程打断。
 * @returns 带空白模式标记的完整样例，仅用于隔离校验
 */
function createDemoSeed() {
  return { ...createSampleSeed(), testMode: 'clean-v1' }
}
const organizationUrl = await moduleUrl(resolve(web, 'src/performance/organization.ts'))
const collaborationUrl = await moduleUrl(resolve(web, 'src/performance/collaboration.ts'), { './organization': organizationUrl })
const configurationUrl = await moduleUrl(resolve(web, 'src/performance/configuration.ts'), { './seed': seedUrl })
const engineUrl = await moduleUrl(resolve(web, 'src/performance/engine.ts'), {
  './organization': organizationUrl,
  './collaboration': collaborationUrl,
  './configuration': configurationUrl,
})
const engine = await import(engineUrl)
const migrationUrl = await moduleUrl(resolve(web, 'src/performance/migration.ts'), { './seed': seedUrl })
const storageUrl = await moduleUrl(resolve(web, 'src/performance/storage.ts'), { './seed': seedUrl, './migration': migrationUrl })
const { validateBackup, loadDemo, saveDemo, STORAGE_KEY } = await import(storageUrl)
const { execute, personById, visiblePeople, canViewWork, actionsFor, metricFor, settlementIssues } = engine
const { personalWork } = await import(await moduleUrl(resolve(web, 'src/performance/work-list.ts'), { './engine': engineUrl }))
const values = [110, 110, 110, 110, 110]
/**
 * 获取测试事项。
 * @param state 测试状态
 * @param id 事项编号
 * @returns 事项
 */
function task(state, id) {
  const item = state.tasks.find((t) => t.id === id)
  assert.ok(item)
  return item
}
/**
 * 构造有效发布表单。
 * @param patch 差异字段
 * @returns 完整表单
 */
function draft(patch = {}) {
  return {
    title: '测试成果交付',
    approvalRequired: true,
    kind: 'project',
    owners: ['lin'],
    department: '技术研发部',
    due: '2026-12-07T18:00:00+08:00',
    description: '明确目标，保留成果',
    criteria: '交付清单通过验收',
    catalogId: 'c2',
    points: 30,
    priority: 'normal',
    publish: true,
    ...patch,
  }
}
await check('权限：五类角色、跨部门最小范围与停用身份', () => {
  const s = createDemoSeed()
  assert.deepEqual(visiblePeople(s, personById(s, 'lin')), ['lin'])
  assert.ok(visiblePeople(s, personById(s, 'chen')).includes('yun'))
  assert.ok(!visiblePeople(s, personById(s, 'chen')).includes('su'))
  assert.ok(!visiblePeople(s, personById(s, 'li')).includes('qiao'))
  assert.ok(visiblePeople(s, personById(s, 'wang')).includes('qiao'))
  assert.ok(visiblePeople(s, personById(s, 'luo')).includes('qiao'))
  assert.ok(canViewWork(s, personById(s, 'su'), task(s, 'P003')))
  assert.ok(!canViewWork(s, personById(s, 'qiao'), task(s, 'P003')))
  assert.throws(() => personById(s, 'old'))
  assert.throws(() => execute(s, 'lin', { type: 'rules', dailyPenalty: 1, penaltyCap: 5 }))
})
await check('专项：提交、退回、重提、验收、赋分与重复提交防护', () => {
  let s = createDemoSeed()
  s = execute(s, 'chen', { type: 'return', id: 'P002', reason: '请补齐交付清单' })
  assert.equal(task(s, 'P002').status, 'active')
  s = execute(s, 'lin', { type: 'submit', id: 'P002', text: '已补齐清单', files: ['清单.pdf'] })
  assert.equal(task(s, 'P002').submissions.length, 2)
  assert.throws(() => execute(s, 'lin', { type: 'accept', id: 'P002' }))
  s = execute(s, 'chen', { type: 'accept', id: 'P002' })
  s = execute(s, 'chen', { type: 'score', id: 'P002', amount: 0, values, reason: '成果符合约定' })
  assert.equal(task(s, 'P002').status, 'done')
  assert.equal(metricFor(s, 'lin').workload, 40)
  assert.equal(metricFor(s, 'lin').score, 110.00000000000001)
  const original = JSON.stringify(s)
  assert.throws(() => execute(s, 'chen', { type: 'score', id: 'P002', amount: 0, values, reason: '重复赋分' }))
  assert.equal(JSON.stringify(s), original)
})
await check('例行：完成免审批、正常零分、表现区间与重复计分阻止', () => {
  let s = execute(createDemoSeed(), 'qiao', { type: 'submit', id: 'P007', text: '已完成核对', files: [] })
  assert.equal(task(s, 'P007').status, 'done')
  assert.equal(s.ledger.filter((e) => e.taskId === 'P007').length, 0)
  assert.throws(() => execute(s, 'he', { type: 'score', id: 'P007', amount: 3, values, reason: '不符合例行加分区间' }))
  s = execute(s, 'he', { type: 'score', id: 'P007', amount: 5, values, reason: '超出正常要求' })
  assert.equal(metricFor(s, 'qiao').score, 115)
  assert.ok(!actionsFor(s, personById(s, 'he'), task(s, 'P007')).some((a) => a.value === 'score'))
})
await check('多人工作量总额守恒，跨部门任务禁止绕过协同', () => {
  let s = createDemoSeed()
  s = execute(s, 'chen', { type: 'create', draft: draft({ owners: ['lin', 'yun'] }) })
  const created = s.tasks.filter((t) => t.groupId)
  assert.equal(created.length, 2)
  assert.equal(
    created.reduce((sum, t) => sum + t.points, 0),
    30
  )
  assert.equal(created[0].groupId, created[1].groupId)
  assert.throws(() => execute(s, 'chen', { type: 'create', draft: draft({ owners: ['su'], catalogId: 'c3' }) }))
  assert.throws(() => execute(s, 'lin', { type: 'create', draft: draft() }))
})
await check('大厅领取：资格、唯一负责人、自审与重复领取', () => {
  let s = createDemoSeed()
  assert.throws(() => execute(s, 'su', { type: 'claim', id: 'P005' }))
  s = execute(s, 'lin', { type: 'claim', id: 'P005' })
  assert.equal(task(s, 'P005').owner, 'lin')
  assert.throws(() => execute(s, 'yun', { type: 'claim', id: 'P005' }))
})
await check('自发与市场：上级确认、计划生成、成果提交', () => {
  let s = execute(createDemoSeed(), 'yun', { type: 'create', draft: draft({ kind: 'self', owners: [] }) })
  const self = s.tasks.at(-1).id
  assert.equal(task(s, self).status, 'pending')
  assert.throws(() => execute(s, 'yun', { type: 'approve-self', id: self }))
  s = execute(s, 'chen', { type: 'approve-self', id: self })
  assert.equal(task(s, self).status, 'active')
  s = execute(s, 'su', { type: 'create', draft: draft({ kind: 'plan', catalogId: 'c4', points: 0, owners: [], executionDate: '2026-12-02' }) })
  const plan = s.tasks.at(-1).id
  assert.equal(task(s, plan).owner, 'su')
  s = execute(s, 'su', { type: 'submit', id: plan, text: '已跟进并记录结果', files: [] })
  assert.equal(task(s, plan).status, 'done')
})
await check('跨部门：接收、双向评价、双方均值、执行方与需求方分别入账', () => {
  let s = createDemoSeed()
  s = execute(s, 'chen', { type: 'receive', id: 'P003' })
  s = execute(s, 'lin', { type: 'submit', id: 'P003', text: '分析交付', files: [] })
  s = execute(s, 'su', { type: 'accept', id: 'P003' })
  s = execute(s, 'su', { type: 'evaluate', id: 'P003', values, reason: '交付质量较好' })
  assert.equal(task(s, 'P003').status, 'evaluating')
  assert.throws(() => execute(s, 'su', { type: 'evaluate', id: 'P003', values, reason: '重复评价' }))
  s = execute(s, 'chen', { type: 'evaluate', id: 'P003', values: [100, 100, 100, 100, 100], reason: '按约定完成' })
  s = execute(s, 'chen', { type: 'score', id: 'P003', values, amount: 0, reason: '双方已评价' })
  assert.ok(Math.abs(s.ledger.find((e) => e.key === 'score:P003').factor - 1.05) < 1e-8)
  s = execute(s, 'chen', { type: 'reverse', id: 'P003', values, reason: '需求与材料清晰' })
  s = execute(s, 'zhou', { type: 'score-reverse', id: 'P003', amount: 5, reason: '组织协调贡献，有据可查' })
  assert.equal(task(s, 'P003').reverse.scored, true)
  assert.equal(metricFor(s, 'su').adjustment, 5)
})
await check('延期：节点前申请、审批通过更新、拒绝保持原期限', () => {
  let s = createDemoSeed()
  const original = task(s, 'P001').due
  s = execute(s, 'lin', { type: 'extend', id: 'P001', due: '2026-12-06T18:00:00+08:00', reason: '依赖外部资料' })
  assert.equal(task(s, 'P001').due, original)
  s = execute(s, 'chen', { type: 'decide-extension', id: 'P001', approve: false, reason: '先完成可交付部分' })
  assert.equal(task(s, 'P001').due, original)
  s = execute(s, 'lin', { type: 'extend', id: 'P001', due: '2026-12-06T18:00:00+08:00', reason: '已核实客观阻塞' })
  s = execute(s, 'chen', { type: 'decide-extension', id: 'P001', approve: true, reason: '同意顺延' })
  assert.equal(task(s, 'P001').due, '2026-12-06T18:00:00+08:00')
  assert.equal(task(s, 'P001').originalDue, original)
  const late = execute(s, 'su', { type: 'extend', id: 'P009', due: '2026-12-06T18:00:00+08:00', reason: '逾期补救申请' })
  assert.equal(task(late, 'P009').extension.status, 'pending')
})
await check('生成与超时：日周月去重、按差额计扣、规则快照、验收不扣执行人', () => {
  let s = execute(createDemoSeed(), 'luo', { type: 'generate' })
  const count = s.tasks.length
  const amount = metricFor(s, 'su').adjustment
  s = execute(s, 'luo', { type: 'generate' })
  assert.equal(s.tasks.length, count)
  assert.equal(metricFor(s, 'su').adjustment, amount)
  s = execute(s, 'luo', { type: 'rules', dailyPenalty: 5, penaltyCap: 20 })
  s = execute(s, 'luo', { type: 'advance' })
  assert.equal(
    s.ledger.filter((e) => e.taskId === 'P009').reduce((sum, e) => sum + e.amount, 0),
    -2
  )
  assert.equal(metricFor(s, 'su').adjustment, -3)
  assert.equal(s.ledger.filter((e) => e.taskId === 'P002' && e.key.startsWith('late:')).length, 0)
  assert.equal(s.tasks.filter((t) => t.generationKey.startsWith('t2:')).length, 2)
  assert.equal(s.tasks.filter((t) => t.generationKey.startsWith('t3:')).length, 2)
  assert.equal(s.tasks.filter((t) => t.generationKey.startsWith('t1:')).length, 4)
})
await check('申诉：独立复核、冲正、更正、失败保留原始状态', () => {
  let s = execute(createDemoSeed(), 'qiao', { type: 'appeal', entryId: 'L002', reason: '请核对实际贡献' })
  const id = s.appeals[0].id
  assert.throws(() => execute(s, 'he', { type: 'resolve', appealId: id, amount: 5, reason: '原评分人不能终审' }))
  s = execute(s, 'luo', { type: 'resolve', appealId: id, amount: 5, reason: '复核后确认加5分' })
  assert.equal(s.ledger.find((e) => e.id === 'L002').amount, 10)
  assert.equal(s.ledger.filter((e) => e.userId === 'qiao').length, 3)
  assert.equal(metricFor(s, 'qiao').score, 105)
  const original = JSON.stringify(s)
  assert.throws(() => execute(s, 'luo', { type: 'resolve', appealId: id, amount: 7, reason: '重复复核' }))
  assert.equal(JSON.stringify(s), original)
})
await check('周期：缺项阻断、全部员工确认、封账只读、重开生成V2保留V1', () => {
  let s = createDemoSeed()
  assert.ok(settlementIssues(s).length > 4)
  // 局部结算夹具仅保留已完成事项，原业务数据不受影响。
  s.tasks = s.tasks.filter((t) => ['P010', 'P011'].includes(t.id))
  s = execute(s, 'luo', { type: 'begin-review' })
  assert.throws(() => execute(s, 'luo', { type: 'seal' }))
  assert.throws(() => execute(s, 'lin', { type: 'create', draft: draft({ kind: 'self' }) }))
  for (const id of s.people.filter((p) => p.active && p.role === 'employee').map((p) => p.id)) s = execute(s, id, { type: 'confirm' })
  s = execute(s, 'luo', { type: 'seal' })
  assert.equal(s.period.status, 'sealed')
  const first = JSON.stringify(s.period.snapshots[0])
  assert.throws(() => execute(s, 'chen', { type: 'score', id: 'P010', amount: 0, values, reason: '越过封账' }))
  s = execute(s, 'luo', { type: 'reopen' })
  s = execute(s, 'luo', { type: 'begin-review' })
  for (const id of s.people.filter((p) => p.active && p.role === 'employee').map((p) => p.id)) s = execute(s, id, { type: 'confirm' })
  s = execute(s, 'luo', { type: 'seal' })
  assert.equal(s.period.snapshots[1].version, 2)
  assert.equal(JSON.stringify(s.period.snapshots[0]), first)
})
await check('本地存储：往返恢复、异常提示、恶意备份拒绝、版本检查', () => {
  const s = createDemoSeed()
  const memory = new Map([[STORAGE_KEY, JSON.stringify(createDemoSeed())]])
  globalThis.localStorage = { getItem: (key) => memory.get(key) || null, setItem: (key, value) => memory.set(key, value) }
  saveDemo(s)
  assert.deepEqual(loadDemo().state, s)
  assert.ok(memory.has(STORAGE_KEY))
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(s))), s)
  assert.throws(() => validateBackup({ ...s, schema: 5 }))
  const broken = structuredClone(s)
  broken.tasks[0].owner = 'unknown'
  assert.throws(() => validateBackup(broken))
  const roles = structuredClone(s)
  roles.people[0].role = 'hr'
  assert.throws(() => validateBackup(roles))
  memory.set(STORAGE_KEY, '{broken')
  assert.ok(loadDemo().warning.includes('原备份未覆盖'))
  assert.equal(memory.get(STORAGE_KEY), '{broken')
  globalThis.localStorage = {
    getItem: () => {
      throw new Error('blocked')
    },
    setItem: () => {
      throw new Error('quota')
    },
  }
  assert.ok(loadDemo().warning)
  assert.throws(() => saveDemo(s))
})
await check('Pinia运行时：业务状态替换、刷新恢复、跨标签页冲突与显式重置', async () => {
  const memory = new Map([[STORAGE_KEY, JSON.stringify(createDemoSeed())]])
  globalThis.localStorage = {
    getItem: (key) => memory.get(key) || null,
    setItem: (key, value) => memory.set(key, value),
    removeItem: (key) => memory.delete(key),
  }
  const pinia = await import('pinia')
  pinia.setActivePinia(pinia.createPinia())
  const storeUrl = await moduleUrl(resolve(web, 'src/stores/performance-demo.ts'), {
    '@/performance/seed': seedUrl,
    '@/performance/engine': engineUrl,
    '@/performance/storage': storageUrl,
    vue: import.meta.resolve('vue'),
    pinia: import.meta.resolve('pinia'),
  })
  const { usePerformanceDemo } = await import(storeUrl)
  const store = usePerformanceDemo()
  store.run({ type: 'progress', id: 'P001', progress: 66, text: '运行时状态已推进' })
  assert.equal(task(store.state, 'P001').progress, 66)
  assert.ok(memory.get(STORAGE_KEY).includes('运行时状态已推进'))
  pinia.setActivePinia(pinia.createPinia())
  const restored = usePerformanceDemo()
  assert.equal(task(restored.state, 'P001').progress, 66)
  const otherTab = JSON.parse(memory.get(STORAGE_KEY))
  otherTab.revision++
  memory.set(STORAGE_KEY, JSON.stringify(otherTab))
  assert.throws(() => restored.run({ type: 'progress', id: 'P001', progress: 75, text: '应阻止覆盖' }), /其他标签页/)
  assert.equal(task(restored.state, 'P001').progress, 66)
  restored.reset()
  assert.equal(restored.state.tasks.length, 0)
  assert.equal(restored.state.ledger.length, 0)
  assert.equal(restored.state.testMode, 'clean-v1')
})
await check('发布列表：主管发给员工后发起方与接收方可见，无关部门不可见', () => {
  let s = createDemoSeed()
  s = execute(s, 'chen', { type: 'create', draft: draft({ title: '技术研发部指派验证', owners: ['lin'], department: '技术研发部' }) })
  const id = s.tasks.at(-1).id
  const creator = personById(s, 'chen'),
    receiver = personById(s, 'lin'),
    outsider = personById(s, 'su')
  assert.ok(personalWork(s, creator, 'created').some((t) => t.id === id))
  assert.ok(personalWork(s, creator).some((t) => t.id === id))
  assert.ok(!personalWork(s, creator, 'assigned').some((t) => t.id === id))
  assert.ok(personalWork(s, receiver, 'assigned').some((t) => t.id === id))
  assert.ok(!canViewWork(s, outsider, task(s, id)))
  assert.ok(!personalWork(s, outsider).some((t) => t.id === id))
})
await check('员工自发：本人列表、直属主管与分管领导可见，其他部门不可见', () => {
  let s = execute(createDemoSeed(), 'yun', {
    type: 'create',
    draft: draft({ title: '员工自发技术验证', kind: 'self', owners: [], department: '技术研发部' }),
  })
  const id = s.tasks.at(-1).id
  assert.equal(task(s, id).owner, 'yun')
  assert.equal(task(s, id).reviewer, 'chen')
  assert.ok(personalWork(s, personById(s, 'yun'), 'created').some((t) => t.id === id))
  assert.ok(personalWork(s, personById(s, 'yun'), 'assigned').some((t) => t.id === id))
  assert.ok(canViewWork(s, personById(s, 'chen'), task(s, id)))
  assert.ok(canViewWork(s, personById(s, 'li'), task(s, id)))
  assert.ok(!canViewWork(s, personById(s, 'zhou'), task(s, id)))
})
await check('本地恢复：指派与自发工作刷新后保留，切换身份读取正确列表', async () => {
  const memory = new Map([[STORAGE_KEY, JSON.stringify(createDemoSeed())]])
  globalThis.localStorage = {
    getItem: (key) => memory.get(key) || null,
    setItem: (key, value) => memory.set(key, value),
    removeItem: (key) => memory.delete(key),
  }
  const pinia = await import('pinia')
  pinia.setActivePinia(pinia.createPinia())
  const url = await moduleUrl(resolve(web, 'src/stores/performance-demo.ts'), {
    '@/performance/seed': seedUrl,
    '@/performance/engine': engineUrl,
    '@/performance/storage': storageUrl,
    vue: import.meta.resolve('vue'),
    pinia: import.meta.resolve('pinia'),
  })
  const { usePerformanceDemo } = await import(url)
  const store = usePerformanceDemo()
  store.switchActor('chen')
  store.run({ type: 'create', draft: draft({ title: '刷新前派发测试', owners: ['lin'], department: '技术研发部' }) })
  const assigned = store.state.tasks.at(-1).id
  store.switchActor('yun')
  store.run({ type: 'create', draft: draft({ title: '刷新前自发测试', kind: 'self', owners: [], department: '技术研发部' }) })
  const self = store.state.tasks.at(-1).id
  pinia.setActivePinia(pinia.createPinia())
  const restored = usePerformanceDemo()
  restored.switchActor('lin')
  assert.ok(restored.tasks.some((t) => t.id === assigned))
  assert.ok(!restored.tasks.some((t) => t.id === self))
  restored.switchActor('chen')
  assert.ok(restored.tasks.some((t) => t.id === assigned))
  assert.ok(restored.tasks.some((t) => t.id === self))
  assert.ok(personalWork(restored.state, restored.actor, 'created').some((t) => t.id === assigned))
  restored.switchActor('yun')
  assert.ok(personalWork(restored.state, restored.actor).some((t) => t.id === self))
  assert.equal(restored.warning, '')
})
await check('V2兼容：统一研发组织时保留旧版刚发布的工作与原有数据', () => {
  let old = execute(createDemoSeed(), 'chen', { type: 'create', draft: draft({ title: '升级前已发布工作' }) })
  const id = old.tasks.at(-1).id
  old = legacyOrganizationFixture(old, 2)
  const upgraded = validateBackup(old)
  assert.equal(upgraded.departments.filter((d) => d.parentId).length, 3)
  assert.equal(task(upgraded, id).title, '升级前已发布工作')
  assert.deepEqual(upgraded.ledger, old.ledger)
  assert.ok(personalWork(upgraded, personById(upgraded, 'chen'), 'created').some((t) => t.id === id))
  assert.ok(personalWork(upgraded, personById(upgraded, 'lin'), 'assigned').some((t) => t.id === id))
})
await check('自发撤回：本人待确认工作可撤回、软删除、恢复和重新发布，完整历史保留', () => {
  let state = execute(createDemoSeed(), 'lin', { type: 'create', draft: draft({ kind: 'self', owners: [], title: '自发撤回测试' }) })
  const id = state.tasks.at(-1).id
  const before = JSON.stringify(state)
  assert.throws(() => execute(state, 'su', { type: 'withdraw', id, reason: '越权' }))
  assert.equal(JSON.stringify(state), before)
  state = execute(state, 'lin', { type: 'withdraw', id, reason: '目标需重新确认' })
  assert.equal(task(state, id).status, 'withdrawn')
  assert.equal(task(state, id).withdrawnFrom, 'pending')
  assert.ok(!actionsFor(state, personById(state, 'chen'), task(state, id)).some((a) => a.value === 'approve-self'))
  state = execute(state, 'lin', { type: 'delete', id, reason: '暂不开展，先移入回收站' })
  assert.ok(task(state, id).deletion)
  assert.ok(!personalWork(state, personById(state, 'lin')).some((t) => t.id === id))
  assert.deepEqual(
    actionsFor(state, personById(state, 'lin'), task(state, id)).map((a) => a.value),
    ['restore']
  )
  state = validateBackup(JSON.parse(JSON.stringify(state)))
  state = execute(state, 'lin', { type: 'restore', id, reason: '恢复准备重新发起' })
  assert.equal(task(state, id).status, 'withdrawn')
  assert.ok(!task(state, id).deletion)
  state = execute(state, 'lin', { type: 'reissue', id, reason: '确认继续，重新发布' })
  assert.equal(task(state, id).status, 'pending')
  assert.ok(!task(state, id).withdrawnFrom)
  assert.deepEqual(
    task(state, id)
      .history.slice(-4)
      .map((h) => h.action),
    ['撤回工作', '移入回收站', '恢复记录', '重新发布']
  )
})
await check('领导派发撤回：未处理可撤回，接收人记录进度或大厅领取后禁止撤回', () => {
  let state = execute(createDemoSeed(), 'chen', { type: 'create', draft: draft() })
  const id = state.tasks.at(-1).id
  assert.throws(() => execute(state, 'lin', { type: 'withdraw', id, reason: '接收人不能撤回领导任务' }))
  const withdrawn = execute(state, 'chen', { type: 'withdraw', id, reason: '调整安排' })
  assert.equal(task(withdrawn, id).status, 'withdrawn')
  assert.equal(task(execute(withdrawn, 'chen', { type: 'reissue', id, reason: '按原计划继续' }), id).status, 'active')
  state = execute(state, 'lin', { type: 'progress', id, progress: 0, text: '已开始核对交付范围' })
  assert.throws(() => execute(state, 'chen', { type: 'withdraw', id, reason: '已处理不能撤回' }))
  state = execute(state, 'chen', { type: 'create', draft: draft({ owners: [] }) })
  const hall = state.tasks.at(-1).id
  state = execute(state, 'yun', { type: 'claim', id: hall })
  assert.throws(() => execute(state, 'chen', { type: 'withdraw', id: hall, reason: '已经领取' }))
})
await check('撤回成果：验收前退回进行中并保留原材料，验收后阻止撤回', () => {
  let state = execute(createDemoSeed(), 'lin', { type: 'submit', id: 'P001', text: '第一轮交付', files: ['初稿.pdf'] })
  const original = structuredClone(task(state, 'P001').submissions)
  assert.throws(() => execute(state, 'chen', { type: 'withdraw-submission', id: 'P001', reason: '主管不能冒充执行人撤回' }))
  state = execute(state, 'lin', { type: 'withdraw-submission', id: 'P001', reason: '补充缺失附件' })
  assert.equal(task(state, 'P001').status, 'active')
  assert.deepEqual(task(state, 'P001').submissions, original)
  state = execute(state, 'lin', { type: 'submit', id: 'P001', text: '第二轮完整交付', files: ['终稿.pdf'] })
  assert.equal(task(state, 'P001').submissions.length, 2)
  state = execute(state, 'chen', { type: 'accept', id: 'P001' })
  assert.throws(() => execute(state, 'lin', { type: 'withdraw-submission', id: 'P001', reason: '验收后不允许' }))
})
await check('取消与计分保护：执行人不能取消领导任务，主管取消留痕，已有积分禁止删除', () => {
  const source = createDemoSeed()
  assert.throws(() => execute(source, 'lin', { type: 'cancel', id: 'P001', reason: '自行终止领导任务' }))
  assert.throws(() => execute(source, 'zhou', { type: 'cancel', id: 'P001', reason: '跨部门越权' }))
  const cancelled = execute(source, 'chen', { type: 'cancel', id: 'P001', reason: '项目方向调整' })
  assert.equal(task(cancelled, 'P001').status, 'cancelled')
  assert.equal(task(source, 'P001').status, 'active')
  let late = execute(source, 'luo', { type: 'generate' })
  assert.ok(late.ledger.some((e) => e.taskId === 'P009'))
  const ledger = structuredClone(late.ledger)
  late = execute(late, 'zhou', { type: 'cancel', id: 'P009', reason: '项目终止，原扣分保留' })
  assert.deepEqual(late.ledger, ledger)
  assert.throws(() => execute(late, 'zhou', { type: 'delete', id: 'P009', reason: '不能隐藏已有积分' }))
  assert.throws(() => execute(source, 'chen', { type: 'delete', id: 'P010', reason: '不能删除已计分工作' }))
})
await check('回收站持久化：正常列表隐藏、参与人可查历史、授权恢复且不自动重启', async () => {
  const memory = new Map([[STORAGE_KEY, JSON.stringify(createDemoSeed())]])
  globalThis.localStorage = { getItem: (k) => memory.get(k) || null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) }
  const pinia = await import('pinia')
  pinia.setActivePinia(pinia.createPinia())
  const { usePerformanceDemo } = await import(
    await moduleUrl(resolve(web, 'src/stores/performance-demo.ts'), {
      '@/performance/seed': seedUrl,
      '@/performance/engine': engineUrl,
      '@/performance/storage': storageUrl,
      vue: import.meta.resolve('vue'),
      pinia: import.meta.resolve('pinia'),
    })
  )
  const store = usePerformanceDemo()
  store.switchActor('chen')
  store.run({ type: 'cancel', id: 'P001', reason: '停止本轮事项' })
  store.run({ type: 'delete', id: 'P001', reason: '归入回收站' })
  assert.ok(!store.tasks.some((t) => t.id === 'P001'))
  pinia.setActivePinia(pinia.createPinia())
  const restored = usePerformanceDemo()
  assert.equal(restored.warning, '')
  assert.ok(task(restored.state, 'P001').deletion)
  restored.switchActor('lin')
  assert.ok(!restored.tasks.some((t) => t.id === 'P001'))
  assert.ok(canViewWork(restored.state, restored.actor, task(restored.state, 'P001')))
  assert.throws(() => restored.run({ type: 'restore', id: 'P001', reason: '接收人无权恢复' }))
  restored.switchActor('chen')
  restored.run({ type: 'restore', id: 'P001', reason: '恢复留档' })
  assert.equal(task(restored.state, 'P001').status, 'cancelled')
  assert.ok(restored.tasks.some((t) => t.id === 'P001'))
})
await check('边界保护：原因必填、封账与核对只读、过期不重发、异常删除备份拒绝', () => {
  let state = execute(createDemoSeed(), 'lin', { type: 'create', draft: draft({ kind: 'self', owners: [] }) })
  const id = state.tasks.at(-1).id
  for (const reason of ['', '   ']) assert.throws(() => execute(state, 'lin', { type: 'withdraw', id, reason }))
  state = execute(state, 'lin', { type: 'withdraw', id, reason: '暂停安排' })
  assert.throws(() => execute({ ...state, clock: '2026-12-10T09:00:00+08:00' }, 'lin', { type: 'reissue', id, reason: '超期重发' }))
  for (const status of ['sealed', 'review']) {
    const locked = structuredClone(state)
    locked.period.status = status
    for (const type of ['delete', 'reissue']) {
      if (status === 'review' && type === 'delete')
        assert.ok(execute(locked, 'lin', { type, id, reason: '核对期清理未计分误建' }).tasks.find((t) => t.id === id).deletion)
      else assert.throws(() => execute(locked, 'lin', { type, id, reason: '周期只读' }))
    }
  }
  const corrupt = createDemoSeed()
  task(corrupt, 'P010').deletion = { at: corrupt.clock, by: 'chen', reason: '非法隐藏已计分成果' }
  assert.throws(() => validateBackup(corrupt))
  const stopped = execute(state, 'luo', { type: 'advance' })
  assert.ok(!stopped.ledger.some((entry) => entry.taskId === id))
})
await check('V0.5升级：完整备份且保留工作、封账及草稿，不再自动清理', () => {
  const original = createSampleSeed()
  original.period.status = 'sealed'
  const text = JSON.stringify(original)
  const memory = new Map([
    [STORAGE_KEY, text],
    ['workflow:performance-draft:lin', '保留草稿'],
  ])
  globalThis.localStorage = { getItem: (k) => memory.get(k) || null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) }
  const loaded = loadDemo()
  assert.equal(loaded.warning, '')
  assert.deepEqual(loaded.state.tasks, original.tasks)
  assert.deepEqual(loaded.state.ledger, original.ledger)
  assert.equal(loaded.state.period.status, 'sealed')
  assert.equal(memory.get('workflow:performance-demo:before-v05'), text)
  assert.equal(memory.get('workflow:performance-draft:lin'), '保留草稿')
  saveDemo(loaded.state)
  assert.deepEqual(loadDemo().state, loaded.state)
})
await check('空白持久化：新浏览器不生成样例，主动导入旧备份后刷新不再自动清除', async () => {
  const memory = new Map()
  globalThis.localStorage = { getItem: (k) => memory.get(k) || null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) }
  assert.equal(loadDemo().state.tasks.length, 0)
  const pinia = await import('pinia')
  pinia.setActivePinia(pinia.createPinia())
  const { usePerformanceDemo } = await import(
    await moduleUrl(resolve(web, 'src/stores/performance-demo.ts'), {
      '@/performance/seed': seedUrl,
      '@/performance/engine': engineUrl,
      '@/performance/storage': storageUrl,
      vue: import.meta.resolve('vue'),
      pinia: import.meta.resolve('pinia'),
    })
  )
  const store = usePerformanceDemo()
  store.importBackup(JSON.stringify(createSampleSeed()))
  assert.equal(store.state.tasks.length, 13)
  assert.equal(loadDemo().state.tasks.length, 13)
  store.reset()
  assert.equal(loadDemo().state.tasks.length, 0)
})
await check('自发可选审批：默认直接执行和完成，不进审批队列或自动加分，上级仍可查看', () => {
  let state = execute(createDemoSeed(), 'lin', { type: 'create', draft: draft({ kind: 'self', approvalRequired: undefined, owners: [] }) })
  const id = state.tasks.at(-1).id
  assert.equal(task(state, id).approvalRequired, false)
  assert.equal(task(state, id).status, 'active')
  assert.ok(!actionsFor(state, personById(state, 'chen'), task(state, id)).some((a) => a.value === 'approve-self'))
  assert.ok(canViewWork(state, personById(state, 'chen'), task(state, id)))
  const ledger = JSON.stringify(state.ledger)
  state = execute(state, 'lin', { type: 'progress', id, progress: 30, text: '填报日志' })
  state = execute(state, 'lin', { type: 'submit', id, text: '完成并留档', files: [] })
  assert.equal(task(state, id).status, 'done')
  assert.equal(JSON.stringify(state.ledger), ledger)
  assert.ok(!settlementIssues(state).some((issue) => issue.includes(id)))
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(state))), state)
})
await check('显式审批及兼容：选择需要才待确认，旧记录不改写，协同不得借免审批绕过接收', () => {
  let state = execute(createDemoSeed(), 'lin', { type: 'create', draft: draft({ kind: 'self', approvalRequired: true, owners: [] }) })
  const id = state.tasks.at(-1).id
  assert.equal(task(state, id).status, 'pending')
  assert.throws(() => execute(state, 'lin', { type: 'progress', id, progress: 20, text: '未确认不能执行' }))
  state = execute(state, 'chen', { type: 'approve-self', id })
  state = execute(state, 'lin', { type: 'submit', id, text: '提交成果', files: [] })
  assert.equal(task(state, id).status, 'submitted')
  assert.equal(task(createDemoSeed(), 'P008').status, 'pending')
  const collab = execute(createDemoSeed(), 'su', { type: 'create', draft: draft({ kind: 'collaboration', catalogId: 'c3', approvalRequired: false }) })
  assert.equal(collab.tasks.at(-1).status, 'pending')
  assert.equal(collab.tasks.at(-1).approvalRequired, true)
  assert.throws(() => execute(createDemoSeed(), 'lin', { type: 'create', draft: draft({ kind: 'self', approvalRequired: 'false' }) }))
})
await check('Vue静态编译：全部新组件脚本、模板及TSX规范', async () => {
  const files = []
  for (const folder of ['src/components/performance', 'src/views/performance'])
    for (const file of await readdir(resolve(web, folder))) if (file.endsWith('.vue')) files.push(resolve(web, folder, file))
  for (const file of files) {
    const source = await readFile(file, 'utf8')
    const parsed = parse(source, { filename: file })
    assert.equal(parsed.errors.length, 0, file)
    assert.equal(parsed.descriptor.scriptSetup.lang, 'tsx')
    const script = compileScript(parsed.descriptor, { id: file })
    const template = compileTemplate({
      source: parsed.descriptor.template.content,
      filename: file,
      id: file,
      compilerOptions: { bindingMetadata: script.bindings },
    })
    assert.equal(template.errors.length, 0, JSON.stringify(template.errors))
    assert.ok(!/\b(?:fetch|XMLHttpRequest)\s*\(/.test(source), `Demo不得依赖服务端：${file}`)
  }
  console.log(`INFO ${files.length} Vue组件静态编译通过`)
})
console.log(`MODIFIED: ${checks} assertion groups passed; ${failures.length} failed.`)
if (failures.length) process.exitCode = 1
