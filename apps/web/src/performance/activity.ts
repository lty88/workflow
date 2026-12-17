import { canViewWork, personName, dateKey } from './engine'
import { canReadEvaluation } from './collaboration'
import { managedDepartments } from './organization'
import type { ActivityDayGroup, ActivityScope, DemoState, HistoryItem, Person, WorkActivity, WorkItem } from './types'
export const activityScopes: ReadonlyArray<{ value: ActivityScope; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'mine', label: '与我有关' },
  { value: 'project', label: '项目' },
  { value: 'department', label: '部门' },
  { value: 'collaboration', label: '协同' },
]
const privateActions = ['申请超时补救', '处理超时补救', '评价赋分', '提交协同评价', '反向评价需求方', '需求方贡献赋分']
/**
 * 返回当前身份可见的单项工作动态，旁观成员只获得评价动作摘要，不获得评价内容。
 * @param state 当前绩效状态
 * @param actor 当前有效身份
 * @param task 要读取的事项
 * @returns 授权且脱敏后的操作历史，不修改原始记录
 */
export function visibleWorkHistory(state: DemoState, actor: Person, task: WorkItem): HistoryItem[] {
  if (!canViewWork(state, actor, task)) return []
  return task.history.map((entry) =>
    privateActions.includes(entry.action) && !canReadEvaluation(state, actor, task)
      ? {
          ...entry,
          detail: entry.action.includes('补救') ? '已处理补救事项，具体原因和复核意见仅向授权人员展示。' : '已完成评价处理，具体评价与积分仅向授权人员展示。',
        }
      : { ...entry }
  )
}
/**
 * 汇总授权范围内的工作动态，按时间、事务修订号及同工作操作序号倒序排列。
 * @param state 当前绩效状态
 * @param actor 当前有效身份
 * @returns 不含回收站、越权工作及敏感评价正文的动态流
 */
export function workActivities(state: DemoState, actor: Person): WorkActivity[] {
  const entries = state.tasks
    .filter((task) => !task.deletion && canViewWork(state, actor, task))
    .flatMap((task, taskIndex) =>
      visibleWorkHistory(state, actor, task).map((entry, index) => ({
        ...entry,
        id: `${task.id}:${index}`,
        taskId: task.id,
        title: task.title,
        department: task.department,
        projectId: task.projectId || '',
        kind: task.kind,
        actorName: state.people.some((p) => p.id === entry.by) ? personName(state, entry.by) : '系统',
        order: taskIndex * 10000 + index,
      }))
    )
  return entries.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || (b.revision || 0) - (a.revision || 0) || b.order - a.order)
}

/**
 * 在原有授权动态内筛选工作台关系，不通过筛选扩大数据权限。
 * @param state 当前绩效状态
 * @param actor 当前有效身份
 * @param scope 工作台选择的关系范围
 * @returns 保持原倒序和脱敏规则的动态
 */
export function activitiesForScope(state: DemoState, actor: Person, scope: ActivityScope = 'all'): WorkActivity[] {
  const tasks = new Map(state.tasks.map((task) => [task.id, task]))
  const departments = managedDepartments(state, actor)
  return workActivities(state, actor).filter((entry) => {
    const task = tasks.get(entry.taskId)!
    if (scope === 'mine') return [task.owner, task.creator, task.reviewer, entry.by].includes(actor.id)
    if (scope === 'project') return !!task.projectId || !!task.groupId
    if (scope === 'department') return (departments.length ? departments : [actor.department]).includes(task.department)
    if (scope === 'collaboration') return task.kind === 'collaboration'
    return true
  })
}
/**
 * 将本人提醒投影为紧凑列表项，隐藏已删除或已失去查看权限的工作。
 * @param state 当前绩效状态
 * @param actor 当前有效身份
 * @returns 本人可查看的提醒，按最新时间优先
 */
export function reminderActivities(state: DemoState, actor: Person): WorkActivity[] {
  return state.notices
    .filter((notice) => notice.userId === actor.id)
    .flatMap((notice, index) => {
      const task = state.tasks.find((item) => item.id === notice.taskId)
      if (!task || task.deletion || ['done', 'withdrawn', 'cancelled'].includes(task.status) || !canViewWork(state, actor, task)) return []
      return [
        {
          id: `notice:${notice.id}`,
          taskId: task.id,
          title: task.title,
          department: task.department,
          projectId: task.projectId || '',
          kind: task.kind,
          at: notice.at,
          by: 'system',
          action: '提醒关注',
          actorName: '系统',
          detail: notice.title,
          order: index,
        },
      ]
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.order - a.order)
}
/**
 * 按上海自然日组织动态，工作台和完整列表复用相同日期分组。
 * @param entries 已完成权限检查及倒序排列的列表
 * @param clock 当前演示时钟，用于区分今天和昨天
 * @returns 保持输入顺序的日期分组，不修改原列表
 */
export function groupActivities(entries: WorkActivity[], clock: string): ActivityDayGroup[] {
  const today = dateKey(clock)
  const yesterday = dateKey(new Date(Date.parse(clock) - 86_400_000).toISOString())
  const groups = new Map<string, ActivityDayGroup>()
  for (const entry of entries) {
    const day = dateKey(entry.at)
    if (!groups.has(day)) groups.set(day, { day, label: day === today ? '今天' : day === yesterday ? '昨天' : day, entries: [] })
    groups.get(day)!.entries.push(entry)
  }
  return [...groups.values()]
}
/**
 * 显示动态行右侧的上海时分，完整日期保留在日期分组和悬浮标题中。
 * @param value ISO动作时间
 * @returns 二十四小时制时分
 */
export function activityTime(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value))
}
