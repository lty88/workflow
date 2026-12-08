import { assignmentPeers } from './assignment'
import { actionsFor, canViewWork } from './engine'
import type { DemoState, Person, WorkItem, WorkRelationship } from './types'
/**
 * 判断是否为新模式的协作执行成员或总负责人，不授予他人办理权限。
 * @param state 当前状态
 * @param actor 当前成员
 * @param task 执行记录
 * @returns 是否属于同一协作任务或协调责任范围
 */
function assignmentParticipant(state: DemoState, actor: Person, task: WorkItem): boolean {
  return (
    task.assignment?.leadId === actor.id ||
    (task.assignment?.mode === 'team' && assignmentPeers(state, task).some((peer) => !peer.deletion && peer.owner === actor.id))
  )
}
/**
 * 列出本人负责或发起且未移入回收站的工作，确保已派发事项可见、已删除记录不混入正常列表。
 * @param state 当前绩效状态
 * @param actor 当前有效成员
 * @param relationship 全部相关、我负责、我发起或显式协同/项目参与的筛选口径
 * @returns 当前身份可见且符合本人关系的工作事项
 */
export function personalWork(state: DemoState, actor: Person, relationship: WorkRelationship = 'all'): WorkItem[] {
  return state.tasks.filter(
    (task) =>
      !task.deletion &&
      canViewWork(state, actor, task) &&
      (relationship === 'assigned'
        ? task.owner === actor.id
        : relationship === 'created'
          ? task.creator === actor.id
          : relationship === 'participating'
            ? assignmentParticipant(state, actor, task) ||
              !!task.participants?.includes(actor.id) ||
              (!!task.projectId && state.projects?.some((p) => p.id === task.projectId && p.members.includes(actor.id)) === true)
            : task.owner === actor.id || task.creator === actor.id || assignmentParticipant(state, actor, task))
  )
}

/**
 * 列出本部门全部授权状态的任务，领取后不移除；多人任务以一个逻辑任务展示。
 * @param state 当前状态
 * @param actor 当前成员
 * @returns 优先定位本人可领取名额的部门任务总览
 */
export function hallWork(state: DemoState, actor: Person): WorkItem[] {
  const visible = state.tasks.filter((task) => !task.deletion && task.department === actor.department && canViewWork(state, actor, task))
  const groups = new Map<string, WorkItem[]>()
  for (const task of visible) {
    const key = task.assignment && task.groupId ? task.groupId : task.id
    groups.set(key, [...(groups.get(key) || []), task])
  }
  return [...groups.values()].map(
    (peers) =>
      peers.find((task) => actionsFor(state, actor, task).some((action) => action.value === 'claim')) ||
      peers.find((task) => task.owner === actor.id) ||
      peers[0]!
  )
}
