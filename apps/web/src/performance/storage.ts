import { validateAssignments } from './assignment'
import { validateRemedies } from './remedy'
import { validatePolicy, policyFactor, taskPolicy } from './policy'
import type { DemoState } from './types'
import { createDemoSeed, createCleanDemoSeed } from './seed'
import { migrateOrganization } from './migration'
export const STORAGE_KEY = 'workflow:performance-demo:v1'
export const CLEAN_BACKUP_KEY = 'workflow:performance-demo:before-clean-v1'
/**
 * 判断是否为普通可校验记录。
 * @param value 待检查数据
 * @returns 是否为非数组对象
 */
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
/**
 * 校验字符串字段，拒绝缺失或超长内容。
 * @param value 待检查数据
 * @returns 是否为受限字符串
 */
function text(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 20000
}
/**
 * 校验ISO时间。
 * @param value 待检查数据
 * @returns 是否为有效时间
 */
function date(value: unknown): boolean {
  return text(value) && Number.isFinite(Date.parse(value))
}
/**
 * 校验有限数值。
 * @param value 待检查数据
 * @returns 是否有限数值
 */
function number(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}
/**
 * 迁移旧组织并严格校验备份业务结构与引用，整个文件验证通过后才允许替换本地状态。
 * @param raw 导入的JSON值
 * @returns 独立、可安全呈现的演示状态
 */
export function validateBackup(raw: unknown): DemoState {
  raw = migrateOrganization(raw)
  if (
    !record(raw) ||
    (raw.testMode !== undefined && raw.testMode !== 'clean-v1') ||
    raw.schema !== 4 ||
    !Number.isInteger(raw.revision) ||
    !date(raw.clock) ||
    !record(raw.rules) ||
    !record(raw.period)
  )
    throw new Error('备份版本或基础结构不正确')
  const lists = ['departments', 'people', 'tasks', 'ledger', 'appeals', 'catalogs', 'templates', 'notices']
  if (lists.some((key) => !Array.isArray(raw[key]) || raw[key].length > 10000)) throw new Error('备份列表缺失或超出上限')
  const state = raw as unknown as DemoState
  const roles = ['employee', 'manager', 'leader', 'gm', 'hr']
  if (
    state.people.some(
      (p) =>
        !record(p) ||
        !text(p.id) ||
        !text(p.name) ||
        !text(p.account) ||
        !text(p.department) ||
        !text(p.manager) ||
        !roles.includes(p.role) ||
        !['function', 'market', 'research'].includes(p.track) ||
        !Array.isArray(p.scope) ||
        p.scope.some((s) => !text(s)) ||
        typeof p.active !== 'boolean'
    )
  )
    throw new Error('人员结构无效')
  if (state.policies !== undefined) {
    if (!Array.isArray(state.policies) || state.policies.length > 1000) throw new Error('方案列表无效')
    state.policies.forEach(validatePolicy)
  }
  state.period.policies?.forEach(validatePolicy)
  for (const task of state.tasks) if (task.policySnapshot) validatePolicy(task.policySnapshot)
  const seed = createDemoSeed()
  if (state.people.length !== seed.people.length || seed.people.some((p) => !state.people.some((q) => JSON.stringify(q) === JSON.stringify(p))))
    throw new Error('演示备份须保留初始组织和角色映射')
  if (JSON.stringify(state.departments) !== JSON.stringify(seed.departments)) throw new Error('演示备份须保留已确认的部门树及负责人映射')
  const ids = new Set(state.people.map((p) => p.id))
  if (
    (state.projects !== undefined &&
      (!Array.isArray(state.projects) ||
        state.projects.length > 1000 ||
        state.projects.some(
          (project) =>
            !record(project) ||
            !text(project.id) ||
            !project.id ||
            !text(project.name) ||
            !project.name.trim() ||
            !state.people.some((p) => p.id === project.managerId && p.active && p.role !== 'employee') ||
            !Array.isArray(project.members) ||
            project.members.length > 1000 ||
            new Set(project.members).size !== project.members.length ||
            !project.members.includes(project.managerId) ||
            project.members.some((id) => !state.people.some((p) => p.id === id && p.active))
        ))) ||
    new Set((state.projects || []).map((p) => p.id)).size !== (state.projects || []).length
  )
    throw new Error('项目组结构或成员授权无效')
  if (
    state.catalogs.some(
      (c) =>
        !record(c) ||
        !text(c.id) ||
        !text(c.group) ||
        !text(c.category) ||
        !text(c.name) ||
        !['all', 'function', 'market', 'research'].includes(c.track) ||
        !number(c.points) ||
        !number(c.min) ||
        !number(c.max) ||
        c.points < 0 ||
        c.points > 100 ||
        c.min < -100 ||
        c.min > 0 ||
        c.max < 0 ||
        c.max > 100 ||
        (c.active !== undefined && typeof c.active !== 'boolean') ||
        (c.version !== undefined && (!Number.isInteger(c.version) || c.version < 1))
    )
  )
    throw new Error('积分目录结构无效')
  const catalogs = new Set(state.catalogs.map((c) => c.id))
  if (catalogs.size !== state.catalogs.length) throw new Error('积分目录标识重复')
  if (
    state.tasks.some(
      (t) =>
        !record(t) ||
        !['id', 'title', 'description', 'criteria', 'groupId', 'generationKey', 'owner', 'creator', 'reviewer', 'department'].every((k) =>
          text(t[k as keyof typeof t])
        ) ||
        !['routine', 'plan', 'project', 'collaboration', 'self'].includes(t.kind) ||
        !['pending', 'open', 'active', 'submitted', 'evaluating', 'scoring', 'done', 'cancelled', 'withdrawn'].includes(t.status) ||
        !['normal', 'high'].includes(t.priority) ||
        !date(t.due) ||
        !date(t.originalDue) ||
        !date(t.createdAt) ||
        !number(t.points) ||
        !number(t.penaltyDaily) ||
        !number(t.penaltyCap) ||
        !number(t.progress) ||
        !number(t.ruleVersion) ||
        !ids.has(t.creator) ||
        !ids.has(t.reviewer) ||
        (!!t.owner && !ids.has(t.owner)) ||
        !catalogs.has(t.catalogId) ||
        !Array.isArray(t.submissions) ||
        !Array.isArray(t.history) ||
        !Array.isArray(t.evaluations)
    )
  )
    throw new Error('任务结构或人员、目录引用无效')
  for (const t of state.tasks) {
    if (t.scoringEnabled !== undefined && typeof t.scoringEnabled !== 'boolean') throw new Error('计分开关无效')
    if (t.executionDate !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(t.executionDate)) throw new Error('执行日期无效')
    if (
      t.logs !== undefined &&
      (!Array.isArray(t.logs) || t.logs.some((l) => !record(l) || !date(l.at) || !date(l.occurredAt) || !ids.has(l.by) || !text(l.text) || !number(l.progress)))
    )
      throw new Error('工作日志无效')
    if (
      t.nodes !== undefined &&
      (!Array.isArray(t.nodes) ||
        t.nodes.some(
          (n) =>
            !record(n) || !text(n.status) || (n.owner && !ids.has(n.owner)) || !date(n.enteredAt) || !date(n.due) || (n.leftAt !== undefined && !date(n.leftAt))
        ))
    )
      throw new Error('节点责任记录无效')
    if (t.approvalRequired !== undefined && typeof t.approvalRequired !== 'boolean') throw new Error('工作审批选项无效')
    if (t.reminderHours !== undefined && (!number(t.reminderHours) || t.reminderHours < 1 || t.reminderHours > 168)) throw new Error('工作提醒规则快照无效')
    if (
      t.catalogSnapshot !== undefined &&
      (!record(t.catalogSnapshot) ||
        t.catalogSnapshot.id !== t.catalogId ||
        !text(t.catalogSnapshot.name) ||
        !text(t.catalogSnapshot.group) ||
        !text(t.catalogSnapshot.category) ||
        !['all', 'research', 'function', 'market'].includes(t.catalogSnapshot.track) ||
        !number(t.catalogSnapshot.points) ||
        !number(t.catalogSnapshot.min) ||
        !number(t.catalogSnapshot.max) ||
        t.catalogSnapshot.min > 0 ||
        t.catalogSnapshot.max < 0 ||
        t.catalogSnapshot.min < -100 ||
        t.catalogSnapshot.max > 100 ||
        t.catalogSnapshot.points < 0 ||
        t.catalogSnapshot.points > 100 ||
        (t.catalogSnapshot.version !== undefined && (!Number.isInteger(t.catalogSnapshot.version) || t.catalogSnapshot.version < 1)))
    )
      throw new Error('工作目录快照无效')
    if (
      (t.visibility !== undefined && !['participants', 'department', 'project'].includes(t.visibility)) ||
      (t.projectId !== undefined && (!text(t.projectId) || (!!t.projectId && !state.projects?.some((p) => p.id === t.projectId)))) ||
      (t.visibility === 'project' && !t.projectId) ||
      (t.participants !== undefined &&
        (!Array.isArray(t.participants) || new Set(t.participants).size !== t.participants.length || t.participants.some((id) => !ids.has(id))))
    )
      throw new Error('工作共享范围或项目引用无效')
    if (
      t.history.some(
        (h) =>
          (h.revision !== undefined && (!Number.isInteger(h.revision) || h.revision < 0)) ||
          [h.fromStatus, h.toStatus].some(
            (status) =>
              status !== undefined && !['pending', 'open', 'active', 'submitted', 'evaluating', 'scoring', 'done', 'cancelled', 'withdrawn'].includes(status)
          )
      )
    )
      throw new Error('工作动态状态或修订号无效')
    if (
      (t.status === 'withdrawn' && !['pending', 'open', 'active'].includes(t.withdrawnFrom || '')) ||
      (t.withdrawnFrom !== undefined && t.status !== 'withdrawn')
    )
      throw new Error('撤回来源或事项状态无效')
    if (
      t.deletion &&
      (!record(t.deletion) ||
        !date(t.deletion.at) ||
        !ids.has(t.deletion.by) ||
        !text(t.deletion.reason) ||
        !t.deletion.reason.trim() ||
        !['withdrawn', 'cancelled'].includes(t.status) ||
        state.ledger.some((entry) => entry.taskId === t.id))
    )
      throw new Error('回收站记录或积分关联无效')
    if (
      t.submissions.some((s) => !record(s) || !date(s.at) || !ids.has(s.by) || !text(s.text) || !Array.isArray(s.files) || s.files.some((f) => !text(f))) ||
      t.history.some((h) => !record(h) || !date(h.at) || !text(h.by) || !text(h.action) || !text(h.detail))
    )
      throw new Error('成果或操作历史无效')
    if (
      t.evaluations.some(
        (e) =>
          !record(e) ||
          !ids.has(e.by) ||
          !['requester', 'provider'].includes(e.side) ||
          !Array.isArray(e.values) ||
          e.values.length !== taskPolicy(t).dimensions.length ||
          e.values.some((v, i) => !number(v) || v < taskPolicy(t).dimensions[i]!.min || v > taskPolicy(t).dimensions[i]!.max) ||
          !text(e.reason)
      )
    )
      throw new Error('评价结构无效')
    if (
      t.extension &&
      (!record(t.extension) ||
        !date(t.extension.due) ||
        !date(t.extension.original) ||
        (t.extension.at !== undefined && !date(t.extension.at)) ||
        !text(t.extension.reason) ||
        !['pending', 'approved', 'rejected', 'cancelled'].includes(t.extension.status) ||
        (t.extension.closedAt !== undefined && !date(t.extension.closedAt)))
    )
      throw new Error('延期结构无效')
    if (
      t.reverse &&
      (!record(t.reverse) ||
        !ids.has(t.reverse.by) ||
        !Array.isArray(t.reverse.values) ||
        t.reverse.values.length !== taskPolicy(t).dimensions.length ||
        t.reverse.values.some((v, i) => !number(v) || v < taskPolicy(t).dimensions[i]!.min || v > taskPolicy(t).dimensions[i]!.max) ||
        !text(t.reverse.reason) ||
        typeof t.reverse.scored !== 'boolean')
    )
      throw new Error('反向评价结构无效')
  }
  validateAssignments(state)
  const taskIds = new Set(state.tasks.map((t) => t.id))
  if (
    state.ledger.some(
      (e) =>
        !record(e) ||
        !text(e.id) ||
        !ids.has(e.userId) ||
        !taskIds.has(e.taskId) ||
        !['workload', 'adjustment'].includes(e.type) ||
        !number(e.amount) ||
        !number(e.factor) ||
        !text(e.reason) ||
        !text(e.by) ||
        !date(e.at) ||
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(e.period) ||
        !number(e.ruleVersion) ||
        !text(e.key)
    )
  )
    throw new Error('账本结构无效')
  if (
    new Set(state.ledger.map((e) => e.key)).size !== state.ledger.length ||
    taskIds.size !== state.tasks.length ||
    new Set(state.ledger.map((e) => e.id)).size !== state.ledger.length
  )
    throw new Error('备份包含重复任务或账本事件')
  if (
    state.appeals.some(
      (a) =>
        !record(a) ||
        !text(a.id) ||
        !ids.has(a.userId) ||
        !state.ledger.some((e) => e.id === a.entryId && e.userId === a.userId) ||
        !text(a.reason) ||
        !['open', 'resolved'].includes(a.status)
    )
  )
    throw new Error('申诉引用无效')
  if (
    state.templates.some(
      (t) =>
        !record(t) ||
        !text(t.id) ||
        !text(t.name) ||
        !text(t.department) ||
        !catalogs.has(t.catalogId) ||
        !['routine', 'project', 'plan'].includes(t.kind) ||
        (t.dueTime !== undefined && (!text(t.dueTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t.dueTime))) ||
        (t.description !== undefined && !text(t.description)) ||
        (t.criteria !== undefined && !text(t.criteria)) ||
        (t.ownerIds !== undefined &&
          (!Array.isArray(t.ownerIds) ||
            new Set(t.ownerIds).size !== t.ownerIds.length ||
            t.ownerIds.some((id) => !state.people.some((p) => p.id === id && p.department === t.department && p.role === 'employee')))) ||
        (t.weekdays !== undefined &&
          (!Array.isArray(t.weekdays) ||
            new Set(t.weekdays).size !== t.weekdays.length ||
            t.weekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6))) ||
        !['daily', 'weekly', 'monthly'].includes(t.frequency) ||
        !number(t.version) ||
        typeof t.active !== 'boolean'
    )
  )
    throw new Error('模板结构无效')
  if (
    (state.configChanges !== undefined &&
      (!Array.isArray(state.configChanges) ||
        state.configChanges.length > 10000 ||
        state.configChanges.some(
          (entry) =>
            !record(entry) ||
            !text(entry.id) ||
            !['catalog', 'template', 'rules'].includes(entry.section) ||
            !text(entry.itemId) ||
            !text(entry.label) ||
            !Number.isInteger(entry.version) ||
            entry.version < 1 ||
            !state.people.some((p) => p.id === entry.by && p.role === 'hr') ||
            !date(entry.at) ||
            !text(entry.before) ||
            !text(entry.after)
        ))) ||
    new Set((state.configChanges || []).map((entry) => entry.id)).size !== (state.configChanges || []).length
  )
    throw new Error('配置发布记录无效')
  if (state.notices.some((n) => !record(n) || !text(n.id) || !ids.has(n.userId) || !taskIds.has(n.taskId) || !text(n.title) || !date(n.at)))
    throw new Error('提醒结构无效')
  if (
    !number(state.rules.version) ||
    !number(state.rules.dailyPenalty) ||
    state.rules.dailyPenalty < 0 ||
    state.rules.dailyPenalty > 5 ||
    !number(state.rules.penaltyCap) ||
    state.rules.penaltyCap < state.rules.dailyPenalty ||
    state.rules.penaltyCap > 50 ||
    !number(state.rules.reminderHours) ||
    state.rules.reminderHours < 1 ||
    state.rules.reminderHours > 168
  )
    throw new Error('演示规则参数无效')
  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(state.period.month) ||
    !['open', 'review', 'sealed'].includes(state.period.status) ||
    !Array.isArray(state.period.confirmations) ||
    state.period.confirmations.some((id) => !ids.has(id)) ||
    !Array.isArray(state.period.snapshots)
  )
    throw new Error('周期结构无效')
  if (
    state.period.snapshots.some(
      (s) =>
        !record(s) ||
        !number(s.version) ||
        !date(s.at) ||
        !text(s.by) ||
        !Array.isArray(s.totals) ||
        s.totals.some(
          (m) =>
            !record(m) ||
            !ids.has(m.userId) ||
            !text(m.name) ||
            !text(m.department) ||
            !number(m.workload) ||
            !number(m.adjustment) ||
            !(m.score === null || number(m.score))
        ) ||
        !Array.isArray(s.ledger) ||
        !Array.isArray(s.tasks) ||
        !record(s.rules)
    )
  )
    throw new Error('历史快照结构无效')
  if (state.periods !== undefined) {
    if (!record(state.periods) || Object.keys(state.periods).length > 240) throw new Error('历史周期列表无效')
    for (const [month, period] of Object.entries(state.periods)) {
      if (
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
        period.month !== month ||
        !['open', 'review', 'sealed'].includes(period.status) ||
        !Array.isArray(period.confirmations) ||
        period.confirmations.some((id) => !ids.has(id)) ||
        !Array.isArray(period.snapshots)
      )
        throw new Error('历史周期结构无效')
      period.policies?.forEach(validatePolicy)
    }
  }
  validateRemedies(state)
  return structuredClone(state)
}
/**
 * 首次载入本轮空白测试模式时备份旧工作并清理关联记录和草稿，之后刷新保留用户新建工作；旧数据损坏则不覆盖。
 * @returns 演示状态及存储警告
 */
export function loadDemo(): { state: DemoState; warning: string; notice?: string } {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    if (!value) {
      const state = createCleanDemoSeed()
      saveDemo(state)
      return { state, warning: '' }
    }
    const parsed = JSON.parse(value)
    const state = validateBackup(parsed)
    // 本轮升级只备份和保留用户记录，不再执行历史首次清理。
    if (!localStorage.getItem('workflow:performance-demo:before-v05')) localStorage.setItem('workflow:performance-demo:before-v05', value)
    state.testMode = 'clean-v1'
    if ([1, 2, 3].includes(parsed.schema)) {
      try {
        const backupKey = `workflow:performance-demo:before-schema-${parsed.schema}-to-v4`
        if (!localStorage.getItem(backupKey)) localStorage.setItem(backupKey, value)
        saveDemo(state)
        return { state, warning: '', notice: '已统一为技术研发部：前端1、后端1、主管；原有工作、积分和封账快照保留，未完成工作已转交，升级前数据已单独备份。' }
      } catch {
        return { state, warning: '组织账号已在本次会话升级，但浏览器保存失败，请先导出当前数据。' }
      }
    }
    return { state, warning: '' }
  } catch {
    return { state: createCleanDemoSeed(), warning: '本地备份无法读取，已载入本次会话演示。原备份未覆盖，请先导出当前数据或显式重置。' }
  }
}
/**
 * 持久化演示状态，配额不足时由调用方提示会话保存。
 * @param state 最新状态
 */
export function saveDemo(state: DemoState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}
