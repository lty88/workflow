import type { DemoState, WorkItem, Person, DemoCommand } from './types'
const hour = 3600000
/** 获取当前责任段的稳定键，避免延期和退回混淆不同责任。@param task 工作事项 @returns 节点身份键 */
export function responsibilityKey(task: WorkItem): string {
  const node = task.nodes?.at(-1)
  return `${task.status}:${node?.enteredAt || task.createdAt}`
}
/** 按业务阶段确定责任人，待确认及待领取不归责尚未承接的员工。@param task 工作事项 @returns 当前责任人标识 */
export function responsibleFor(task: WorkItem): string {
  if (task.status === 'pending' || task.status === 'open') return task.reviewer
  if (task.status === 'submitted' && task.kind === 'collaboration') return task.creator
  if (['submitted', 'evaluating', 'scoring'].includes(task.status)) return task.reviewer
  return task.owner
}
/** 选取无自批冲突的直接上级，无法确定时由HR独立处理。@param state 状态 @param task 工作 @param applicant 申请人 @returns 审批人标识 */
export function remedyApprover(state: DemoState, task: WorkItem, applicant: string): string {
  const responsible = responsibleFor(task)
  const manager = state.people.find((p) => p.id === responsible)?.manager
  return (
    state.people.find((p) => p.id === manager && p.active && p.id !== applicant)?.id ||
    state.people.find((p) => p.active && p.role === 'hr' && p.id !== applicant && p.id !== responsible)?.id ||
    ''
  )
}
/** 计算当前责任段宽限后的扣分起点；旧工作无宽限快照时沿用0小时。@param task 工作事项 @returns 宽限结束时间戳 */
export function graceDeadline(task: WorkItem): number {
  return (
    Date.parse(task.due) +
    (task.policySnapshot?.graceHours ?? 0) * hour +
    (task.penaltyPauses || []).filter((p) => p.nodeKey === responsibilityKey(task)).reduce((sum, p) => sum + Date.parse(p.to) - Date.parse(p.from), 0)
  )
}
/** 返回辅助状态，不覆盖待确认、进行中等主状态。@param state 当前状态 @param task 工作事项 @returns 补救或超期提示，正常时为空 */
export function remedyLabel(state: DemoState, task: WorkItem): string {
  if (task.deletion || ['done', 'cancelled', 'withdrawn'].includes(task.status)) return ''
  const pending = task.remedies?.find((r) => r.status === 'pending')
  if (pending) return Date.parse(pending.responseDue) < Date.parse(state.clock) ? '补救申请待处理（已提醒）' : '补救申请处理中'
  if (task.actualCompletedAt && task.status === 'active') return '实际完成已核实，待提交成果'
  if (Date.parse(task.due) >= Date.parse(state.clock)) return ''
  if (['pending', 'open'].includes(task.status)) return task.status === 'pending' ? '确认环节逾期，待管理者处理' : '待分派/领取，待管理者协调'
  return Date.parse(state.clock) <= graceDeadline(task) ? '宽限补办中' : '已逾期，可申请补救'
}
/** 办理补救申请及决定，保留事实和账本冲正，不直接覆盖原扣分。@param state 事务副本 @param actor 有效操作人 @param command 补救请求 */
export function executeRemedy(state: DemoState, actor: Person, command: Extract<DemoCommand, { type: 'request-remedy' | 'decide-remedy' }>): void {
  const task = state.tasks.find((t) => t.id === command.id)
  if (!task || task.deletion || ['cancelled', 'withdrawn'].includes(task.status)) throw new Error('当前工作不可申请补救')
  if (!command.reason.trim() || command.reason.length > 5000) throw new Error('请填写具体说明和依据（不超过5000字）')
  task.remedies ||= []
  let detail = command.reason
  if (command.type === 'request-remedy') {
    if (!['extension', 'blocker', 'completed'].includes(command.kind)) throw new Error('补救类型无效')
    if (![task.owner, task.creator, responsibleFor(task)].includes(actor.id)) throw new Error('仅本事项责任人或发起人可申请补救')
    if (task.status === 'done' || task.actualCompletedAt || task.remedies.some((r) => r.status === 'pending') || task.extension?.status === 'pending')
      throw new Error('事项已完成或已有待处理申请，请勿重复提交')
    if (task.status !== 'active' && command.kind === 'completed') throw new Error('仅执行中的工作可补录实际完成时间')
    if (!Number.isFinite(Date.parse(command.due)) || Date.parse(command.due) <= Math.max(Date.parse(task.due), Date.parse(state.clock)))
      throw new Error('预计完成/解决时间须晚于当前时间和原期限')
    if (
      command.kind === 'completed' &&
      (!command.occurredAt ||
        !Number.isFinite(Date.parse(command.occurredAt)) ||
        Date.parse(command.occurredAt) > Date.parse(state.clock) ||
        Date.parse(command.occurredAt) < Date.parse(task.createdAt))
    )
      throw new Error('实际完成时间须介于工作创建与当前时间之间')
    const approver = remedyApprover(state, task, actor.id)
    if (!approver) throw new Error('没有独立复核人，请由HR完善上级映射')
    const responseDue = new Date(Date.parse(state.clock) + (task.policySnapshot?.remedyResponseHours ?? 48) * hour).toISOString()
    task.remedies.push({
      id: `REM-${state.revision}`,
      kind: command.kind,
      status: 'pending',
      by: actor.id,
      approver,
      at: state.clock,
      responseDue,
      nodeKey: responsibilityKey(task),
      originalDue: task.due,
      proposedDue: command.due,
      reason: command.reason,
      ...(command.kind === 'completed' ? { occurredAt: command.occurredAt } : {}),
    })
    state.notices.push({ id: `remedy:${state.revision}`, userId: approver, title: `请处理补救申请：${task.title}`, taskId: task.id, at: state.clock })
  } else {
    const request = task.remedies.find((r) => r.id === command.remedyId && r.status === 'pending')
    if (!request || request.approver !== actor.id || request.by === actor.id) throw new Error('须由指定且无自批冲突的上级处理')
    if (typeof command.approve !== 'boolean' || typeof command.waive !== 'boolean') throw new Error('请选择有效的处理决定')
    const late = state.ledger.filter((e) => e.taskId === task.id && e.key.startsWith('late:') && e.amount < 0 && !state.ledger.some((q) => q.reverses === e.id))
    if (command.approve && command.waive && late.some((e) => e.userId === actor.id || e.period !== state.period.month))
      throw new Error('跨期扣分或本人扣分请通过原周期独立申诉复核')
    if (command.approve) {
      if (request.nodeKey === responsibilityKey(task) && !['done', 'cancelled'].includes(task.status)) {
        if (Date.parse(request.proposedDue) <= Date.parse(state.clock) && request.kind !== 'completed')
          throw new Error('预计时间已过，请退回后重新申请有效期限')
        task.due = request.proposedDue
        if (task.status === 'active') task.executionDue = task.due
        const node = task.nodes?.at(-1)
        if (node) node.due = task.due
        if (request.kind === 'completed') task.actualCompletedAt = request.occurredAt
      }
      if (command.waive)
        for (const entry of late)
          state.ledger.push({
            ...entry,
            id: `L-${state.revision}-${state.ledger.length}`,
            amount: -entry.amount,
            by: actor.id,
            at: state.clock,
            reason: `补救复核减免 ${entry.id}：${command.reason}`,
            key: `remedy-reversal:${entry.id}`,
            reverses: entry.id,
          })
    }
    if (!command.approve) {
      task.penaltyPauses ||= []
      task.penaltyPauses.push({ nodeKey: request.nodeKey, from: request.at, to: state.clock })
    }
    request.status = command.approve ? 'approved' : 'rejected'
    request.decision = { by: actor.id, at: state.clock, reason: command.reason, waive: command.approve && command.waive }
    detail = `${command.approve ? '同意补救' : '退回补救'}；${command.approve && command.waive ? '已批准有效超期扣分减免' : '原扣分不改动'}；${command.reason}`
    state.notices.push({ id: `remedy-result:${state.revision}`, userId: request.by, title: `补救处理结果：${task.title}`, taskId: task.id, at: state.clock })
  }
  task.history.push({
    at: state.clock,
    by: actor.id,
    action: command.type === 'request-remedy' ? '申请超时补救' : '处理超时补救',
    detail,
    revision: state.revision,
    fromStatus: task.status,
    toStatus: task.status,
  })
  state.period.confirmations = []
}

/** 校验备份中的补救、决定和暂停责任段，拒绝伪造或缺失引用。@param state 完整演示状态 */
export function validateRemedies(state: DemoState): void {
  const ids = new Set(state.people.map((p) => p.id))
  for (const task of state.tasks) {
    if (
      task.actualCompletedAt !== undefined &&
      (!Number.isFinite(Date.parse(task.actualCompletedAt)) || Date.parse(task.actualCompletedAt) < Date.parse(task.createdAt))
    )
      throw new Error('实际完成时间无效')
    if (
      task.penaltyPauses !== undefined &&
      (!Array.isArray(task.penaltyPauses) ||
        task.penaltyPauses.length > 1000 ||
        task.penaltyPauses.some(
          (p) =>
            !p ||
            typeof p.nodeKey !== 'string' ||
            !Number.isFinite(Date.parse(p.from)) ||
            !Number.isFinite(Date.parse(p.to)) ||
            Date.parse(p.to) < Date.parse(p.from)
        ))
    )
      throw new Error('责任暂停记录无效')
    if (task.remedies === undefined) continue
    if (!Array.isArray(task.remedies) || task.remedies.length > 1000 || new Set(task.remedies.map((r) => r?.id)).size !== task.remedies.length)
      throw new Error('补救列表无效')
    for (const r of task.remedies) {
      if (
        !r ||
        !r.id ||
        !['extension', 'blocker', 'completed'].includes(r.kind) ||
        !['pending', 'approved', 'rejected'].includes(r.status) ||
        !ids.has(r.by) ||
        !ids.has(r.approver) ||
        r.by === r.approver ||
        ![r.at, r.responseDue, r.originalDue, r.proposedDue].every((d) => typeof d === 'string' && Number.isFinite(Date.parse(d))) ||
        typeof r.reason !== 'string' ||
        !r.reason.trim() ||
        r.reason.length > 5000 ||
        typeof r.nodeKey !== 'string'
      )
        throw new Error('补救申请结构无效')
      if (
        r.kind === 'completed' &&
        (!r.occurredAt ||
          !Number.isFinite(Date.parse(r.occurredAt)) ||
          Date.parse(r.occurredAt) > Date.parse(r.at) ||
          Date.parse(r.occurredAt) < Date.parse(task.createdAt))
      )
        throw new Error('完成补录时间无效')
      if (
        r.status !== 'pending' &&
        (!r.decision ||
          r.decision.by !== r.approver ||
          r.decision.by === r.by ||
          !Number.isFinite(Date.parse(r.decision.at)) ||
          !r.decision.reason?.trim() ||
          typeof r.decision.waive !== 'boolean')
      )
        throw new Error('补救决定记录无效')
    }
  }
}
