import { publishedInHall } from './assignment'
import { managedDepartments } from './organization'
import type { DemoState, Person, ProjectGroup, WorkItem } from './types'
/**
 * 读取当前成员获准参与的项目组，管理范围不替代显式项目成员资格。
 * @param state 当前绩效状态
 * @param actor 当前有效身份
 * @returns 本人参与或负责的项目组；HR和总经理可查看全部
 */
export function accessibleProjects(state: DemoState, actor: Person): ProjectGroup[] {
  if (!actor.active) return []
  return (state.projects || []).filter((project) => project.managerId === actor.id || project.members.includes(actor.id) || ['hr', 'gm'].includes(actor.role))
}
/**
 * 判断是否有资格创建或维护项目组，不允许普通员工自行扩展他人权限。
 * @param state 当前绩效状态
 * @param actor 当前有效身份
 * @param project 要维护的项目，缺省表示新建
 * @returns 是否可维护该项目及其成员
 */
export function canManageProject(state: DemoState, actor: Person, project?: ProjectGroup): boolean {
  return (
    actor.active &&
    (project ? project.managerId === actor.id || ['hr', 'gm'].includes(actor.role) : ['manager', 'leader', 'hr', 'gm'].includes(actor.role)) &&
    (['hr', 'gm'].includes(actor.role) || managedDepartments(state, actor).length > 0)
  )
}
/**
 * 根据显式协同、部门公开或项目成员关系补充工作可见性，不授予办理或积分权限。
 * @param state 当前绩效状态
 * @param actor 当前有效身份
 * @param task 要查询的工作
 * @returns 是否属于获准只读协作范围，回收站记录不向旁观成员开放
 */
export function canViewSharedWork(state: DemoState, actor: Person, task: WorkItem): boolean {
  if (!actor.active || task.deletion) return false
  if ((publishedInHall(task) && actor.department === task.department) || task.assignment?.leadId === actor.id) return true
  if (task.participants?.includes(actor.id)) return true
  if (task.visibility === 'department' && actor.department === task.department) return true
  if (task.visibility === 'project' && task.projectId && accessibleProjects(state, actor).some((p) => p.id === task.projectId)) return true
  return (
    !!task.groupId &&
    task.assignment?.mode !== 'independent' &&
    state.tasks.some((peer) => peer.groupId === task.groupId && !peer.deletion && [peer.owner, peer.creator, peer.reviewer].includes(actor.id))
  )
}
/**
 * 检查工作内评价细节的权限，与只看进度和项目成员资格分开。
 * @param state 当前绩效状态
 * @param actor 当前有效身份
 * @param task 要查询的工作
 * @returns 是否可看该事项的评价依据；个人积分仍由原账本权限控制
 */
export function canReadEvaluation(state: DemoState, actor: Person, task: WorkItem): boolean {
  return (
    actor.active &&
    ([task.owner, task.creator, task.reviewer].includes(actor.id) ||
      ['hr', 'gm'].includes(actor.role) ||
      managedDepartments(state, actor).includes(task.department) ||
      (task.kind === 'collaboration' && state.people.find((p) => p.id === task.creator)?.manager === actor.id))
  )
}
