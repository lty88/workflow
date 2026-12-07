import type { DemoState, Department, Person } from './types'
/**
 * 依据组织主数据解析部门及授权子部门，防止把可见范围交给页面自行扩大。
 * @param state 绩效演示状态
 * @param actor 当前有效成员
 * @returns 当前角色有权管理的部门名称
 */
export function managedDepartments(state: DemoState, actor: Person): string[] {
  if (['hr', 'gm'].includes(actor.role)) return state.departments.filter(d => d.parentId).map(d => d.name)
  if (!['manager', 'leader'].includes(actor.role)) return []
  const selected = new Set(state.departments.filter(d => actor.role === 'manager' ? d.managerId === actor.id : d.leaderId === actor.id).map(d => d.id))
  let changed = true
  while (changed) {
    changed = false
    for (const department of state.departments) if (selected.has(department.parentId) && !selected.has(department.id)) { selected.add(department.id); changed = true }
  }
  return state.departments.filter(d => selected.has(d.id)).map(d => d.name)
}
/**
 * 返回授权范围内绩效成员，员工仅能读取本人绩效。
 * @param state 绩效演示状态
 * @param actor 当前有效成员
 * @returns 允许读取绩效的成员标识
 */
export function visibleMemberIds(state: DemoState, actor: Person): string[] {
  const departments = managedDepartments(state, actor)
  return state.people.filter(p => p.active && (p.id === actor.id || ['gm', 'hr'].includes(actor.role) || departments.includes(p.department))).map(p => p.id)
}
/**
 * 生成组织目录可见人员，额外保留本人汇报链，不开放汇报链人员的绩效。
 * @param state 绩效演示状态
 * @param actor 当前有效成员
 * @returns 可展示身份关系的人员列表
 */
export function organizationPeople(state: DemoState, actor: Person): Person[] {
  const ids = new Set(visibleMemberIds(state, actor))
  for (const id of [...ids]) {
    let current = state.people.find(p => p.id === id)
    const visited = new Set<string>()
    while (current?.manager && !visited.has(current.manager)) {
      visited.add(current.manager); ids.add(current.manager)
      current = state.people.find(p => p.id === current?.manager)
    }
  }
  return state.people.filter(p => p.active && ids.has(p.id))
}
/**
 * 返回组织树中可见的部门结构，普通员工仅展示本人部门与公司根节点。
 * @param state 绩效演示状态
 * @param actor 当前有效成员
 * @returns 可见部门列表
 */
export function organizationDepartments(state: DemoState, actor: Person): Department[] {
  const departments = new Set([...managedDepartments(state, actor), actor.department])
  return state.departments.filter(d => !d.parentId || departments.has(d.name))
}
