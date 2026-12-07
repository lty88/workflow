import type { DemoState, WorkItem, WorkKind, WorkStatus } from './types'
export const roleLabels = { employee: '员工', manager: '部门负责人', leader: '分管领导', gm: '总经理', hr: 'HR 管理员' }
export const trackLabels = { function: '职能条线', market: '市场条线', research: '研发 / 设计 / 教科研' }
export const kindLabels = { routine: '例行工作', plan: '市场计划', project: '专项任务', collaboration: '跨部门协同', self: '自发工作' }
export const statusLabels = {
  pending: '待确认',
  open: '待领取',
  active: '进行中',
  submitted: '待验收',
  evaluating: '待评价',
  scoring: '待赋分',
  done: '已完成',
  cancelled: '已取消',
  withdrawn: '已撤回',
}
export const dimensions = ['完成时效', '完成质量', '配合度', '工作态度', '工作难度']
export const groups = ['岗位核心职责', '专项任务', '跨部门协同', '客户服务', '学习成长', '组织贡献', '日常规范', '重大失职']
/**
 * 创建技术研发、市场运营、行政人事三个部门的隔离演示数据，研发仅设前端1、后端1和主管。
 * @returns 包含三条线、五类角色、任务与示例账本的初始状态
 */
export function createDemoSeed(): DemoState {
  const state: DemoState = {
    schema: 4,
    departments: [
      { id: 'company', name: '公司', parentId: '', managerId: 'wang', leaderId: '', track: 'all' },
      { id: 'research', name: '技术研发部', parentId: 'company', managerId: 'chen', leaderId: 'li', track: 'research' },
      { id: 'market', name: '市场运营部', parentId: 'company', managerId: 'zhou', leaderId: 'li', track: 'market' },
      { id: 'administration', name: '行政人事部', parentId: 'company', managerId: 'he', leaderId: 'admin-leader', track: 'function' },
    ],
    revision: 0,
    clock: '2026-12-02T09:00:00+08:00',
    people: [
      {
        id: 'lin',
        name: '技术研发部前端1',
        account: 'research.employee1',
        role: 'employee',
        department: '技术研发部',
        track: 'research',
        manager: 'chen',
        scope: [],
        active: true,
      },
      {
        id: 'su',
        name: '市场运营部员工1',
        account: 'market.employee1',
        role: 'employee',
        department: '市场运营部',
        track: 'market',
        manager: 'zhou',
        scope: [],
        active: true,
      },
      {
        id: 'qiao',
        name: '行政人事部员工1',
        account: 'administration.employee1',
        role: 'employee',
        department: '行政人事部',
        track: 'function',
        manager: 'he',
        scope: [],
        active: true,
      },
      {
        id: 'yun',
        name: '技术研发部后端1',
        account: 'research.employee2',
        role: 'employee',
        department: '技术研发部',
        track: 'research',
        manager: 'chen',
        scope: [],
        active: true,
      },
      {
        id: 'chen',
        name: '技术研发部主管',
        account: 'research.manager',
        role: 'manager',
        department: '技术研发部',
        track: 'research',
        manager: 'li',
        scope: ['技术研发部'],
        active: true,
      },
      {
        id: 'zhou',
        name: '市场运营部主管',
        account: 'market.manager',
        role: 'manager',
        department: '市场运营部',
        track: 'market',
        manager: 'li',
        scope: ['市场运营部'],
        active: true,
      },
      {
        id: 'he',
        name: '行政人事部主管',
        account: 'administration.manager',
        role: 'manager',
        department: '行政人事部',
        track: 'function',
        manager: 'admin-leader',
        scope: ['行政人事部'],
        active: true,
      },
      {
        id: 'li',
        name: '业务分管领导',
        account: 'business.leader',
        role: 'leader',
        department: '管理层',
        track: 'function',
        manager: 'wang',
        scope: ['技术研发部', '市场运营部'],
        active: true,
      },
      { id: 'wang', name: '公司总经理', account: 'company.gm', role: 'gm', department: '管理层', track: 'function', manager: '', scope: [], active: true },
      {
        id: 'luo',
        name: '公司HR管理员',
        account: 'company.hr',
        role: 'hr',
        department: '行政人事部',
        track: 'function',
        manager: 'he',
        scope: [],
        active: true,
      },
      {
        id: 'market-2',
        name: '市场运营部员工2',
        account: 'market.employee2',
        role: 'employee',
        department: '市场运营部',
        track: 'market',
        manager: 'zhou',
        scope: [],
        active: true,
      },
      {
        id: 'admin-2',
        name: '行政人事部员工2',
        account: 'administration.employee2',
        role: 'employee',
        department: '行政人事部',
        track: 'function',
        manager: 'he',
        scope: [],
        active: true,
      },
      {
        id: 'admin-leader',
        name: '职能分管领导',
        account: 'administration.leader',
        role: 'leader',
        department: '管理层',
        track: 'function',
        manager: 'wang',
        scope: ['行政人事部'],
        active: true,
      },
      {
        id: 'old',
        name: '市场运营部停用员工',
        account: 'market.disabled',
        role: 'employee',
        department: '市场运营部',
        track: 'market',
        manager: 'zhou',
        scope: [],
        active: false,
      },
    ],
    tasks: [],
    ledger: [],
    appeals: [],
    notices: [],
    catalogs: [
      { id: 'c1', group: groups[0]!, category: '岗位职责事项', name: '日常岗位履职', track: 'function', points: 0, min: -5, max: 20 },
      { id: 'c2', group: groups[1]!, category: '产品与技术交付', name: '标准研发交付', track: 'research', points: 20, min: 0, max: 100 },
      { id: 'c3', group: groups[2]!, category: '协作交付', name: '跨部门成果支持', track: 'all', points: 10, min: -5, max: 20 },
      { id: 'c4', group: groups[0]!, category: '市场目标执行', name: '计划与结果履约', track: 'market', points: 0, min: -5, max: 20 },
      { id: 'c5', group: groups[4]!, category: '经验沉淀', name: '知识分享与改进', track: 'all', points: 10, min: -5, max: 20 },
    ],
    templates: [
      { id: 't1', name: '行政日常工作记录', kind: 'routine', department: '行政人事部', catalogId: 'c1', frequency: 'daily', active: true, version: 1 },
      { id: 't2', name: '周工作计划', kind: 'routine', department: '行政人事部', catalogId: 'c1', frequency: 'weekly', active: true, version: 1 },
      { id: 't3', name: '月度工作小结', kind: 'routine', department: '行政人事部', catalogId: 'c1', frequency: 'monthly', active: true, version: 1 },
    ],
    rules: { version: 1, dailyPenalty: 1, penaltyCap: 5, reminderHours: 24 },
    period: { month: '2026-12', status: 'open', confirmations: [], snapshots: [] },
  }
  // 停用旧拆分部门的测试身份，仅保留历史账本、成果和快照引用，不进入身份选择器。
  for (const team of ['frontend', 'backend', 'quality']) {
    const oldName = { frontend: '前端研发部', backend: '后端研发部', quality: '测试研发部' }[team]!
    state.people.push({
      id: `${team}-manager`,
      name: `${oldName}主管（历史）`,
      account: `${team}.manager`,
      role: 'manager',
      department: '技术研发部',
      track: 'research',
      manager: 'li',
      scope: [],
      active: false,
    })
    for (const index of [1, 2])
      state.people.push({
        id: `${team}-${index}`,
        name: `${oldName}员工${index}（历史）`,
        account: `${team}.employee${index}`,
        role: 'employee',
        department: '技术研发部',
        track: 'research',
        manager: 'chen',
        scope: [],
        active: false,
      })
  }
  /**
   * 向演示状态加入拥有完整来源和历史的任务。
   * @param id 固定任务标识
   * @param title 工作标题
   * @param kind 业务类型
   * @param owner 执行成员
   * @param status 初始状态
   * @param due 截止时间
   * @param creator 发起成员
   * @returns 新增的演示任务
   */
  function task(id: string, title: string, kind: WorkKind, owner: string, status: WorkStatus, due: string, creator = 'chen'): WorkItem {
    const person = state.people.find((p) => p.id === owner)
    const catalogId = kind === 'routine' ? 'c1' : kind === 'plan' ? 'c4' : kind === 'collaboration' ? 'c3' : 'c2'
    const result: WorkItem = {
      id,
      title,
      kind,
      status,
      owner,
      creator,
      reviewer: person?.manager || 'chen',
      department: person?.department || '技术研发部',
      catalogId,
      penaltyDaily: 1,
      penaltyCap: 5,
      points: state.catalogs.find((c) => c.id === catalogId)!.points,
      ruleVersion: 1,
      due,
      originalDue: due,
      createdAt: '2026-12-01T09:00:00+08:00',
      description: '围绕本月重点工作，明确责任、记录过程，并沉淀可复用成果。',
      criteria: '按约定范围交付可核对的成果，说明完成情况并提供必要佐证。',
      progress: status === 'done' || status === 'scoring' || status === 'submitted' ? 100 : status === 'active' ? 45 : 0,
      priority: 'normal',
      groupId: '',
      generationKey: '',
      submissions: [],
      evaluations: [],
      history: [{ at: '2026-12-01T09:00:00+08:00', by: creator, action: '创建工作', detail: '规则 V1 · 演示数据' }],
    }
    if (['done', 'scoring', 'submitted'].includes(status))
      result.submissions.push({
        at: '2026-12-01T17:00:00+08:00',
        by: owner,
        text: '已完成约定成果，关键结果与核对清单已整理，请验收。',
        files: ['成果核对清单.pdf（模拟附件）'],
      })
    state.tasks.push(result)
    return result
  }
  task('P001', '绩效平台 · 工作台交互设计', 'project', 'lin', 'active', '2026-12-04T18:00:00+08:00').priority = 'high'
  task('P002', '组件规范与交付清单', 'project', 'lin', 'submitted', '2026-12-03T18:00:00+08:00')
  task('P003', '活动报名数据分析支持', 'collaboration', 'lin', 'pending', '2026-12-05T18:00:00+08:00', 'su')
  task('P004', '协同需求 · 宣传素材制作', 'collaboration', 'yun', 'evaluating', '2026-12-03T18:00:00+08:00', 'su')
  task('P005', '研究成果资料整理', 'project', '', 'open', '2026-12-07T18:00:00+08:00')
  task('P006', '12月2日客户跟进与复盘', 'plan', 'su', 'active', '2026-12-02T18:00:00+08:00', 'su')
  task('P007', '员工档案与入职资料核对', 'routine', 'qiao', 'active', '2026-12-02T18:00:00+08:00', 'he')
  task('P008', '11月项目经验沉淀', 'self', 'yun', 'pending', '2026-12-08T18:00:00+08:00', 'yun')
  task('P009', '季度活动资源梳理', 'project', 'su', 'active', '2026-12-01T18:00:00+08:00', 'zhou')
  task('P010', '发布页性能优化', 'project', 'lin', 'done', '2026-12-02T18:00:00+08:00').evaluations.push({
    by: 'chen',
    side: 'provider',
    values: [110, 110, 110, 110, 110],
    reason: '成果验收通过，五维均值110',
  })
  task('P011', '组织档案规范化', 'routine', 'qiao', 'done', '2026-12-02T18:00:00+08:00', 'he')
  task('P012', '市场运营部员工2 · 客户走访计划', 'plan', 'market-2', 'active', '2026-12-04T18:00:00+08:00', 'zhou')
  task('P013', '行政人事部员工2 · 办公物资盘点', 'routine', 'admin-2', 'active', '2026-12-04T18:00:00+08:00', 'he')
  state.ledger.push(
    {
      id: 'L001',
      userId: 'lin',
      taskId: 'P010',
      type: 'workload',
      amount: 20,
      factor: 1.1,
      reason: '成果验收通过，五维平均110，K=1.10',
      by: 'chen',
      at: state.clock,
      period: '2026-12',
      ruleVersion: 1,
      key: 'score:P010',
    },
    {
      id: 'L002',
      userId: 'qiao',
      taskId: 'P011',
      type: 'adjustment',
      amount: 10,
      factor: 1,
      reason: '提前整理部门资料，超出预期',
      by: 'he',
      at: state.clock,
      period: '2026-12',
      ruleVersion: 1,
      key: 'routine:P011',
    }
  )
  return state
}

/**
 * 创建可独立测试的空白业务状态，保留组织账号、目录、模板、规则与模拟时钟。
 * @param source 清理前状态，缺省使用预置组织；不会修改传入对象
 * @returns 无工作、积分、申诉、提醒、回收站或封账快照的测试状态
 */
export function createCleanDemoSeed(source: DemoState = createDemoSeed()): DemoState {
  const state = structuredClone(source)
  state.testMode = 'clean-v1'
  state.revision++
  state.tasks = []
  state.ledger = []
  state.appeals = []
  state.notices = []
  state.period = { month: state.period.month, status: 'open', confirmations: [], snapshots: [] }
  return state
}
