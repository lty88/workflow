import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
const web = resolve(process.argv[2] || resolve(dirname(fileURLToPath(import.meta.url)), '..'))
/**
 * 编译配置局部校验模块，不构建应用或写入用户浏览器。
 * @param file 源文件路径
 * @param replacements 模块引用映射
 * @returns 编译后模块地址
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
  return `data:text/javascript;base64,${Buffer.from(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: true } }).outputText).toString('base64')}`
}
const seedUrl = await moduleUrl(resolve(web, 'src/performance/seed.ts'))
const { createDemoSeed, createCleanDemoSeed } = await import(seedUrl)
const organizationUrl = await moduleUrl(resolve(web, 'src/performance/organization.ts'))
const collaborationUrl = await moduleUrl(resolve(web, 'src/performance/collaboration.ts'), { './organization': organizationUrl })
const configurationUrl = await moduleUrl(resolve(web, 'src/performance/configuration.ts'), { './seed': seedUrl })
const engineUrl = await moduleUrl(resolve(web, 'src/performance/engine.ts'), {
  './organization': organizationUrl,
  './collaboration': collaborationUrl,
  './configuration': configurationUrl,
})
const { execute } = await import(engineUrl)
const migrationUrl = await moduleUrl(resolve(web, 'src/performance/migration.ts'), { './seed': seedUrl })
const { validateBackup, loadDemo, saveDemo, STORAGE_KEY } = await import(
  await moduleUrl(resolve(web, 'src/performance/storage.ts'), { './seed': seedUrl, './migration': migrationUrl })
)
let count = 0
/**
 * 执行单组配置断言并保留具体失败原因。
 * @param name 校验名称
 * @param action 局部校验函数
 */
async function check(name, action) {
  try {
    await action()
    count++
    console.log('PASS ' + name)
  } catch (error) {
    console.error('FAIL ' + name + ': ' + error.stack)
    process.exitCode = 1
  }
}
/**
 * 获取测试目录。
 * @param state 当前测试状态
 * @param id 目录标识
 * @returns 目录副本引用
 */
function catalog(state, id) {
  const item = state.catalogs.find((c) => c.id === id)
  assert.ok(item)
  return item
}
/**
 * 获取测试事项。
 * @param state 测试状态
 * @param id 工作标识
 * @returns 工作引用
 */
function task(state, id) {
  const item = state.tasks.find((t) => t.id === id)
  assert.ok(item)
  return item
}
/**
 * 构造可发布工作输入。
 * @param patch 要覆盖的字段
 * @returns 独立工作输入
 */
function draft(patch = {}) {
  return {
    title: '配置测试工作',
    kind: 'project',
    owners: ['lin'],
    department: '技术研发部',
    due: '2026-12-03T18:00:00+08:00',
    description: '目标',
    criteria: '验收标准',
    catalogId: 'c2',
    points: 20,
    priority: 'normal',
    publish: true,
    ...patch,
  }
}
const values = [110, 110, 110, 110, 110]
await check('目录发布：新增编辑启停、版本递增和发布记录，不自动新增工作', () => {
  let state = createCleanDemoSeed()
  state = execute(state, 'luo', {
    type: 'catalog',
    catalog: { id: '', group: '专项任务', category: '研发交付', name: '新增研发目录', track: 'research', points: 35, min: 0, max: 100, active: true },
    expectedVersion: 0,
  })
  const created = state.catalogs.at(-1)
  assert.equal(created.version, 1)
  assert.equal(state.tasks.length, 0)
  state = execute(state, 'luo', { type: 'catalog', catalog: { ...created, name: '新版研发目录', points: 40 }, expectedVersion: 1 })
  assert.equal(catalog(state, created.id).version, 2)
  state = execute(state, 'luo', { type: 'catalog', catalog: { ...catalog(state, created.id), active: false }, expectedVersion: 2 })
  assert.equal(catalog(state, created.id).active, false)
  assert.equal(state.configChanges.length, 3)
  assert.throws(() => execute(state, 'chen', { type: 'create', draft: draft({ catalogId: created.id }) }))
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(state))), state)
})
await check('目录快照：改区间后旧工作仍按旧区间评分，新工作按新版本', () => {
  let state = createCleanDemoSeed()
  state = execute(state, 'zhou', { type: 'create', draft: draft({ kind: 'project', owners: ['su'], department: '市场运营部', catalogId: 'c4', points: 0 }) })
  const old = state.tasks.at(-1).id
  state = execute(state, 'luo', { type: 'catalog', catalog: { ...catalog(state, 'c4'), max: 5, active: true }, expectedVersion: 1 })
  assert.equal(task(state, old).catalogSnapshot.max, 20)
  state = execute(state, 'su', { type: 'submit', id: old, text: '旧版交付', files: [] })
  state = execute(state, 'zhou', { type: 'accept', id: old })
  state = execute(state, 'zhou', { type: 'score', id: old, amount: 10, values, reason: '旧区间允许10分' })
  state = execute(state, 'zhou', { type: 'create', draft: draft({ kind: 'project', owners: ['su'], department: '市场运营部', catalogId: 'c4', points: 0 }) })
  const current = state.tasks.at(-1).id
  assert.equal(task(state, current).catalogSnapshot.version, 2)
  state = execute(state, 'su', { type: 'submit', id: current, text: '新版交付', files: [] })
  state = execute(state, 'zhou', { type: 'accept', id: current })
  assert.throws(() => execute(state, 'zhou', { type: 'score', id: current, amount: 10, values, reason: '超出新区间' }))
  state = execute(state, 'zhou', { type: 'score', id: current, amount: 5, values, reason: '新版区间通过' })
  const legacy = createDemoSeed()
  const upgraded = execute(legacy, 'luo', { type: 'catalog', catalog: { ...catalog(legacy, 'c2'), points: 40, active: true }, expectedVersion: 1 })
  assert.equal(task(upgraded, 'P001').catalogSnapshot.points, 20)
  assert.deepEqual(upgraded.ledger, legacy.ledger)
})
await check('引用保护：启用模板所用目录不能停用，停模板后可停目录且保留旧任务', () => {
  let state = createCleanDemoSeed()
  assert.throws(() => execute(state, 'luo', { type: 'catalog', catalog: { ...catalog(state, 'c1'), active: false }, expectedVersion: 1 }))
  for (const item of [...state.templates])
    state = execute(state, 'luo', { type: 'template', template: { ...item, active: false }, expectedVersion: item.version })
  state = execute(state, 'luo', { type: 'catalog', catalog: { ...catalog(state, 'c1'), active: false }, expectedVersion: 1 })
  assert.equal(execute(state, 'luo', { type: 'generate' }).tasks.length, 0)
  assert.throws(() => execute(state, 'luo', { type: 'template', template: { ...state.templates[0], active: true }, expectedVersion: 2 }))
})
await check('周期模板：三部门类型、截止时间与成果要求生效，同周期去重，停用不再生成', () => {
  let state = createCleanDemoSeed()
  state.templates = []
  for (const [department, kind, catalogId] of [
    ['技术研发部', 'project', 'c2'],
    ['市场运营部', 'plan', 'c4'],
    ['行政人事部', 'routine', 'c1'],
  ])
    state = execute(state, 'luo', {
      type: 'template',
      template: {
        id: '',
        name: department + '周交付',
        kind,
        department,
        catalogId,
        frequency: 'weekly',
        dueTime: '17:30',
        description: '模板目标',
        criteria: '模板成果要求',
        active: true,
        version: 0,
      },
      expectedVersion: 0,
    })
  state = execute(state, 'luo', { type: 'generate' })
  assert.equal(state.tasks.length, 6)
  assert.equal(state.tasks.filter((t) => t.kind === 'project').length, 2)
  assert.equal(state.tasks.filter((t) => t.kind === 'plan').length, 2)
  assert.ok(state.tasks.every((t) => t.due.includes('T17:30:00') && t.criteria === '模板成果要求'))
  const snapshot = JSON.stringify(state.tasks)
  state = execute(state, 'luo', { type: 'generate' })
  assert.equal(state.tasks.length, 6)
  for (const item of [...state.templates])
    state = execute(state, 'luo', { type: 'template', template: { ...item, active: false }, expectedVersion: item.version })
  assert.equal(JSON.stringify(state.tasks), snapshot)
  state = execute(state, 'luo', { type: 'advance' })
  assert.equal(state.tasks.length, 6)
})
await check('提醒与扣分：新工作绑定新参数，旧工作保留快照，提醒阈值真实变化', () => {
  let state = createCleanDemoSeed()
  state.templates = []
  state = execute(state, 'chen', { type: 'create', draft: draft() })
  const old = state.tasks.at(-1).id
  state = execute(state, 'luo', { type: 'rules', dailyPenalty: 2, penaltyCap: 8, reminderHours: 48, expectedVersion: 1 })
  state = execute(state, 'chen', { type: 'create', draft: draft() })
  const current = state.tasks.at(-1).id
  assert.equal(task(state, old).reminderHours, 24)
  assert.equal(task(state, current).reminderHours, 48)
  assert.equal(task(state, old).penaltyDaily, 1)
  assert.equal(task(state, current).penaltyDaily, 2)
  state = execute(state, 'luo', { type: 'generate' })
  assert.ok(!state.notices.some((n) => n.taskId === old))
  assert.ok(state.notices.some((n) => n.taskId === current))
  assert.equal(state.rules.version, 2)
  assert.equal(state.configChanges.at(-1).section, 'rules')
})
await check('权限与版本：仅HR配置，封账核对只读，非法参数及旧版本覆盖拒绝', () => {
  const source = createCleanDemoSeed()
  const text = JSON.stringify(source)
  for (const actor of ['lin', 'chen', 'li', 'wang'])
    assert.throws(() => execute(source, actor, { type: 'catalog', catalog: { ...catalog(source, 'c2'), active: true } }))
  assert.throws(() => execute(source, 'luo', { type: 'rules', dailyPenalty: Infinity, penaltyCap: 10, reminderHours: 48 }))
  assert.throws(() => execute(source, 'luo', { type: 'rules', dailyPenalty: 1, penaltyCap: 5, reminderHours: 200 }))
  const updated = execute(source, 'luo', { type: 'rules', dailyPenalty: 2, penaltyCap: 10, reminderHours: 48, expectedVersion: 1 })
  assert.throws(() => execute(updated, 'luo', { type: 'rules', dailyPenalty: 3, penaltyCap: 12, reminderHours: 12, expectedVersion: 1 }))
  for (const status of ['review', 'sealed']) {
    const locked = structuredClone(source)
    locked.period.status = status
    assert.throws(() => execute(locked, 'luo', { type: 'rules', dailyPenalty: 1, penaltyCap: 5, reminderHours: 12 }))
  }
  assert.equal(JSON.stringify(source), text)
})
await check('本地备份：配置版本和发布前后参数可恢复，非法快照及发布人被拒绝', () => {
  let state = execute(createCleanDemoSeed(), 'luo', { type: 'rules', dailyPenalty: 2, penaltyCap: 8, reminderHours: 48 })
  const memory = new Map()
  globalThis.localStorage = { getItem: (k) => memory.get(k) || null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) }
  saveDemo(state)
  assert.deepEqual(loadDemo().state, state)
  assert.equal(loadDemo().state.tasks.length, 0)
  const corrupt = structuredClone(state)
  corrupt.configChanges[0].by = 'lin'
  assert.throws(() => validateBackup(corrupt))
  state = execute(state, 'chen', { type: 'create', draft: draft() })
  const invalid = structuredClone(state)
  invalid.tasks[0].catalogSnapshot.min = 10
  assert.throws(() => validateBackup(invalid))
})
await check('配置界面：目录与模板有编辑启停，提醒有预览，发布成功回调，默认工作量及评分口径取配置', async () => {
  const settings = await readFile(resolve(web, 'src/components/performance/SettingsPanel.vue'), 'utf8')
  const catalogUi = await readFile(resolve(web, 'src/components/performance/CatalogSettings.vue'), 'utf8')
  const rulesUi = await readFile(resolve(web, 'src/components/performance/RulesSettings.vue'), 'utf8')
  const taskUi = await readFile(resolve(web, 'src/components/performance/TaskEditor.vue'), 'utf8')
  assert.ok(settings.includes('考核方案与量表') && settings.includes('ConfigurationHistory'))
  assert.ok(!settings.includes('只读示例目录'))
  assert.ok(catalogUi.includes('新增目录') && catalogUi.includes('expectedVersion'))
  assert.ok(rulesUi.includes('reminderHours') && rulesUi.includes('本次发布效果'))
  assert.ok(taskUi.includes('selectedCatalog?.points'))
  assert.ok((await readFile(resolve(web, 'src/views/performance/PerformanceWorkspace.vue'), 'utf8')).includes('selected.value?.catalogSnapshot'))
})
console.log(`CONFIGURATION_CHECK ${count}/8 groups passed`)
