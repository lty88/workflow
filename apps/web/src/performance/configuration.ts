import type { CatalogItem, ConfigurationChange, DemoRules, DemoState, Person, WorkTemplate } from './types'
/**
 * 检查数值型配置参数，拒绝非有限值和越界参数。
 * @param value 待发布数值
 * @param min 最小允许值
 * @param max 最大允许值
 * @param label 错误提示中的字段名称
 */
function requireRange(value: number, min: number, max: number, label: string): void {
  if (!Number.isFinite(value) || value < min || value > max) throw new Error(`${label}须在${min}至${max}之间`)
}
/**
 * 检查编辑时的版本，避免配置表单覆盖其他标签页已发布的版本。
 * @param actual 当前已发布版本
 * @param expected 打开表单时的版本，旧命令可省略
 */
function requireVersion(actual: number, expected?: number): void {
  if (expected !== undefined && actual !== expected) throw new Error('配置已被更新，请重新打开最新版本再编辑')
}
/**
 * 追加可导出、可恢复的配置发布记录，包含发布前后的完整参数快照。
 * @param state 已克隆的事务状态
 * @param actor 当前HR发布人
 * @param section 配置类别
 * @param itemId 稳定条目标识
 * @param label 发布对象名称
 * @param version 发布后的版本
 * @param before 发布前配置，新建时为空
 * @param after 发布后的配置
 */
function recordChange(
  state: DemoState,
  actor: Person,
  section: ConfigurationChange['section'],
  itemId: string,
  label: string,
  version: number,
  before: unknown,
  after: unknown
): void {
  state.configChanges ||= []
  state.configChanges.push({
    id: `CFG-${state.revision}-${state.configChanges.length}`,
    section,
    itemId,
    label,
    version,
    by: actor.id,
    at: state.clock,
    before: JSON.stringify(before, null, 2),
    after: JSON.stringify(after, null, 2),
  })
}
/**
 * 发布积分目录新版本，保留已有任务的目录快照并防止停用仍被启用模板引用的条目。
 * @param state 已克隆的事务状态
 * @param actor 当前HR发布人
 * @param input 待发布目录字段，版本由系统计算
 * @param expected 编辑时读取的版本，新建使用0
 */
export function publishCatalog(state: DemoState, actor: Person, input: CatalogItem, expected?: number): void {
  const old = input.id ? state.catalogs.find((item) => item.id === input.id) : undefined
  if (input.id && !old) throw new Error('目录不存在，请重新载入')
  requireVersion(old ? old.version || 1 : 0, expected)
  if (
    !input.group.trim() ||
    input.group.length > 80 ||
    !input.category.trim() ||
    !input.name.trim() ||
    input.category.length > 80 ||
    input.name.length > 100 ||
    !['all', 'research', 'function', 'market'].includes(input.track) ||
    typeof input.active !== 'boolean'
  )
    throw new Error('请完善一级板块、二级分类、三级事项和适用条线')
  if (
    state.catalogs.some(
      (item) =>
        item.id !== old?.id &&
        item.group === input.group &&
        item.category === input.category.trim() &&
        item.name === input.name.trim() &&
        item.track === input.track
    )
  )
    throw new Error('同分类已存在相同目录，请编辑原条目')
  requireRange(input.points, 0, 100, '默认工作量')
  requireRange(input.min, -100, 0, '最低调整分')
  requireRange(input.max, 0, 100, '最高调整分')
  const related = state.templates.filter((template) => template.active && template.catalogId === old?.id)
  if (!input.active && related.length) throw new Error(`请先停用引用此目录的${related.length}个周期模板`)
  if (related.some((template) => input.track !== 'all' && state.departments.find((d) => d.name === template.department)?.track !== input.track))
    throw new Error('适用条线与启用中的周期模板不匹配，请先调整模板')
  let id = old?.id || `CAT-${state.revision}`
  while (!old && state.catalogs.some((item) => item.id === id)) id += '-new'
  if (old)
    for (const task of state.tasks.filter((item) => item.catalogId === old.id && !item.catalogSnapshot))
      task.catalogSnapshot = { ...old, version: old.version || 1, active: old.active !== false }
  const item = { ...input, id, category: input.category.trim(), name: input.name.trim(), version: (old?.version || (old ? 1 : 0)) + 1 }
  const index = state.catalogs.findIndex((catalog) => catalog.id === id)
  if (index < 0) state.catalogs.push(item)
  else state.catalogs[index] = item
  recordChange(state, actor, 'catalog', id, item.name, item.version, old || null, item)
}
/**
 * 发布跨部门适用的周期模板版本，不改写已经生成的工作。
 * @param state 已克隆的事务状态
 * @param actor 当前HR发布人
 * @param input 模板草案，研发使用专项交付，市场可用计划，职能可用例行
 * @param expected 编辑时读取的版本，新建使用0
 */
export function publishTemplate(state: DemoState, actor: Person, input: WorkTemplate, expected?: number): void {
  const old = input.id ? state.templates.find((item) => item.id === input.id) : undefined
  requireVersion(old?.version || 0, expected)
  const department = state.departments.find((item) => item.parentId && item.name === input.department)
  const catalog = state.catalogs.find((item) => item.id === input.catalogId)
  if (
    !input.name.trim() ||
    input.name.length > 80 ||
    !department ||
    !catalog ||
    !['routine', 'project', 'plan'].includes(input.kind) ||
    !['daily', 'weekly', 'monthly'].includes(input.frequency) ||
    typeof input.active !== 'boolean'
  )
    throw new Error('请完善模板名称、部门、类型、目录和生成周期')
  if (
    input.ownerIds !== undefined &&
    (!Array.isArray(input.ownerIds) ||
      new Set(input.ownerIds).size !== input.ownerIds.length ||
      input.ownerIds.some((id) => !state.people.some((p) => p.id === id && p.active && p.role === 'employee' && p.department === input.department)))
  )
    throw new Error('执行人员须为该部门的有效员工')
  if (
    input.weekdays !== undefined &&
    (!Array.isArray(input.weekdays) ||
      new Set(input.weekdays).size !== input.weekdays.length ||
      input.weekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6))
  )
    throw new Error('请选择有效的每周执行日期')
  if (input.active && catalog.active === false) throw new Error('启用模板须选择生效中的积分目录')
  if (catalog.track !== 'all' && catalog.track !== department.track) throw new Error('模板目录条线与部门不匹配')
  if ((input.kind === 'plan' && department.track !== 'market') || (input.kind === 'routine' && department.track === 'research'))
    throw new Error('研发周期交付请使用专项模板；市场计划仅适用于市场部门')
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.dueTime || '18:00')) throw new Error('截止时间格式为HH:mm，例如18:00')
  if ((input.description?.length || 0) > 5000 || (input.criteria?.length || 0) > 5000) throw new Error('模板说明或成果要求过长')
  let id = old?.id || `TPL-${state.revision}`
  while (!old && state.templates.some((item) => item.id === id)) id += '-new'
  const template = { ...input, id, name: input.name.trim(), dueTime: input.dueTime || '18:00', version: (old?.version || 0) + 1 }
  const index = state.templates.findIndex((item) => item.id === id)
  if (index < 0) state.templates.push(template)
  else state.templates[index] = template
  recordChange(state, actor, 'template', id, template.name, template.version, old || null, template)
}
/**
 * 发布提醒及超时参数的新规则版本，仅绑定后续创建或生成的工作。
 * @param state 已克隆的事务状态
 * @param actor 当前HR发布人
 * @param input 新的参数，缺省提醒时长沿用当前设置
 * @param expected 编辑时读取的版本
 */
export function publishRules(
  state: DemoState,
  actor: Person,
  input: { dailyPenalty: number; penaltyCap: number; reminderHours?: number },
  expected?: number
): void {
  requireVersion(state.rules.version, expected)
  requireRange(input.dailyPenalty, 0, 5, '每日超时扣分')
  requireRange(input.penaltyCap, input.dailyPenalty, 50, '单任务扣分上限')
  const reminderHours = input.reminderHours ?? state.rules.reminderHours
  requireRange(reminderHours, 1, 168, '提前提醒小时数')
  const before = { ...state.rules }
  for (const task of state.tasks) task.reminderHours ??= before.reminderHours
  const rules: DemoRules = { version: before.version + 1, dailyPenalty: input.dailyPenalty, penaltyCap: input.penaltyCap, reminderHours }
  state.rules = rules
  recordChange(state, actor, 'rules', 'rules', '提醒与超时规则', rules.version, before, rules)
}
