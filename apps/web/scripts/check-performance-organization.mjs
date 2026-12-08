import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { legacyOrganizationFixture } from './performance-fixtures.mjs'
const web = resolve(process.argv[2] || resolve(dirname(fileURLToPath(import.meta.url)), '..'))
/** 编译独立业务模块供局部校验使用，不启动应用。
 * @param file 源文件绝对路径
 * @param imports 模块引用替换表
 * @returns 可导入的模块URL
 */
async function moduleUrl(file, imports = {}) {
  let source = await readFile(file, 'utf8')
  if (source.includes("from './assignment'"))
    source = source.replaceAll("from './assignment'", `from '${await moduleUrl(resolve(dirname(file), 'assignment.ts'))}'`)
  for (const [from, to] of Object.entries(imports)) source = source.replaceAll(`from '${from}'`, `from '${to}'`)
  if (source.includes("from './policy'")) source = source.replaceAll("from './policy'", `from '${await moduleUrl(resolve(dirname(file), 'policy.ts'))}'`)
  if (source.includes("from './remedy'")) source = source.replaceAll("from './remedy'", `from '${await moduleUrl(resolve(dirname(file), 'remedy.ts'))}'`)
  if (source.includes("from './period'")) source = source.replaceAll("from './period'", `from '${await moduleUrl(resolve(dirname(file), 'period.ts'))}'`)
  const result = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: true } })
  return `data:text/javascript;base64,${Buffer.from(result.outputText).toString('base64')}`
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
const initial = createDemoSeed()
console.log(
  'ORGANIZATION_PROBE ' +
    JSON.stringify({
      schema: initial.schema,
      departments: initial.departments?.filter((d) => d.parentId).length || 0,
      employees: initial.people.filter((p) => p.active && p.role === 'employee').length,
      standardNames: initial.people.filter((p) => p.active && /部员工[12]$/.test(p.name)).length,
    })
)
if (process.argv.includes('--probe-only')) process.exit(0)
const organizationUrl = await moduleUrl(resolve(web, 'src/performance/organization.ts'))
const org = await import(organizationUrl)
const collaborationUrl = await moduleUrl(resolve(web, 'src/performance/collaboration.ts'), { './organization': organizationUrl })
const configurationUrl = await moduleUrl(resolve(web, 'src/performance/configuration.ts'), { './seed': seedUrl })
const engineUrl = await moduleUrl(resolve(web, 'src/performance/engine.ts'), {
  './organization': organizationUrl,
  './collaboration': collaborationUrl,
  './configuration': configurationUrl,
})
const { execute, personById, personName, visiblePeople, settlementIssues, actionsFor, metricFor } = await import(engineUrl)
const migrationUrl = await moduleUrl(resolve(web, 'src/performance/migration.ts'), { './seed': seedUrl })
const { validateBackup, loadDemo, STORAGE_KEY } = await import(
  await moduleUrl(resolve(web, 'src/performance/storage.ts'), { './seed': seedUrl, './migration': migrationUrl })
)
const values = [110, 110, 110, 110, 110]
let passed = 0
/** 执行组织专项断言并保留失败原因。
 * @param name 校验组名称
 * @param action 断言过程
 */
function check(name, action) {
  try {
    action()
    passed++
    console.log('PASS ' + name)
  } catch (error) {
    console.error('FAIL ' + name + ': ' + error.message)
    process.exitCode = 1
  }
}
/** 获取测试状态中的当前事项。
 * @param state 当前状态
 * @param id 事项编号
 * @returns 事项记录
 */
function task(state, id) {
  const item = state.tasks.find((t) => t.id === id)
  assert.ok(item)
  return item
}
check('组织结构：3部门各2员工1主管，研发为前端1和后端1，13个有效测试身份，账号及汇报链完整', () => {
  const s = createDemoSeed()
  const departments = s.departments.filter((d) => d.parentId)
  assert.equal(departments.length, 3)
  assert.equal(s.people.filter((p) => p.active).length, 13)
  assert.equal(new Set(s.people.map((p) => p.account)).size, s.people.length)
  for (const d of departments) {
    const employees = s.people.filter((p) => p.active && p.role === 'employee' && p.department === d.name)
    assert.deepEqual(
      employees.map((p) => p.name).sort(),
      (d.id === 'research' ? ['技术研发部前端1', '技术研发部后端1'] : [`${d.name}员工1`, `${d.name}员工2`]).sort()
    )
    const manager = personById(s, d.managerId)
    assert.equal(manager.name, `${d.name}主管`)
    assert.equal(manager.manager, d.leaderId)
    assert.ok(employees.every((p) => p.manager === manager.id))
    for (const person of [manager, ...employees]) {
      let current = person
      const visited = new Set()
      while (current.manager) {
        assert.ok(!visited.has(current.id))
        visited.add(current.id)
        current = personById(s, current.manager)
      }
      assert.equal(current.id, 'wang')
    }
  }
})
check('数据权限：逐一验证3主管、2分管、6员工及组织汇报链范围', () => {
  const s = createDemoSeed()
  for (const d of s.departments.filter((d) => d.parentId)) {
    const actor = personById(s, d.managerId),
      visible = visiblePeople(s, actor)
    for (const p of s.people.filter((p) => p.active && p.role === 'employee')) assert.equal(visible.includes(p.id), p.department === d.name)
    assert.equal(org.organizationDepartments(s, actor).filter((d) => d.parentId).length, 1)
    assert.deepEqual(
      org
        .organizationPeople(s, actor)
        .filter((p) => p.role === 'employee')
        .map((p) => p.department),
      [d.name, d.name]
    )
    assert.deepEqual(visiblePeople(s, { ...actor, scope: ['技术研发部', '市场运营部', '行政人事部'] }), visible)
  }
  for (const p of s.people.filter((p) => p.active && p.role === 'employee')) assert.deepEqual(visiblePeople(s, p), [p.id])
  assert.ok(!visiblePeople(s, personById(s, 'li')).includes('admin-2'))
  assert.ok(visiblePeople(s, personById(s, 'admin-leader')).includes('admin-2'))
  assert.ok(!visiblePeople(s, personById(s, 'admin-leader')).includes('lin'))
  assert.deepEqual(
    org
      .organizationPeople(s, personById(s, 'lin'))
      .filter((p) => p.role === 'employee')
      .map((p) => p.id),
    ['lin']
  )
})
check('兼容升级：V1任务积分与快照保留，自动补齐组织及账号，升级前备份保留', () => {
  const legacy = legacyOrganizationFixture(createDemoSeed(), 1)
  legacy.tasks[0].progress = 72
  const upgraded = validateBackup(legacy)
  assert.equal(upgraded.schema, 4)
  assert.equal(task(upgraded, 'P001').progress, 72)
  assert.deepEqual(upgraded.ledger, legacy.ledger)
  assert.deepEqual(upgraded.period.snapshots, legacy.period.snapshots)
  const memory = new Map([[STORAGE_KEY, JSON.stringify(legacy)]])
  globalThis.localStorage = {
    getItem: (key) => memory.get(key) || null,
    setItem: (key, value) => memory.set(key, value),
    removeItem: (key) => memory.delete(key),
  }
  assert.ok(loadDemo().notice.includes('原有工作'))
  assert.equal(memory.get('workflow:performance-demo:before-schema-1-to-v4'), JSON.stringify(legacy))
  assert.equal(JSON.parse(memory.get(STORAGE_KEY)).schema, 4)
  const corrupt = structuredClone(legacy)
  corrupt.people[0].role = 'hr'
  assert.throws(() => validateBackup(corrupt))
})
check('V3合并：只保留研发前端1、后端1、主管，未完成工作转交并留痕', () => {
  const old = legacyOrganizationFixture(createDemoSeed(), 3)
  const original = JSON.stringify(old)
  const state = validateBackup(old)
  assert.equal(JSON.stringify(old), original)
  assert.deepEqual(
    state.people
      .filter((p) => p.active && p.department === '技术研发部')
      .map((p) => p.name)
      .sort(),
    ['技术研发部前端1', '技术研发部后端1', '技术研发部主管'].sort()
  )
  assert.equal(state.departments.filter((d) => d.parentId).length, 3)
  for (const [team, owner] of [
    ['frontend', 'lin'],
    ['backend', 'yun'],
    ['quality', 'yun'],
  ]) {
    const item = task(state, `TECH-${team}-1`)
    assert.equal(item.owner, owner)
    assert.equal(item.reviewer, 'chen')
    assert.equal(item.department, '技术研发部')
    assert.ok(item.history.some((h) => h.action === '研发组织合并转交' && h.detail.includes(`${team}-1`)))
    assert.ok(
      execute(state, owner, { type: 'submit', id: item.id, text: '转交后继续交付', files: [] }).tasks.some((t) => t.id === item.id && t.status === 'submitted')
    )
  }
  assert.deepEqual(state.ledger, old.ledger)
  assert.ok(state.people.filter((p) => /^(frontend|backend|quality)-/.test(p.id)).every((p) => !p.active))
  const memory = new Map([[STORAGE_KEY, JSON.stringify(old)]])
  globalThis.localStorage = { getItem: (k) => memory.get(k) || null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) }
  assert.equal(loadDemo().warning, '')
  assert.equal(memory.get('workflow:performance-demo:before-schema-3-to-v4'), original)
  assert.equal(JSON.parse(memory.get(STORAGE_KEY)).schema, 4)
  assert.equal(loadDemo().warning, '')
})
check('V3历史：已完成工作、账本和封账快照保留，停用旧身份不再进入办理', () => {
  const old = legacyOrganizationFixture(createDemoSeed(), 3)
  const finished = task(old, 'TECH-frontend-1')
  finished.status = 'done'
  const state = validateBackup(old)
  assert.deepEqual(task(state, finished.id), finished)
  assert.deepEqual(actionsFor(state, personById(state, 'chen'), task(state, finished.id)), [])
  old.period.status = 'sealed'
  old.period.snapshots = [
    {
      version: 1,
      at: old.clock,
      by: 'wang',
      totals: [metricFor(old, 'frontend-1')],
      ledger: structuredClone(old.ledger),
      tasks: structuredClone(old.tasks),
      rules: structuredClone(old.rules),
    },
  ]
  const sealed = validateBackup(old)
  assert.deepEqual(sealed.tasks, old.tasks)
  assert.deepEqual(sealed.ledger, old.ledger)
  assert.deepEqual(sealed.period.snapshots, old.period.snapshots)
})
check('完整流程：6员工与3主管完成全部13项工作、互评、申诉、确认、封账及备份恢复', () => {
  let s = createDemoSeed()
  s = execute(s, 'lin', { type: 'extend', id: 'P001', due: '2026-12-06T18:00:00+08:00', reason: '全流程延期验证' })
  s = execute(s, 'chen', { type: 'decide-extension', id: 'P001', approve: true, reason: '客观依赖，同意顺延' })
  for (const id of s.tasks.map((t) => t.id)) {
    let t = task(s, id)
    if (t.status === 'pending') s = execute(s, t.reviewer, { type: t.kind === 'self' ? 'approve-self' : 'receive', id })
    t = task(s, id)
    if (t.status === 'open') s = execute(s, s.people.find((p) => p.active && p.role === 'employee' && p.department === t.department).id, { type: 'claim', id })
    t = task(s, id)
    if (t.status === 'active') s = execute(s, t.owner, { type: 'submit', id, text: `${personName(s, t.owner)}完成全流程交付`, files: ['测试佐证.pdf'] })
    t = task(s, id)
    if (t.status === 'submitted') s = execute(s, t.kind === 'collaboration' ? t.creator : t.reviewer, { type: 'accept', id, reason: '全流程验收通过' })
    t = task(s, id)
    if (t.status === 'evaluating')
      for (const evaluator of [t.creator, t.reviewer])
        if (!task(s, id).evaluations.some((e) => e.by === evaluator)) s = execute(s, evaluator, { type: 'evaluate', id, values, reason: '按同一量表评价' })
    t = task(s, id)
    if (t.status === 'scoring') s = execute(s, t.reviewer, { type: 'score', id, amount: 0, values, reason: '验收后赋分' })
    t = task(s, id)
    if (t.kind === 'collaboration' && t.status === 'done') {
      s = execute(s, t.reviewer, { type: 'reverse', id, values, reason: '需求清晰、资料完整' })
      s = execute(s, personById(s, t.creator).manager, { type: 'score-reverse', id, amount: 5, reason: '独立核实组织协调贡献' })
    }
  }
  assert.ok(s.tasks.every((t) => t.status === 'done'))
  s = execute(s, 'qiao', { type: 'appeal', entryId: 'L002', reason: '核对实际贡献' })
  s = execute(s, 'luo', { type: 'resolve', appealId: s.appeals[0].id, amount: 5, reason: '独立复核后更正' })
  s = execute(s, 'luo', { type: 'begin-review' })
  for (const person of s.people.filter((p) => p.active && p.role === 'employee')) s = execute(s, person.id, { type: 'confirm' })
  assert.deepEqual(settlementIssues(s), [])
  s = execute(s, 'luo', { type: 'seal' })
  assert.equal(s.period.status, 'sealed')
  assert.equal(s.period.snapshots[0].totals.length, s.people.filter((p) => p.active).length)
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(s))), s)
  console.log(`FULLFLOW ${s.tasks.length} tasks done; ${s.period.confirmations.length} employees confirmed; sealed V${s.period.snapshots.length}`)
})
console.log(`ORGANIZATION_CHECK ${passed}/6 groups passed`)
