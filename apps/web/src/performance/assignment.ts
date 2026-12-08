import type { DemoState, Person, PreparedAssignment, TaskDraft, WorkItem } from './types'
export const assignmentLabels = { single: '单人负责', team: '多人协作', independent: '每人独立完成' } as const
/**
 * 将明确的任务模式转换为固定执行名额，旧草稿仍按原多人均分规则解释。
 * @param draft 发布表单
 * @param actor 当前发起人
 * @returns 去重执行人及每个名额的模式与工作量快照
 */
export function prepareAssignment(draft: TaskDraft, actor: Person): PreparedAssignment {
  const owners = ['self', 'plan'].includes(draft.kind) ? [actor.id] : [...new Set(draft.owners)]
  const config = draft.assignment
  if (!config) return { owners: owners.length ? owners : [''] }
  if (!Object.hasOwn(assignmentLabels, config.mode)) throw new Error('请选择有效的执行模式')
  if (['self', 'plan'].includes(draft.kind) && config.mode !== 'single') throw new Error('自发工作及个人计划使用单人负责模式')
  if (config.mode !== 'single' && !['manager', 'leader', 'hr', 'gm'].includes(actor.role)) throw new Error('多人任务请由主管及以上人员发起')
  if (!Number.isInteger(config.capacity) || config.capacity < 1 || config.capacity > 100) throw new Error('领取名额须为1至100的整数')
  if (config.mode === 'single' && (owners.length > 1 || config.capacity !== 1)) throw new Error('单人负责只能指定一名执行人或开放一个领取名额')
  const slots = config.mode === 'team' ? config.slots : []
  const capacity = config.mode === 'single' ? 1 : config.mode === 'independent' && owners.length ? owners.length : config.capacity
  if (config.mode !== 'single' && capacity < 2) throw new Error('多人模式至少需要两个执行名额')
  if (config.mode === 'team' && (!Array.isArray(slots) || slots.length !== capacity)) throw new Error('请为每个协作名额设置分工及贡献比例')
  if (
    slots.some(
      (slot) =>
        !slot ||
        typeof slot.ownerId !== 'string' ||
        typeof slot.role !== 'string' ||
        !slot.role.trim() ||
        slot.role.length > 200 ||
        !Number.isFinite(slot.share) ||
        slot.share < 0 ||
        slot.share > 100
    )
  )
    throw new Error('协作分工不能为空，贡献比例须在0至100之间')
  if (config.mode === 'team' && Math.abs(slots.reduce((sum, slot) => sum + slot.share, 0) - 100) > 0.000001) throw new Error('协作贡献比例合计必须为100%')
  const assigned = config.mode === 'team' ? slots.map((slot) => slot.ownerId) : owners.length ? owners : Array<string>(capacity).fill('')
  const nonempty = assigned.filter(Boolean)
  if (new Set(nonempty).size !== nonempty.length) throw new Error('同一人不能重复占用同一任务的执行名额')
  return {
    owners: assigned,
    assignments: assigned.map((_, index) => ({
      mode: config.mode,
      leadId: config.leadId || actor.id,
      capacity,
      budget: draft.points,
      role: config.mode === 'team' ? slots[index]!.role.trim() : config.mode === 'independent' ? '独立交付' : '负责交付',
      share: config.mode === 'team' ? slots[index]!.share : 100,
    })),
  }
}
/**
 * 读取同一逻辑任务下的全部固定名额，包含撤回记录以保留名额及预算历史。
 * @param state 当前状态
 * @param task 任一执行名额
 * @returns 同组名额或单人任务
 */
export function assignmentPeers(state: DemoState, task: WorkItem): WorkItem[] {
  return task.assignment && task.groupId ? state.tasks.filter((item) => item.groupId === task.groupId) : [task]
}
/**
 * 校验当前成员是否可领取此名额，防止同组重复领取及目录条线不匹配。
 * @param state 当前状态
 * @param actor 当前成员
 * @param task 待领取名额
 * @returns 是否满足领取条件
 */
export function canClaimAssignment(state: DemoState, actor: Person, task: WorkItem): boolean {
  if (!actor.active || actor.role !== 'employee' || task.deletion || task.status !== 'open' || task.owner || task.department !== actor.department) return false
  if (task.projectId && !state.projects?.some((p) => p.id === task.projectId && p.members.includes(actor.id))) return false
  const catalog = task.catalogSnapshot || state.catalogs.find((c) => c.id === task.catalogId)
  if (task.scoringEnabled !== false && catalog?.track !== 'all' && catalog?.track !== actor.track) return false
  return !task.assignment || !assignmentPeers(state, task).some((peer) => peer.owner === actor.id)
}
/**
 * 仅允许管理发起人或HR在组内尚无账本且仍可办理时调整协作贡献。
 * @param state 当前状态
 * @param actor 当前成员
 * @param task 协作名额
 * @returns 是否允许重新分配工作量
 */
export function canAllocateAssignment(state: DemoState, actor: Person, task: WorkItem): boolean {
  const peers = assignmentPeers(state, task)
  return (
    task.assignment?.mode === 'team' &&
    actor.active &&
    (actor.id === task.creator || actor.role === 'hr') &&
    ['manager', 'leader', 'gm', 'hr'].includes(actor.role) &&
    peers.every((p) => !p.deletion && !['cancelled', 'withdrawn', 'done'].includes(p.status)) &&
    !state.ledger.some((entry) => peers.some((p) => p.id === entry.taskId))
  )
}
/**
 * 识别已发布到大厅的旧新任务，领取历史仍保持部门进度可见。
 * @param task 工作记录
 * @returns 是否具有大厅发布来源
 */
export function publishedInHall(task: WorkItem): boolean {
  return task.publishedToHall === true || (!task.owner && task.status === 'open') || task.history.some((item) => item.action === '领取任务')
}
/**
 * 校验备份中的模式快照、名额上限及协作预算，拒绝重复占位或伪造工作量。
 * @param state 已完成基础校验的状态
 */
export function validateAssignments(state: DemoState): void {
  for (const task of state.tasks) {
    if (task.publishedToHall !== undefined && typeof task.publishedToHall !== 'boolean') throw new Error('大厅发布标记无效')
    const a = task.assignment
    if (a === undefined) continue
    if (!a || typeof a !== 'object') throw new Error('任务模式快照无效')
    if (
      !Object.hasOwn(assignmentLabels, a.mode) ||
      !Number.isInteger(a.capacity) ||
      a.capacity < 1 ||
      a.capacity > 100 ||
      !state.people.some((p) => p.id === a.leadId) ||
      typeof a.role !== 'string' ||
      !a.role.trim() ||
      a.role.length > 200 ||
      !Number.isFinite(a.budget) ||
      a.budget < 0 ||
      a.budget > 100 ||
      !Number.isFinite(a.share) ||
      a.share < 0 ||
      a.share > 100
    )
      throw new Error('任务模式或分工快照无效')
    const peers = assignmentPeers(state, task)
    if (a.mode === 'single' ? a.capacity !== 1 || !!task.groupId : a.capacity < 2 || !task.groupId || peers.length !== a.capacity)
      throw new Error('任务执行名额与模式不一致')
    if (
      peers.some(
        (peer) =>
          !peer.assignment ||
          peer.assignment.mode !== a.mode ||
          peer.assignment.capacity !== a.capacity ||
          peer.assignment.budget !== a.budget ||
          peer.assignment.leadId !== a.leadId ||
          peer.creator !== task.creator ||
          peer.kind !== task.kind
      )
    )
      throw new Error('同组任务模式快照不一致')
    const ids = peers.map((peer) => peer.owner).filter(Boolean)
    if (new Set(ids).size !== ids.length) throw new Error('同组任务包含重复执行人')
    if (
      a.mode === 'team'
        ? Math.abs(peers.reduce((sum, peer) => sum + peer.assignment!.share, 0) - 100) > 0.000001 ||
          Math.abs(task.points - (a.budget * a.share) / 100) > 0.000001
        : a.share !== 100 || task.points !== a.budget
    )
      throw new Error('任务工作量与贡献比例不一致')
  }
}
