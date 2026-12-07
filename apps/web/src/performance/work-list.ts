import { canViewWork } from './engine'
import type { DemoState, Person, WorkItem, WorkRelationship } from './types'
/**
 * 列出本人负责或发起且未移入回收站的工作，确保已派发事项可见、已删除记录不混入正常列表。
 * @param state 当前绩效状态
 * @param actor 当前有效成员
 * @param relationship 全部相关、我负责或我发起的筛选口径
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
          : task.owner === actor.id || task.creator === actor.id)
  )
}
