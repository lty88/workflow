import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
const web = resolve(process.argv[2] || resolve(dirname(fileURLToPath(import.meta.url)), '..'))
/**
 * 编译局部业务模块，不启动应用或浏览器。
 * @param file 模块绝对路径
 * @param replacements 导入地址映射
 * @returns 可导入的模块地址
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
const { canReadEvaluation } = await import(collaborationUrl)
const configurationUrl = await moduleUrl(resolve(web, 'src/performance/configuration.ts'), { './seed': seedUrl })
const engineUrl = await moduleUrl(resolve(web, 'src/performance/engine.ts'), {
  './organization': organizationUrl,
  './collaboration': collaborationUrl,
  './configuration': configurationUrl,
})
const { execute, personById, canViewWork, actionsFor, visiblePeople } = await import(engineUrl)
const { workActivities, visibleWorkHistory, activitiesForScope, reminderActivities, groupActivities, activityTime } = await import(
  await moduleUrl(resolve(web, 'src/performance/activity.ts'), {
    './engine': engineUrl,
    './collaboration': collaborationUrl,
    './organization': organizationUrl,
  })
)
const migrationUrl = await moduleUrl(resolve(web, 'src/performance/migration.ts'), { './seed': seedUrl })
const storageUrl = await moduleUrl(resolve(web, 'src/performance/storage.ts'), { './seed': seedUrl, './migration': migrationUrl })
const { validateBackup, STORAGE_KEY } = await import(storageUrl)
let count = 0
/**
 * 执行一组授权动态断言并记录字面结果。
 * @param name 校验组名称
 * @param action 局部断言函数
 */
async function check(name, action) {
  try {
    await action()
    count++
    console.log(`PASS ${name}`)
  } catch (error) {
    console.error(`FAIL ${name}: ${error.stack || error}`)
    process.exitCode = 1
  }
}
/**
 * 创建空白夹具和一个跨技术、市场的显式项目组，不修改浏览器数据。
 * @returns 有项目授权但没有任何工作的隔离状态
 */
function projectState() {
  return execute(createCleanDemoSeed(), 'li', { type: 'save-project', project: { name: '跨部门交付项目', members: ['chen', 'lin', 'yun', 'su'] } })
}
/**
 * 返回一份技术任务输入，可覆盖共享范围或参与人。
 * @param patch 要覆盖的任务字段
 * @returns 独立任务输入
 */
function draft(patch = {}) {
  return {
    title: '权限动态测试',
    kind: 'project',
    owners: ['lin'],
    department: '技术研发部',
    due: '2026-12-07T18:00:00+08:00',
    description: '交付需求',
    criteria: '成果可核对',
    catalogId: 'c2',
    points: 20,
    priority: 'normal',
    publish: true,
    ...patch,
  }
}
/**
 * 获取夹具任务。
 * @param state 测试状态
 * @param id 工作编号
 * @returns 测试事项
 */
function task(state, id) {
  const item = state.tasks.find((t) => t.id === id)
  assert.ok(item)
  return item
}
await check('项目组：成员跨部门看工作动态，非成员隔离，旁观可讨论但不能代办或看个人绩效', () => {
  let state = projectState()
  const projectId = state.projects[0].id
  state = execute(state, 'chen', { type: 'create', draft: draft({ projectId, visibility: 'project' }) })
  const id = state.tasks.at(-1).id
  for (const actor of ['yun', 'su']) {
    assert.ok(canViewWork(state, personById(state, actor), task(state, id)))
    assert.ok(workActivities(state, personById(state, actor)).some((entry) => entry.taskId === id))
    assert.ok(actionsFor(state, personById(state, actor), task(state, id)).some((a) => a.value === 'comment'))
    assert.ok(!actionsFor(state, personById(state, actor), task(state, id)).some((a) => ['submit', 'accept', 'score', 'cancel'].includes(a.value)))
    assert.ok(!canReadEvaluation(state, personById(state, actor), task(state, id)))
  }
  assert.ok(!canViewWork(state, personById(state, 'qiao'), task(state, id)))
  assert.deepEqual(visiblePeople(state, personById(state, 'su')), ['su'])
  state = execute(state, 'su', { type: 'comment', id, reason: '市场已核对交付范围' })
  assert.ok(workActivities(state, personById(state, 'yun')).some((entry) => entry.action === '工作讨论' && entry.detail === '市场已核对交付范围'))
})
await check('部门与多人任务：私有工作不自动开放同部门，显式部门共享及同组成员可读', () => {
  let state = createCleanDemoSeed()
  state = execute(state, 'chen', { type: 'create', draft: draft() })
  assert.ok(!canViewWork(state, personById(state, 'yun'), state.tasks.at(-1)))
  state = execute(state, 'chen', { type: 'create', draft: draft({ visibility: 'department' }) })
  assert.ok(canViewWork(state, personById(state, 'yun'), state.tasks.at(-1)))
  assert.ok(!canViewWork(state, personById(state, 'su'), state.tasks.at(-1)))
  state = execute(state, 'chen', { type: 'create', draft: draft({ owners: ['lin', 'yun'] }) })
  assert.ok(canViewWork(state, personById(state, 'yun'), state.tasks.at(-2)))
})
await check('协同：指定旁观成员可看跨部门更新和讨论，无关人和办理动作仍隔离', () => {
  let state = execute(createCleanDemoSeed(), 'su', { type: 'create', draft: draft({ kind: 'collaboration', catalogId: 'c3', participants: ['yun'] }) })
  const id = state.tasks[0].id
  assert.ok(canViewWork(state, personById(state, 'yun'), state.tasks[0]))
  assert.ok(!canViewWork(state, personById(state, 'qiao'), state.tasks[0]))
  assert.throws(() => execute(state, 'yun', { type: 'receive', id, reason: '不能代替责任人' }))
  state = execute(state, 'chen', { type: 'receive', id })
  assert.ok(
    workActivities(state, personById(state, 'yun')).some(
      (entry) => entry.action === '接收协同' && entry.fromStatus === 'pending' && entry.toStatus === 'active'
    )
  )
})
await check('敏感脱敏：动态及详情历史隐藏旁观者的评价正文，原责任人仍可查', () => {
  let state = projectState()
  const projectId = state.projects[0].id
  state = execute(state, 'chen', { type: 'create', draft: draft({ projectId }) })
  const id = state.tasks[0].id
  state = execute(state, 'lin', { type: 'progress', id, progress: 40, text: '接口联调进展' })
  state = execute(state, 'lin', { type: 'submit', id, text: '完成交付', files: [] })
  state = execute(state, 'chen', { type: 'accept', id })
  state = execute(state, 'chen', { type: 'score', id, amount: 0, values: [110, 110, 110, 110, 110], reason: '敏感评价正文XYZ' })
  const observer = workActivities(state, personById(state, 'su'))
  assert.ok(observer.some((entry) => entry.action === '评价赋分'))
  assert.ok(!JSON.stringify(observer).includes('敏感评价正文XYZ'))
  assert.ok(!JSON.stringify(visibleWorkHistory(state, personById(state, 'yun'), task(state, id))).includes('敏感评价正文XYZ'))
  assert.ok(JSON.stringify(visibleWorkHistory(state, personById(state, 'chen'), task(state, id))).includes('敏感评价正文XYZ'))
  assert.equal(observer[0].action, '评价赋分')
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(state))), state)
})
await check('项目权限：普通员工不能建组，部门主管不能跨部门授权，移除旁观成员即时失去动态', () => {
  assert.throws(() => execute(createCleanDemoSeed(), 'lin', { type: 'save-project', project: { name: '越权组', members: ['su'] } }))
  assert.throws(() => execute(createCleanDemoSeed(), 'chen', { type: 'save-project', project: { name: '跨部门越权', members: ['lin', 'su'] } }))
  let state = projectState()
  const project = state.projects[0]
  state = execute(state, 'chen', { type: 'create', draft: draft({ projectId: project.id }) })
  const id = state.tasks[0].id
  state = execute(state, 'li', { type: 'save-project', project: { id: project.id, name: project.name, members: ['chen', 'lin', 'su'] } })
  assert.ok(!canViewWork(state, personById(state, 'yun'), task(state, id)))
  assert.deepEqual(workActivities(state, personById(state, 'yun')), [])
  assert.ok(canViewWork(state, personById(state, 'lin'), task(state, id)))
  assert.throws(() =>
    execute(state, 'qiao', { type: 'create', draft: draft({ kind: 'self', owners: [], catalogId: 'c1', department: '行政人事部', projectId: project.id }) })
  )
})
await check('回收站与备份：删除记录不进动态，恢复后历史回归，非法成员或项目引用拒绝', () => {
  let state = projectState()
  const projectId = state.projects[0].id
  state = execute(state, 'chen', { type: 'create', draft: draft({ projectId }) })
  const id = state.tasks[0].id
  state = execute(state, 'chen', { type: 'withdraw', id, reason: '暂缓' })
  state = execute(state, 'chen', { type: 'delete', id, reason: '移入回收站' })
  assert.deepEqual(workActivities(state, personById(state, 'li')), [])
  state = execute(state, 'chen', { type: 'restore', id, reason: '恢复记录' })
  assert.ok(workActivities(state, personById(state, 'su')).some((entry) => entry.action === '恢复记录'))
  const corrupt = structuredClone(state)
  corrupt.projects[0].members.push('missing')
  assert.throws(() => validateBackup(corrupt))
  const broken = structuredClone(state)
  broken.tasks[0].projectId = 'missing'
  assert.throws(() => validateBackup(broken))
})
await check('跨标签页同步：自动刷新授权动态，不切换身份；忽略其他命名空间，异常输入不覆盖', async () => {
  const memory = new Map([[STORAGE_KEY, JSON.stringify(createCleanDemoSeed())]])
  globalThis.localStorage = { getItem: (k) => memory.get(k) || null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) }
  const listeners = new Map()
  const oldWindow = globalThis.window
  globalThis.window = { addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: (name) => listeners.delete(name) }
  try {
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
    store.switchActor('yun')
    let remote = projectState()
    remote = execute(remote, 'chen', { type: 'create', draft: draft({ projectId: remote.projects[0].id }) })
    const raw = JSON.stringify(remote)
    memory.set(STORAGE_KEY, raw)
    listeners.get('storage')({ key: STORAGE_KEY, newValue: raw })
    assert.equal(store.actorId, 'yun')
    assert.equal(workActivities(store.state, store.actor).length, 1)
    const before = JSON.stringify(store.state)
    listeners.get('storage')({ key: 'other', newValue: '{}' })
    assert.equal(JSON.stringify(store.state), before)
    listeners.get('storage')({ key: STORAGE_KEY, newValue: '{bad' })
    assert.equal(JSON.stringify(store.state), before)
    assert.ok(store.warning)
    store.$dispose()
    assert.equal(listeners.size, 0)
  } finally {
    if (oldWindow === undefined) delete globalThis.window
    else globalThis.window = oldWindow
  }
})
await check('入口整合：动态保留工作台区块，项目组独立导航且直接展示项目及成员', async () => {
  const root = await readFile(resolve(web, 'src/views/performance/PerformanceWorkspace.vue'), 'utf8')
  const dashboard = await readFile(resolve(web, 'src/components/performance/PerformanceDashboard.vue'), 'utf8')
  const panel = await readFile(resolve(web, 'src/components/performance/ActivityPanel.vue'), 'utf8')
  const drawer = await readFile(resolve(web, 'src/components/performance/ActivityDrawer.vue'), 'utf8')
  assert.ok(!root.includes("key: 'activity'"))
  assert.ok(!root.includes("page === 'activity'"))
  assert.ok(dashboard.includes('<ActivityPanel'))
  assert.ok(panel.includes('提醒与动态') && panel.includes('查看全部'))
  assert.match(panel, /slice\(0, 8\)/)
  assert.ok(!panel.includes('NTimeline') && !panel.includes('NSelect') && !panel.includes('我的项目组'))
  assert.ok(drawer.includes('NDatePicker') && drawer.includes('NSelect'))
  assert.ok(root.includes('<ProjectGroupManager'))
  assert.ok(root.includes("key: 'projects'"))
  assert.ok(root.includes("page === 'projects'"))
  const projectUi = await readFile(resolve(web, 'src/components/performance/ProjectGroupManager.vue'), 'utf8')
  assert.ok(!projectUi.includes('NDrawer'))
  assert.ok(projectUi.includes('项目协作空间') && projectUi.includes('项目组目录') && projectUi.includes('<WorkList'))
  const workSection = root.split("page === 'work'")[1].split("page === 'recycle'")[0]
  assert.ok(!workSection.includes('ProjectGroupManager'))
})
await check('紧凑范围与提醒：所有筛选沿用原权限，本人提醒过滤失权和删除记录', () => {
  let state = projectState()
  const projectId = state.projects[0].id
  state = execute(state, 'chen', { type: 'create', draft: draft({ projectId }) })
  const id = state.tasks[0].id
  const actor = personById(state, 'yun')
  assert.equal(activitiesForScope(state, actor, 'all').length, 1)
  assert.equal(activitiesForScope(state, actor, 'mine').length, 0)
  assert.equal(activitiesForScope(state, actor, 'project').length, 1)
  assert.equal(activitiesForScope(state, actor, 'department').length, 1)
  assert.equal(activitiesForScope(state, actor, 'collaboration').length, 0)
  for (const scope of ['all', 'mine', 'project', 'department', 'collaboration'])
    assert.deepEqual(activitiesForScope(state, personById(state, 'qiao'), scope), [])
  state.notices = [
    { id: 'N1', taskId: id, userId: 'yun', title: '请关注交付', at: state.clock },
    { id: 'N2', taskId: id, userId: 'qiao', title: '无权提醒', at: state.clock },
  ]
  assert.equal(reminderActivities(state, actor).length, 1)
  assert.deepEqual(reminderActivities(state, personById(state, 'qiao')), [])
  state = execute(state, 'chen', { type: 'withdraw', id, reason: '暂缓' })
  state = execute(state, 'chen', { type: 'delete', id, reason: '移入回收站' })
  assert.deepEqual(reminderActivities(state, actor), [])
})
await check('日期分组：使用上海日期区分今天昨天，行内只显示时分且不修改输入记录', () => {
  const state = projectState()
  const created = execute(state, 'chen', { type: 'create', draft: draft({ projectId: state.projects[0].id }) })
  const entry = workActivities(created, personById(created, 'yun'))[0]
  const entries = [
    { ...entry, at: '2026-12-01T16:20:00Z' },
    { ...entry, id: 'old1', at: '2026-12-01T15:50:00Z' },
    { ...entry, id: 'old2', at: '2026-11-29T10:00:00+08:00' },
  ]
  const original = JSON.stringify(entries)
  assert.deepEqual(
    groupActivities(entries, '2026-12-02T09:00:00+08:00').map((group) => group.label),
    ['今天', '昨天', '2026-11-29']
  )
  assert.equal(activityTime(entries[0].at), '00:20')
  assert.equal(JSON.stringify(entries), original)
})
console.log(`ACTIVITY_CHECK ${count}/10 groups passed`)
