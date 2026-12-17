import { prepareAssignment, assignmentPeers, canClaimAssignment, canAllocateAssignment } from './assignment'
import { operationalPeriod, operationalMonth } from './period'
import { executeRemedy, responsibleFor, graceDeadline } from './remedy'
import { availablePolicies, defaultPolicies, policyFor, taskPolicy, policyFactor, convertedScore, publishPolicy } from './policy'
import { managedDepartments, visibleMemberIds } from './organization'
import { publishCatalog, publishRules, publishTemplate } from './configuration'
import { accessibleProjects, canManageProject, canViewSharedWork } from './collaboration'
import type { ActionOption, DemoCommand, DemoState, LedgerEntry, Person, PersonMetric, WorkItem, WorkStatus } from './types'
const day = 86_400_000
const actionLabels: Record<string, string> = {
  claim: '领取任务',
  receive: '接收协同',
  'approve-self': '确认自发工作',
  cancel: '取消事项',
  withdraw: '撤回工作',
  reissue: '重新发布',
  'withdraw-submission': '撤回成果提交',
  delete: '移入回收站',
  restore: '恢复记录',
  comment: '工作讨论',
  submit: '提交成果',
  return: '退回补充',
  accept: '验收通过',
  extend: '申请延期',
  'extension-approve': '同意延期',
  'extension-reject': '拒绝延期',
  evaluate: '提交协同评价',
  score: '评价赋分',
  reverse: '反向评价需求方',
  'score-reverse': '需求方贡献赋分',
}
/**
 * 获取当前有效演示成员。
 * @param state 演示状态
 * @param id 人员标识
 * @returns 在职成员
 */
export function personById(state: DemoState, id: string): Person {
  const person = state.people.find((p) => p.id === id && p.active)
  if (!person) throw new Error('成员不存在或已停用')
  return person
}
/**
 * 读取成员显示名称，保留历史停用成员。
 * @param state 演示状态
 * @param id 人员标识
 * @returns 显示名称
 */
export function personName(state: DemoState, id: string): string {
  return state.people.find((p) => p.id === id)?.name || '未指派'
}
/**
 * 按角色计算绩效可见成员，不扩大跨部门协同的账本权限。
 * @param state 演示状态
 * @param actor 当前成员
 * @returns 可见成员标识
 */
export function visiblePeople(state: DemoState, actor: Person): string[] {
  return visibleMemberIds(state, actor)
}
/**
 * 依据原责任关系、显式协同、部门公开及项目成员资格判断工作可见性，不扩展积分或办理权限。
 * @param state 演示状态
 * @param actor 当前成员
 * @param task 工作事项
 * @returns 是否可查看
 */
export function canViewWork(state: DemoState, actor: Person, task: WorkItem): boolean {
  if (!actor.active) return false
  return (
    canViewSharedWork(state, actor, task) ||
    task.owner === actor.id ||
    task.creator === actor.id ||
    task.reviewer === actor.id ||
    (task.kind === 'collaboration' && state.people.find((p) => p.id === task.creator)?.manager === actor.id) ||
    visiblePeople(state, actor).includes(task.owner) ||
    managedDepartments(state, actor).includes(task.department) ||
    ['gm', 'hr'].includes(actor.role) ||
    (task.status === 'open' && task.department === actor.department)
  )
}
/**
 * 计算固定时区日期，避免浏览器或运行主机时区改变账期。
 * @param value ISO时间
 * @returns 上海日期
 */
export function dateKey(value: string): string {
  return new Date(new Date(value).getTime() + 8 * 3_600_000).toISOString().slice(0, 10)
}
/**
 * 计算展示用五维均值。
 * @param values 五个80至120的维度值
 * @returns 平均评价系数
 */
export function evaluationFactor(values: number[]): number {
  if (values.length !== 5 || values.some((v) => !Number.isFinite(v) || v < 80 || v > 120)) throw new Error('五个评价维度必须在80至120之间')
  return values.reduce((a, b) => a + b, 0) / 500
}
/**
 * 按周期绑定方案汇总W、I、K、Δ和S；旧周期保留兼容计算，不把量纲相加。
 * @param state 演示状态
 * @param userId 成员标识
 * @returns 该成员当期指标
 */
export function metricFor(state: DemoState, userId: string): PersonMetric {
  const person = personById(state, userId)
  const entries = state.ledger.filter((e) => e.userId === userId && e.period === state.period.month)
  const work = entries.filter((e) => e.type === 'workload')
  const effective = work.filter((e) => e.amount > 0 && !e.reverses && !work.some((other) => other.reverses === e.id))
  const workload = work.reduce((sum, e) => sum + e.amount, 0)
  const factor = effective.length ? effective.reduce((sum, e) => sum + e.factor, 0) / effective.length : null
  const adjustment = entries.filter((e) => e.type === 'adjustment').reduce((sum, e) => sum + e.amount, 0)
  const periodPolicy = state.period.policies?.find((p) => p.track === person.track)
  const weightedWorkload = effective.reduce((sum, e) => sum + e.amount * (periodPolicy?.weightedWorkload === false ? 1 : e.factor), 0)
  const denominator = effective.reduce((sum, e) => sum + (periodPolicy?.average === 'workload' ? e.amount : 1), 0)
  const configuredFactor = denominator
    ? effective.reduce((sum, e) => sum + e.factor * (periodPolicy?.average === 'workload' ? e.amount : 1), 0) / denominator
    : null
  const score = periodPolicy
    ? convertedScore(configuredFactor, adjustment, periodPolicy)
    : person.track === 'research'
      ? factor === null
        ? null
        : factor * 100
      : 100 + adjustment
  return {
    userId,
    name: person.name,
    department: person.department,
    track: person.track,
    workload,
    weightedWorkload,
    factor: periodPolicy ? configuredFactor : factor,
    adjustment,
    score,
    explanation: periodPolicy
      ? `${periodPolicy.name} V${periodPolicy.version} · ${periodPolicy.average === 'equal' ? '任务等权' : '工作量加权'} · ${periodPolicy.track === 'research' ? (periodPolicy.conversion === 'multiply' ? 'K × ' + periodPolicy.multiplier : '系数区间映射') : '基础分 ' + periodPolicy.base} · 调整${periodPolicy.includeAdjustment ? '纳入' : '单列'}`
      : '旧Demo规则快照：W单列、五维等权、研发S=100K/职能市场100+Δ',
  }
}
/**
 * 标识尚在执行责任段的超时事项。
 * @param state 演示状态
 * @param task 工作事项
 * @returns 是否超时
 */
export function isOverdue(state: DemoState, task: WorkItem): boolean {
  return (
    !task.deletion &&
    ['active', 'pending', 'open', 'submitted', 'evaluating', 'scoring'].includes(task.status) &&
    new Date(task.due).getTime() < new Date(state.clock).getTime()
  )
}
/**
 * 按实际执行与计分证据判断撤回和回收站资格；延期/讨论不等同于待确认自发工作的开工。
 * @param state 当前绩效状态，供检查计分关联
 * @param actor 当前有效成员
 * @param task 当前事项，回收站内仅允许授权恢复
 * @returns 当前身份符合状态及证据约束的生命周期动作
 */
function lifecycleActions(state: DemoState, actor: Person, task: WorkItem): ActionOption[] {
  const creator = task.creator === actor.id
  const manager = task.reviewer === actor.id && task.owner !== actor.id
  const accounted = state.ledger.some((entry) => entry.taskId === task.id)
  if (task.deletion) return creator || manager || ['hr', 'gm'].includes(actor.role) ? [{ value: 'restore', label: '恢复记录' }] : []
  const actions: ActionOption[] = []
  const selfPending =
    task.kind === 'self' &&
    task.status === 'pending' &&
    task.owner === task.creator &&
    !accounted &&
    !task.progress &&
    !task.logs?.length &&
    !task.submissions.length &&
    !task.evaluations.length &&
    !task.reverse &&
    !task.remedies?.some((r) => r.status === 'pending')
  const untouched =
    !accounted &&
    !task.progress &&
    !task.submissions.length &&
    !task.evaluations.length &&
    !task.reverse &&
    !task.extension &&
    task.history.every(
      (entry) =>
        ['移入回收站', '恢复记录'].includes(entry.action) ||
        (entry.by === task.creator && ['创建工作', '发布事项', '提交工作计划', '撤回工作', '重新发布'].includes(entry.action))
    )
  if (creator && ['pending', 'open', 'active'].includes(task.status) && (untouched || selfPending)) actions.push({ value: 'withdraw', label: '撤回工作' })
  if (creator && task.status === 'withdrawn' && !accounted) actions.push({ value: 'reissue', label: '重新发布' })
  if (task.owner === actor.id && task.status === 'submitted' && !accounted && !task.evaluations.length && !task.reverse)
    actions.push({ value: 'withdraw-submission', label: '撤回成果提交' })
  if (creator && selfPending) actions.push({ value: 'delete', label: '删除' })
  if ((creator || manager) && ['withdrawn', 'cancelled'].includes(task.status) && !accounted) actions.push({ value: 'delete', label: '移入回收站' })
  return actions
}
/**
 * 提供统一延期入口：待确认和执行中的本人工作逾期后仍可申请，核对期仅放行延期。
 * @param actor 当前有效身份
 * @param task 当前工作事项
 * @returns 可提交或审批的延期操作
 */
function extensionActions(actor: Person, task: WorkItem): ActionOption[] {
  if (task.deletion || !['pending', 'open', 'active'].includes(task.status)) return []
  if (task.extension?.status === 'pending')
    return task.reviewer === actor.id && task.owner !== actor.id
      ? [
          { value: 'extension-approve', label: '同意延期' },
          { value: 'extension-reject', label: '拒绝延期' },
        ]
      : []
  if (task.remedies?.some((r) => r.status === 'pending')) return []
  return [task.owner, task.creator].includes(actor.id) ? [{ value: 'extend', label: '申请延期' }] : []
}
/**
 * 获取当前成员可执行的事项及生命周期动作，停用历史、回收站与封账状态统一受控。
 * @param state 演示状态
 * @param actor 当前成员
 * @param task 工作事项
 * @returns 动作列表
 */
export function actionsFor(state: DemoState, actor: Person, task: WorkItem): ActionOption[] {
  if (!canViewWork(state, actor, task) || [task.owner, task.creator, task.reviewer].some((id) => id && !state.people.some((p) => p.id === id && p.active)))
    return []
  const month = dateKey(state.clock).slice(0, 7)
  const period = state.period.month === month ? state.period : state.periods?.[month]
  if (period?.status === 'sealed') return []
  if (period?.status === 'review')
    return [
      ...extensionActions(actor, task),
      ...(task.kind === 'self' && task.owner === task.creator && actor.id === task.creator
        ? lifecycleActions(state, actor, task).filter((a) => ['withdraw', 'delete', 'restore'].includes(a.value))
        : []),
    ]
  if (task.policySnapshot && task.kind === 'plan' && task.executionDate && task.executionDate > dateKey(state.clock))
    return lifecycleActions(state, actor, task)
  const actions = lifecycleActions(state, actor, task)
  if (task.deletion || task.status === 'withdrawn') return actions
  if (!['cancelled', 'withdrawn'].includes(task.status)) actions.push({ value: 'comment', label: '参与讨论' })
  const own = task.owner === actor.id
  const reviewer = task.reviewer === actor.id && !own
  if (canClaimAssignment(state, actor, task)) actions.push({ value: 'claim', label: '领取任务' })
  if (task.status === 'pending' && reviewer)
    actions.push({ value: task.kind === 'self' ? 'approve-self' : 'receive', label: task.kind === 'self' ? '确认纳入' : '接收协同' })
  if (task.status === 'active' && own) {
    actions.push(
      { value: 'progress', label: '记录进度' },
      { value: 'submit', label: task.kind === 'routine' || (task.kind === 'self' && task.approvalRequired === false) ? '完成并留档' : '提交成果' }
    )
  }
  actions.push(...extensionActions(actor, task))
  if (task.status === 'submitted' && (task.kind === 'collaboration' ? task.creator === actor.id && !own : reviewer))
    actions.push({ value: 'accept', label: '验收通过' }, { value: 'return', label: '退回补充' })
  if (
    (task.kind === 'routine' || (task.policySnapshot && task.kind !== 'self' && !task.policySnapshot.acceptanceKinds.includes(task.kind))) &&
    task.status === 'done' &&
    reviewer &&
    !state.ledger.some((e) => e.taskId === task.id && !e.key.startsWith('late:'))
  )
    actions.push({ value: 'score', label: '表现加减分' }, { value: 'return', label: '发回重做' })
  if (task.status === 'evaluating' && !own && (reviewer || task.creator === actor.id) && !task.evaluations.some((e) => e.by === actor.id))
    actions.push({ value: 'evaluate', label: '提交协同评价' })
  if (
    task.kind === 'self' &&
    task.approvalRequired === false &&
    task.status === 'done' &&
    reviewer &&
    !state.ledger.some((entry) => entry.taskId === task.id && !entry.key.startsWith('late:'))
  )
    actions.push({ value: 'score', label: '按制度评价赋分' })
  if (task.scoringEnabled !== false && task.status === 'scoring' && reviewer) actions.push({ value: 'score', label: '评价赋分' })
  if (task.kind === 'collaboration' && task.status === 'done' && reviewer && !task.reverse) actions.push({ value: 'reverse', label: '反向评价需求方' })
  if (task.reverse && !task.reverse.scored && personById(state, task.creator).manager === actor.id && task.creator !== actor.id)
    actions.push({ value: 'score-reverse', label: '需求方贡献赋分' })
  if (
    !['done', 'cancelled'].includes(task.status) &&
    !state.ledger.some((entry) => entry.taskId === task.id && !entry.key.startsWith('late:')) &&
    !own &&
    (reviewer || task.creator === actor.id)
  )
    actions.push({ value: 'cancel', label: '取消事项' })
  if (task.kind === 'collaboration' && task.status === 'open' && !task.owner && reviewer) actions.push({ value: 'dispatch', label: '分派执行人' })
  return task.scoringEnabled === false ? actions.filter((a) => !['score', 'evaluate', 'reverse', 'score-reverse'].includes(a.value)) : actions
}
/**
 * 列出结算阻断项，员工未确认不自动当作同意。
 * @param state 演示状态
 * @returns 阻断原因
 */
export function settlementIssues(state: DemoState): string[] {
  const issues: string[] = []
  for (const task of state.tasks.filter((t) => !t.deletion && dateKey(t.due).slice(0, 7) === state.period.month)) {
    if (['submitted', 'evaluating', 'scoring', 'pending'].includes(task.status))
      issues.push(`${task.id} ${task.title}：${task.status === 'pending' ? '待确认' : '待验收/评价/赋分'}`)
    if (task.remedies?.some((r) => r.status === 'pending')) issues.push(`${task.id}：补救申请未处理`)
    if (task.extension?.status === 'pending') issues.push(`${task.id}：延期申请未处理`)
    if (task.kind === 'collaboration' && task.status === 'done' && !task.reverse?.scored) issues.push(`${task.id}：需求方反向评价/赋分未完成`)
  }
  for (const appeal of state.appeals)
    if (appeal.status === 'open' && state.ledger.some((e) => e.id === appeal.entryId && e.period === state.period.month))
      issues.push(`${appeal.id}：申诉未解决`)
  for (const user of state.people)
    if (user.active && user.role === 'employee' && !state.period.confirmations.includes(user.id)) issues.push(`${user.name}：员工未确认`)
  return issues
}
/**
 * 确认规则范围内的积分，并禁止任意浮点非法输入。
 * @param amount 分值
 * @param min 下限
 * @param max 上限
 */
function requireAmount(amount: number, min: number, max: number): void {
  if (!Number.isFinite(amount) || amount < min || amount > max) throw new Error(`分值须在${min}至${max}之间`)
}
/**
 * 写入幂等积分记录。
 * @param state 可修改副本
 * @param entry 新账本记录
 */
function appendEntry(state: DemoState, entry: Omit<LedgerEntry, 'id' | 'at' | 'period'>): void {
  if (state.ledger.some((e) => e.key === entry.key)) throw new Error('该事项已计分，请通过申诉更正，不能重复入账')
  const clean = { ...entry }
  if (clean.reverses === undefined) delete clean.reverses
  state.ledger.push({ ...clean, id: `L-${state.revision}-${state.ledger.length}`, at: state.clock, period: state.period.month })
}
/**
 * 写入可追溯操作历史，流转时关闭原责任段并建立下一节点时限。
 * @param state 当前状态
 * @param actor 操作成员
 * @param task 事项副本
 * @param action 动作名称
 * @param detail 操作说明
 * @param fromStatus 操作前状态，缺省表示状态未变
 */
function history(state: DemoState, actor: Person, task: WorkItem, action: string, detail: string, fromStatus: WorkStatus = task.status): void {
  if (task.policySnapshot && fromStatus !== task.status) {
    const previous = task.nodes?.at(-1)
    if (previous && !previous.leftAt) previous.leftAt = state.clock
    if (!['done', 'cancelled', 'withdrawn'].includes(task.status)) {
      const who = task.status === 'submitted' && task.kind === 'collaboration' ? task.creator : task.status === 'active' ? task.owner : task.reviewer
      const due =
        task.status === 'active'
          ? task.executionDue || task.originalDue
          : new Date(Date.parse(state.clock) + task.policySnapshot.nodeHours * 3600000).toISOString()
      task.due = due
      task.nodes ||= []
      task.nodes.push({ status: task.status, owner: who, enteredAt: state.clock, due })
    }
  }
  task.history.push({ at: state.clock, by: actor.id, action, detail, revision: state.revision, fromStatus, toStatus: task.status })
}
/**
 * 按命令划分工作办理与报表结算上下文；查看历史或未来报表不锁住创建及日常工作，失败保留原状态。
 * @param source 当前已确认状态
 * @param actorId 模拟操作者标识
 * @param command 请求动作及输入
 * @returns 完成状态校验、权限校验和幂等记账的新状态
 */
export function execute(source: DemoState, actorId: string, command: DemoCommand): DemoState {
  const reportCommands = ['select-period', 'begin-review', 'confirm', 'seal', 'reopen', 'appeal', 'resolve']
  if (reportCommands.includes(command.type) || source.period.month === operationalMonth(source)) return executeInPeriod(source, actorId, command)
  const working = structuredClone(source)
  const displayedMonth = working.period.month
  working.periods ||= {}
  working.periods[displayedMonth] = structuredClone(working.period)
  working.period = structuredClone(operationalPeriod(working))
  const result = executeInPeriod(working, actorId, command)
  result.periods ||= {}
  result.periods[result.period.month] = structuredClone(result.period)
  result.period = structuredClone(result.periods[displayedMonth]!)
  return result
}
/**
 * 在开放办理期自动补齐职能例行待办和提醒；不移动演示时钟、不自动扣分，无变化返回原状态。
 * @param source 当前已保存状态
 * @param actorId 当前有效成员
 * @returns 已补齐的状态；只读周期或无新增时保留原引用
 */
export function refreshDailyRoutines(source: DemoState, actorId: string): DemoState {
  if (operationalPeriod(source).status !== 'open') return source
  const result = execute(source, actorId, { type: 'sync-routines' })
  return result.tasks.length === source.tasks.length && result.notices.length === source.notices.length ? source : result
}
/**
 * 在显式绑定的办理期或报表期内执行事务；调用方负责周期分流，失败不替换用户数据。
 * @param source 已绑定周期的独立业务状态
 * @param actorId 操作者标识
 * @param command 已授权业务命令
 * @returns 包含业务变更和对应周期记录的新状态
 */
function executeInPeriod(source: DemoState, actorId: string, command: DemoCommand): DemoState {
  const state = structuredClone(source)
  const actor = personById(state, actorId)
  state.revision++
  if (command.type === 'select-period') {
    if (actor.role !== 'hr' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(command.month)) throw new Error('仅HR可选择有效的月度周期')
    state.periods ||= {}
    state.periods[state.period.month] = structuredClone(state.period)
    state.period = structuredClone(
      state.periods[command.month] || {
        month: command.month,
        status: 'open',
        confirmations: [],
        snapshots: [],
        policies: ['function', 'market', 'research'].map((track) => policyFor(state, track as typeof actor.track, command.month)),
      }
    )
    return state
  }
  if (command.type === 'publish-policy') {
    publishPolicy(state, actor, command.policy, command.expectedVersion)
    return state
  }
  if (command.type === 'request-remedy' || command.type === 'decide-remedy') {
    if (state.period.status !== 'open' || state.period.month !== dateKey(state.clock).slice(0, 7))
      throw new Error('请回到时钟所在的开放周期办理补救，已封账更正须先授权重开')
    const target = state.tasks.find((t) => t.id === command.id)
    if (!target || !canViewWork(state, actor, target)) throw new Error('无权查看或办理该工作')
    executeRemedy(state, actor, command)
    return state
  }
  const adminCommands = ['advance', 'set-clock', 'generate', 'begin-review', 'seal', 'reopen', 'rules', 'template', 'catalog']
  if (adminCommands.includes(command.type) && actor.role !== 'hr') throw new Error('此操作仅 HR 管理员可执行')
  const extensionCommand = command.type === 'extend' || command.type === 'decide-extension'
  const operationalMonth = dateKey(state.clock).slice(0, 7)
  let operationPeriod = state.period
  if (extensionCommand && state.period.month !== operationalMonth) {
    state.periods ||= {}
    operationPeriod = state.periods[operationalMonth] ||= {
      month: operationalMonth,
      status: 'open',
      confirmations: [],
      snapshots: [],
      policies: ['function', 'market', 'research'].map((track) => policyFor(state, track as typeof actor.track, operationalMonth)),
    }
  }
  if (operationPeriod.status === 'sealed' && !['reopen', 'advance', 'set-clock'].includes(command.type)) throw new Error('周期已封账，需由HR授权重开后操作')
  if (
    operationPeriod.status === 'review' &&
    !['confirm', 'seal', 'reopen', 'resolve', 'appeal', 'advance', 'set-clock', 'extend', 'decide-extension', 'withdraw', 'delete', 'restore'].includes(
      command.type
    )
  )
    throw new Error('周期核对中，请先重开周期再处理业务')
  if (command.type === 'reopen') {
    state.period.status = 'open'
    state.period.confirmations = []
    return state
  }
  if (command.type === 'begin-review') {
    state.period.status = 'review'
    state.period.confirmations = []
    return state
  }
  if (command.type === 'confirm') {
    if (actor.role !== 'employee' || state.period.status !== 'review') throw new Error('员工须在核对阶段确认本人结果')
    if (!state.period.confirmations.includes(actor.id)) state.period.confirmations.push(actor.id)
    return state
  }
  if (command.type === 'seal') {
    if (state.period.status !== 'review') throw new Error('请先开始周期核对')
    const issues = settlementIssues(state)
    if (issues.length) throw new Error(`尚有${issues.length}项阻断：${issues[0]}`)
    state.period.snapshots.push({
      version: state.period.snapshots.length + 1,
      at: state.clock,
      by: actorId,
      totals: state.people.filter((p) => p.active).map((p) => metricFor(state, p.id)),
      ledger: structuredClone(state.ledger),
      tasks: structuredClone(state.tasks),
      rules: structuredClone(state.rules),
      policies: structuredClone(state.period.policies || defaultPolicies()),
    })
    state.period.status = 'sealed'
    return state
  }
  if (command.type === 'catalog') {
    publishCatalog(state, actor, command.catalog, command.expectedVersion)
    return state
  }
  if (command.type === 'rules') {
    publishRules(state, actor, command, command.expectedVersion)
    return state
  }
  if (command.type === 'template') {
    publishTemplate(state, actor, command.template, command.expectedVersion)
    return state
  }
  if (command.type === 'advance' || command.type === 'generate' || command.type === 'set-clock' || command.type === 'sync-routines') {
    if (command.type === 'advance' || command.type === 'set-clock') {
      if (command.type === 'set-clock' && (!Number.isFinite(Date.parse(command.at)) || Date.parse(command.at) < Date.parse(state.clock)))
        throw new Error('演示时钟只能向前推进')
      const next = command.type === 'set-clock' ? new Date(command.at).toISOString() : new Date(new Date(state.clock).getTime() + day).toISOString()
      state.clock = next
      if (dateKey(next).slice(0, 7) !== state.period.month) {
        state.periods ||= {}
        state.periods[state.period.month] = structuredClone(state.period)
        const month = dateKey(next).slice(0, 7)
        state.period = structuredClone(
          state.periods[month] || {
            month,
            status: 'open',
            confirmations: [],
            snapshots: [],
            policies: ['function', 'market', 'research'].map((track) => policyFor(state, track as typeof actor.track, month)),
          }
        )
      }
      if (state.period.status !== 'open') return state
    }
    state.period.policies ||= ['function', 'market', 'research'].map((track) => policyFor(state, track as typeof actor.track))
    const date = dateKey(state.clock)
    for (const template of state.templates.filter(
      (t) =>
        t.active &&
        (command.type !== 'sync-routines' ||
          (t.kind === 'routine' && state.departments.some((dep) => dep.name === t.department && dep.track === 'function'))) &&
        (!t.weekdays?.length || t.weekdays.includes(new Date(`${date}T12:00:00+08:00`).getUTCDay())) &&
        state.catalogs.some((catalog) => catalog.id === t.catalogId && catalog.active !== false)
    )) {
      for (const owner of state.people.filter(
        (p) => p.active && p.role === 'employee' && p.department === template.department && (!template.ownerIds?.length || template.ownerIds.includes(p.id))
      )) {
        const periodKey =
          template.frequency === 'daily'
            ? date
            : template.frequency === 'monthly'
              ? date.slice(0, 7)
              : String(Math.floor((new Date(`${date}T00:00:00+08:00`).getTime() - new Date('2026-11-30T00:00:00+08:00').getTime()) / (7 * day)))
        if (!policyFor(state, owner.track).active) continue
        const key = `${template.id}:${owner.id}:${periodKey}`
        if (state.tasks.some((t) => t.generationKey === key)) continue
        const catalog = state.catalogs.find((c) => c.id === template.catalogId)!
        const due = `${date}T${template.dueTime || '18:00'}:00+08:00`
        state.tasks.push({
          id: `T-${state.revision}-${state.tasks.length}`,
          policySnapshot: policyFor(state, owner.track),
          scoringEnabled: true,
          title: `${template.name} · ${date}`,
          kind: template.kind,
          status: 'active',
          owner: owner.id,
          creator: command.type === 'sync-routines' ? owner.manager : actor.id,
          reviewer: owner.manager,
          department: owner.department,
          catalogId: catalog.id,
          catalogSnapshot: { ...catalog, version: catalog.version || 1, active: true },
          reminderHours: state.rules.reminderHours,
          points: catalog.points,
          penaltyDaily: state.rules.dailyPenalty,
          penaltyCap: state.rules.penaltyCap,
          ruleVersion: state.rules.version,
          due,
          originalDue: due,
          createdAt: state.clock,
          description: template.description?.trim() || '按周期模板生成，请记录完成结果。',
          criteria: template.criteria?.trim() || '完成当期岗位职责并提供成果说明。',
          progress: 0,
          priority: 'normal',
          groupId: '',
          generationKey: key,
          submissions: [],
          evaluations: [],
          history: [{ at: state.clock, by: actor.id, action: '周期生成', detail: `${template.frequency} · 模板V${template.version}` }],
        })
      }
    }
    for (const task of state.tasks) {
      if (
        task.deletion ||
        (command.type === 'sync-routines' && (task.kind !== 'routine' || !task.generationKey)) ||
        !task.owner ||
        !['active', 'pending', 'open', ...(task.policySnapshot ? ['submitted', 'evaluating', 'scoring'] : [])].includes(task.status)
      )
        continue
      const hours = (new Date(task.due).getTime() - new Date(state.clock).getTime()) / 3_600_000
      const responsible = responsibleFor(task)
      const noticeKey = command.type === 'sync-routines' ? `routine-daily:${task.id}:${date}` : `notice:${task.id}:${task.status}:${date}`
      if (
        (command.type === 'sync-routines' || hours <= (task.reminderHours ?? 24)) &&
        !state.notices.some(
          (n) =>
            n.id === noticeKey ||
            (task.kind === 'routine' && !!task.generationKey && n.taskId === task.id && n.userId === responsible && dateKey(n.at) === date)
        )
      )
        state.notices.push({
          id: noticeKey,
          userId: responsible,
          title: `${hours < 0 ? '已超时' : command.type === 'sync-routines' ? '固定工作待办' : '即将到期'}：${task.title}`,
          taskId: task.id,
          at: state.clock,
        })
      const pendingRemedy = task.remedies?.find((r) => r.status === 'pending')
      if (pendingRemedy && Date.parse(pendingRemedy.responseDue) < Date.parse(state.clock)) {
        const key = `remedy-escalate:${pendingRemedy.id}:${date}`
        const hr = state.people.find((p) => p.active && p.role === 'hr' && p.id !== pendingRemedy.by)
        if (hr && !state.notices.some((n) => n.id === key))
          state.notices.push({ id: key, userId: hr.id, title: `补救申请超期待协调：${task.title}`, taskId: task.id, at: state.clock })
      }
      if (
        command.type === 'sync-routines' ||
        hours >= 0 ||
        pendingRemedy ||
        task.extension?.status === 'pending' ||
        (task.actualCompletedAt && task.status === 'active') ||
        ['pending', 'open'].includes(task.status) ||
        task.scoringEnabled === false ||
        task.policySnapshot?.overdueMode === 'remind'
      )
        continue
      const target = Math.min(Math.ceil(Math.max(0, Date.parse(state.clock) - graceDeadline(task)) / day) * task.penaltyDaily, task.penaltyCap)
      const paid = -state.ledger
        .filter((e) => e.taskId === task.id && (task.policySnapshot ? e.key.startsWith(`late:${task.id}:${task.status}:`) : e.key.startsWith('late:')))
        .reduce((sum, e) => sum + e.amount, 0)
      const difference = target - paid
      if (difference > 0)
        appendEntry(state, {
          userId: responsible,
          taskId: task.id,
          type: 'adjustment',
          amount: -difference,
          factor: 1,
          reason: '演示规则：宽限后按责任段自然日进一计扣；审批及补救待处理不扣执行人，支持独立复核减免',
          by: actor.id,
          ruleVersion: task.ruleVersion,
          key: `late:${task.id}:${task.status}:${target}`,
        })
    }
    return state
  }
  if (command.type === 'save-project') {
    const input = command.project
    const current = input.id ? state.projects?.find((p) => p.id === input.id) : undefined
    if ((input.id && !current) || !canManageProject(state, actor, current)) throw new Error('无权维护该项目组')
    if (!input.name.trim() || input.name.length > 100 || !Array.isArray(input.members)) throw new Error('请填写项目组名称和成员')
    const members = [...new Set([current?.managerId || actor.id, ...input.members])]
    for (const id of members) {
      const member = personById(state, id)
      if (!['hr', 'gm'].includes(actor.role) && id !== actor.id && !managedDepartments(state, actor).includes(member.department))
        throw new Error('项目成员超出当前可管理的部门范围，请由分管领导或HR配置跨部门成员')
    }
    let projectId = current?.id || `PG-${state.revision}`
    while (!current && state.projects?.some((project) => project.id === projectId)) projectId += '-new'
    const project = { id: projectId, name: input.name.trim(), managerId: current?.managerId || actor.id, members }
    state.projects ||= []
    const index = state.projects.findIndex((p) => p.id === project.id)
    if (index < 0) state.projects.push(project)
    else {
      state.projects[index] = project
      for (const task of state.tasks.filter((item) => item.projectId === project.id)) {
        if (task.participants) task.participants = task.participants.filter((id) => members.includes(id))
        history(state, actor, task, '项目成员调整', `项目组「${project.name}」的协作成员已更新，原办理责任不变`)
      }
    }
    return state
  }
  if (command.type === 'create') {
    const d = structuredClone(command.draft)
    const policy = policyFor(state, actor.track)
    if (!policy.active) throw new Error('该条线方案已停用，请联系HR发布有效方案')
    if (!state.period.policies) state.period.policies = ['function', 'market', 'research'].map((track) => policyFor(state, track as typeof actor.track))
    if (d.kind === 'self' && policy.selfApproval === 'required') d.approvalRequired = true
    if (d.kind === 'plan') {
      d.executionDate ||= dateKey(d.due)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.executionDate) || d.executionDate < dateKey(state.clock)) throw new Error('计划执行日期不得早于演示当天')
    }
    if (!d.publish) throw new Error('未发布工作请使用本地草稿保存')
    if (d.approvalRequired !== undefined && typeof d.approvalRequired !== 'boolean') throw new Error('请选择有效的领导审批选项')
    if (
      !d.title.trim() ||
      !d.description.trim() ||
      !d.criteria.trim() ||
      !Number.isFinite(new Date(d.due).getTime()) ||
      new Date(d.due).getTime() <= new Date(state.clock).getTime()
    )
      throw new Error('请填写标题、工作内容、验收标准，并选择晚于演示时钟的截止时间')
    const visibility = d.visibility || (d.projectId ? 'project' : 'participants')
    if (!['participants', 'department', 'project'].includes(visibility)) throw new Error('工作公开范围无效')
    const project = d.projectId ? accessibleProjects(state, actor).find((p) => p.id === d.projectId) : undefined
    if ((d.projectId && !project) || (visibility === 'project' && !project)) throw new Error('请选择本人有权参与的项目组')
    const participants = [...new Set(d.participants || [])]
    for (const id of participants) {
      const member = personById(state, id)
      if (project && !project.members.includes(id)) throw new Error('协同成员须属于所选项目组')
      if (!project && d.kind !== 'collaboration' && member.department !== d.department) throw new Error('跨部门成员请通过项目组或协同工作授权')
    }
    if (d.scoringEnabled === false) {
      d.catalogId = state.catalogs[0]?.id || ''
      d.points = 0
    }
    const catalog = state.catalogs.find((c) => c.id === d.catalogId)
    if (!catalog || catalog.active === false) throw new Error('请选择生效中的积分目录')
    requireAmount(d.points, 0, 100)
    if (actor.role === 'employee' && !['plan', 'self', 'collaboration'].includes(d.kind)) throw new Error('员工可提交计划、自发工作或跨部门协同')
    if (d.kind === 'plan' && actor.track !== 'market') throw new Error('市场计划仅适用于市场条线')
    if (d.kind === 'routine') throw new Error('例行工作请从已发布模板生成')
    const prepared = prepareAssignment(d, actor)
    const owners = prepared.owners
    if (d.kind === 'collaboration' && !owners[0] && !state.departments.some((dep) => dep.name === d.department && dep.name !== actor.department))
      throw new Error('请选择提供方部门')
    for (const id of owners)
      if (id) {
        const owner = personById(state, id)
        if (project && !project.members.includes(id)) throw new Error('执行成员须属于所选项目组')
        if (d.scoringEnabled !== false && catalog.track !== 'all' && catalog.track !== owner.track) throw new Error('积分目录与执行成员条线不匹配')
        if (d.kind === 'project' && ['manager', 'leader'].includes(actor.role) && !managedDepartments(state, actor).includes(owner.department))
          throw new Error('跨部门请通过协同流程发起')
        if (d.kind === 'collaboration' && owner.department === actor.department) throw new Error('请选择其他部门的协同执行成员')
      }
    if (d.kind !== 'collaboration' && !owners[0] && ['manager', 'leader'].includes(actor.role) && !managedDepartments(state, actor).includes(d.department))
      throw new Error('任务大厅只能发布到本人可管理的部门')
    if (
      d.scoringEnabled !== false &&
      !owners[0] &&
      catalog.track !== 'all' &&
      !state.people.some((p) => p.department === d.department && p.track === catalog.track)
    )
      throw new Error('任务大厅目录与目标部门不匹配')
    const leadId = prepared.assignments?.[0]?.leadId
    if (leadId) {
      const lead = personById(state, leadId)
      if (lead.id !== actor.id && (project ? !project.members.includes(lead.id) : lead.department !== d.department && !owners.includes(lead.id)))
        throw new Error('总负责人须为发起人、执行成员或授权部门/项目成员')
    }
    const groupId = owners.length > 1 ? `G-${state.revision}` : ''
    for (const [index, ownerId] of owners.entries()) {
      const owner = ownerId ? personById(state, ownerId) : undefined
      const department = owner?.department || d.department
      const reviewer = owner?.manager || state.people.find((p) => p.role === 'manager' && p.department === department)?.id
      if (!reviewer) throw new Error('缺少上级或验收人，请先完善组织映射')
      const status = !d.publish
        ? 'pending'
        : d.kind === 'collaboration' || (d.kind === 'self' && d.approvalRequired === true)
          ? 'pending'
          : ownerId
            ? 'active'
            : 'open'
      state.tasks.push({
        id: `P-${state.revision}-${index}`,
        ...(prepared.assignments ? { assignment: prepared.assignments[index] } : {}),
        publishedToHall: !ownerId,
        scoringEnabled: d.scoringEnabled !== false,
        policySnapshot: policyFor(
          state,
          owner?.track || (state.departments.find((dep) => dep.name === department)?.track as typeof actor.track) || actor.track
        ),
        logs: [],
        nodes: [{ status, owner: status === 'pending' ? reviewer : ownerId, enteredAt: state.clock, due: d.due }],
        ...(d.kind === 'plan' ? { executionDate: d.executionDate, planSubmittedAt: state.clock } : {}),
        title: d.title.trim(),
        visibility,
        projectId: project?.id || '',
        participants,
        kind: d.kind,
        approvalRequired: d.kind === 'self' ? d.approvalRequired === true : true,
        status,
        creator: actor.id,
        owner: ownerId,
        department,
        reviewer,
        catalogId: d.catalogId,
        catalogSnapshot: { ...catalog, version: catalog.version || 1, active: true },
        reminderHours: state.rules.reminderHours,
        points:
          prepared.assignments?.[index]?.mode === 'independent'
            ? d.points
            : prepared.assignments
              ? (d.points * prepared.assignments[index]!.share) / 100
              : d.points / owners.length,
        penaltyDaily: state.rules.dailyPenalty,
        penaltyCap: state.rules.penaltyCap,
        ruleVersion: state.rules.version,
        due: d.due,
        originalDue: d.due,
        createdAt: state.clock,
        description: d.description.trim(),
        criteria: d.criteria.trim(),
        progress: 0,
        priority: d.priority,
        groupId,
        generationKey: '',
        submissions: [],
        evaluations: [],
        history: [
          {
            at: state.clock,
            by: actor.id,
            revision: state.revision,
            toStatus: status,
            action: d.kind === 'plan' ? '提交工作计划' : '发布事项',
            detail: prepared.assignments
              ? `${prepared.assignments[index]!.mode === 'independent' ? '每人独立完成，个人预算' : prepared.assignments[index]!.mode === 'team' ? '多人协作，共享预算' : '单人负责，工作量'}${d.points}；分工：${prepared.assignments[index]!.role}；贡献${prepared.assignments[index]!.share}%`
              : groupId
                ? `多人拆分，工作量预算${d.points}，本人成果份额${d.points / owners.length}`
                : d.kind === 'self'
                  ? d.approvalRequired === true
                    ? '自发申报：选择需要领导审批，待上级确认'
                    : '自发申报：选择无需领导审批，直接记录工作；完成不自动计分'
                  : '目录与验收标准已记录',
          },
        ],
      })
    }
    return state
  }
  if (command.type === 'appeal') {
    const entry = state.ledger.find((e) => e.id === command.entryId && e.userId === actor.id)
    if (!entry || entry.period !== state.period.month || !command.reason.trim()) throw new Error('只能对本人明细提交有理由的申诉')
    if (entry.reverses || state.ledger.some((e) => e.reverses === entry.id)) throw new Error('该记录已冲正，请对最新更正明细提出申诉')
    if (state.appeals.some((a) => a.entryId === entry.id && a.status === 'open')) throw new Error('此明细已有待处理申诉')
    state.appeals.push({ id: `A-${state.revision}`, userId: actor.id, entryId: entry.id, reason: command.reason, status: 'open' })
    return state
  }
  if (command.type === 'resolve') {
    const appeal = state.appeals.find((a) => a.id === command.appealId && a.status === 'open')
    const entry = state.ledger.find((e) => e.id === appeal?.entryId)
    if (!appeal || !entry || entry.period !== state.period.month || !['hr', 'gm'].includes(actor.role) || entry.by === actor.id || appeal.userId === actor.id)
      throw new Error('需由无利益冲突的HR或总经理复核')
    if (!command.reason.trim()) throw new Error('请填写复核结论')
    requireAmount(command.amount, entry.type === 'workload' ? 0 : -5, entry.type === 'workload' ? 100 : 20)
    if (state.ledger.some((e) => e.reverses === entry.id)) throw new Error('该原始明细已更正，请对最新明细申诉')
    if (command.amount !== entry.amount) {
      appendEntry(state, {
        ...entry,
        amount: -entry.amount,
        by: actor.id,
        reason: `冲正${entry.id}：${command.reason}`,
        key: `reversal:${entry.id}`,
        reverses: entry.id,
      })
      appendEntry(state, {
        ...entry,
        amount: command.amount,
        by: actor.id,
        reason: `更正${entry.id}：${command.reason}`,
        key: `correction:${entry.id}`,
        reverses: undefined,
      })
    }
    appeal.status = 'resolved'
    appeal.resolution = command.reason
    appeal.by = actor.id
    state.period.confirmations = []
    return state
  }
  if (!('id' in command)) throw new Error('不支持的操作')
  const task = state.tasks.find((t) => t.id === command.id)
  if (!task) throw new Error('事项不存在')
  if (command.type === 'allocate-work') {
    if (!canViewWork(state, actor, task) || !canAllocateAssignment(state, actor, task)) throw new Error('仅管理发起人或HR可在计分前调整协作贡献')
    const peers = assignmentPeers(state, task)
    if (
      !command.reason.trim() ||
      !Array.isArray(command.shares) ||
      command.shares.length !== peers.length ||
      new Set(command.shares.map((item) => item.id)).size !== peers.length ||
      command.shares.some((item) => !peers.some((peer) => peer.id === item.id) || !Number.isFinite(item.share) || item.share < 0 || item.share > 100) ||
      Math.abs(command.shares.reduce((sum, item) => sum + item.share, 0) - 100) > 0.000001
    )
      throw new Error('请填写调整依据，所有分工贡献比例须合计100%')
    for (const peer of peers) {
      const oldShare = peer.assignment!.share
      peer.assignment!.share = command.shares.find((item) => item.id === peer.id)!.share
      peer.points = (peer.assignment!.budget * peer.assignment!.share) / 100
      history(state, actor, peer, '调整协作贡献', `${oldShare}% → ${peer.assignment!.share}%；依据：${command.reason}`)
    }
    state.period.confirmations = []
    return state
  }
  const previousStatus = task.status
  const action = command.type === 'decide-extension' ? (command.approve ? 'extension-approve' : 'extension-reject') : command.type
  if (!actionsFor(state, actor, task).some((a) => a.value === action)) throw new Error('当前身份或事项状态不能执行此操作')
  if ('reason' in command && !command.reason?.trim() && !['claim', 'receive', 'approve-self', 'accept'].includes(command.type))
    throw new Error('请填写操作说明或原因')
  if (
    ['cancel', 'withdraw', 'reissue', 'withdraw-submission', 'delete', 'restore'].includes(command.type) &&
    (!('reason' in command) || !command.reason?.trim())
  )
    throw new Error('请填写具体操作原因')
  if (command.type === 'withdraw') {
    task.withdrawnFrom = task.status as 'pending' | 'open' | 'active'
    task.status = 'withdrawn'
  }
  if (command.type === 'reissue') {
    if (!task.withdrawnFrom || new Date(task.due).getTime() <= new Date(state.clock).getTime())
      throw new Error('原截止时间已过或撤回来源缺失，请新建工作并注明原事项')
    task.status = task.withdrawnFrom
    delete task.withdrawnFrom
  }
  if (command.type === 'withdraw-submission') {
    task.status = 'active'
    task.progress = 99
  }
  if (command.type === 'delete') {
    if (task.status === 'pending') {
      task.withdrawnFrom = 'pending'
      task.status = 'withdrawn'
    }
    task.deletion = { at: state.clock, by: actor.id, reason: command.reason }
  }
  if (['withdraw', 'delete'].includes(command.type) && task.extension?.status === 'pending') {
    task.extension.status = 'cancelled'
    task.extension.closedAt = state.clock
  }
  if (command.type === 'restore') delete task.deletion
  if (['withdraw', 'cancel', 'delete'].includes(command.type)) state.notices = state.notices.filter((notice) => notice.taskId !== task.id)
  if (command.type === 'claim') {
    task.publishedToHall = true
    task.owner = actor.id
    task.reviewer = actor.manager
    task.status = 'active'
  }
  if (command.type === 'dispatch') {
    const member = personById(state, command.ownerId)
    if (member.department !== task.department || member.role !== 'employee') throw new Error('只能分派给提供方本部门员工')
    if (!canClaimAssignment(state, member, task)) throw new Error('该成员已承接本任务或不符合分工领取条件')
    if (task.projectId && !state.projects?.find((p) => p.id === task.projectId)?.members.includes(member.id)) throw new Error('执行人须属于项目组')
    task.owner = member.id
    task.reviewer = member.manager
    task.status = 'active'
  }
  if (command.type === 'receive' || command.type === 'approve-self') task.status = task.owner ? 'active' : 'open'
  if (command.type === 'cancel') {
    task.status = 'cancelled'
    if (task.extension?.status === 'pending') task.extension.status = 'rejected'
  }
  if (command.type === 'progress') {
    requireAmount(command.progress, 0, 99)
    if (!command.text.trim()) throw new Error('请说明本次进展')
    task.logs ||= []
    task.logs.push({ at: state.clock, occurredAt: state.clock, by: actor.id, text: command.text, progress: command.progress })
    task.progress = command.progress
    history(state, actor, task, '进度记录', command.text, previousStatus)
    return state
  }
  if (command.type === 'submit') {
    if (!command.text.trim()) throw new Error('请填写成果说明')
    task.submissions.push({ at: state.clock, by: actor.id, text: command.text, files: command.files })
    task.progress = 100
    if (task.kind === 'plan') task.resultSubmittedAt = state.clock
    task.status = task.policySnapshot
      ? task.kind === 'self' && task.approvalRequired === false
        ? 'done'
        : task.policySnapshot.acceptanceKinds.includes(task.kind)
          ? 'submitted'
          : 'done'
      : task.kind === 'routine' || (task.kind === 'self' && task.approvalRequired === false)
        ? 'done'
        : 'submitted'
  }
  if (command.type === 'return') {
    if (task.kind === 'routine' && state.ledger.some((e) => e.taskId === task.id && !e.reverses)) throw new Error('已计分事项请先通过申诉冲正，再创建补充任务')
    task.status = 'active'
    task.progress = 70
    task.evaluations = []
  }
  if (command.type === 'accept') task.status = task.scoringEnabled === false ? 'done' : task.kind === 'collaboration' ? 'evaluating' : 'scoring'
  if (command.type === 'extend') {
    if (!Number.isFinite(new Date(command.due).getTime()) || new Date(command.due).getTime() <= Math.max(Date.parse(task.due), Date.parse(state.clock)))
      throw new Error('新截止时间须晚于当前时间和原截止时间')
    task.extension = { at: state.clock, due: command.due, original: task.due, reason: command.reason, status: 'pending' }
  }
  if (command.type === 'decide-extension' && task.extension) {
    if (command.approve && Date.parse(task.extension.due) <= Date.parse(state.clock)) throw new Error('申请的新期限已过，请退回后重新提交有效期限')
    if (!command.approve && task.extension.at) {
      task.penaltyPauses ||= []
      task.penaltyPauses.push({ nodeKey: `${task.status}:${task.nodes?.at(-1)?.enteredAt || task.createdAt}`, from: task.extension.at, to: state.clock })
    }
    task.extension.status = command.approve ? 'approved' : 'rejected'
    if (command.approve) {
      task.due = task.extension.due
      const node = task.nodes?.at(-1)
      if (node) node.due = task.due
      if (task.status === 'active' && task.policySnapshot) task.executionDue = task.due
    }
  }
  if (command.type === 'evaluate') {
    policyFactor(command.values, taskPolicy(task))
    task.evaluations.push({ by: actor.id, side: actor.id === task.creator ? 'requester' : 'provider', values: command.values, reason: command.reason })
    if (new Set(task.evaluations.map((e) => e.side)).size === 2) task.status = 'scoring'
  }
  if (command.type === 'score') {
    const owner = personById(state, task.owner)
    const catalog = task.catalogSnapshot || state.catalogs.find((c) => c.id === task.catalogId)!
    const factor =
      task.kind === 'collaboration'
        ? task.evaluations.reduce(
            (sum, e) =>
              sum +
              (policyFactor(e.values, taskPolicy(task)) * (e.side === 'requester' ? taskPolicy(task).requesterWeight : taskPolicy(task).providerWeight)) / 100,
            0
          )
        : policyFactor(command.values, taskPolicy(task))
    if (!Number.isFinite(factor)) throw new Error('需先完成双方评价')
    if (owner.track !== 'research') {
      requireAmount(
        command.amount,
        Math.max(task.policySnapshot?.adjustmentMin ?? catalog.min, catalog.min),
        Math.min(task.policySnapshot?.adjustmentMax ?? catalog.max, catalog.max)
      )
      const p = taskPolicy(task)
      if (
        task.kind === 'routine' &&
        (command.amount < p.adjustmentMin || command.amount > p.adjustmentMax || (command.amount > 0 && command.amount < p.bonusMin))
      )
        throw new Error('例行处置分值不在事项绑定方案范围内')
    }
    appendEntry(state, {
      userId: task.owner,
      taskId: task.id,
      type: owner.track === 'research' ? 'workload' : 'adjustment',
      amount: owner.track === 'research' ? task.points : command.amount,
      factor,
      reason: command.reason,
      by: actor.id,
      ruleVersion: task.ruleVersion,
      key: `score:${task.id}`,
    })
    if (task.kind !== 'collaboration') task.evaluations = [{ by: actor.id, side: 'provider', values: [...command.values], reason: command.reason }]
    task.status = 'done'
  }
  if (command.type === 'reverse') {
    policyFactor(command.values, taskPolicy(task))
    task.reverse = { by: actor.id, values: command.values, reason: command.reason, scored: false }
  }
  if (command.type === 'score-reverse' && task.reverse) {
    const requester = personById(state, task.creator)
    requireAmount(command.amount, requester.track === 'research' ? 0 : -5, requester.track === 'research' ? task.points : 20)
    appendEntry(state, {
      userId: task.creator,
      taskId: task.id,
      type: requester.track === 'research' ? 'workload' : 'adjustment',
      amount: command.amount,
      factor: policyFactor(task.reverse.values, taskPolicy(task)),
      reason: `需求方贡献：${command.reason}`,
      by: actor.id,
      ruleVersion: task.ruleVersion,
      key: `reverse:${task.id}`,
    })
    task.reverse.scored = true
  }
  history(
    state,
    actor,
    task,
    command.type === 'submit' && task.kind === 'self' && task.approvalRequired === false ? '完成留档' : actionLabels[action] || action,
    'reason' in command ? command.reason || '已确认' : command.type === 'submit' ? command.text : '操作已完成',
    previousStatus
  )
  operationPeriod.confirmations = []
  return state
}
