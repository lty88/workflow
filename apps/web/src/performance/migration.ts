import { createDemoSeed } from './seed'
/**
 * 将旧版测试组织合并到技术研发部，保留历史账本与快照，并留痕转交未完成工作。
 * @param raw 从浏览器存储或备份读取的数据
 * @returns 已统一研发组织且保留原始业务记录的数据；非旧版输入保持不变
 */
export function migrateOrganization(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw
  const source = raw as Record<string, unknown>
  if (![1, 2, 3].includes(Number(source.schema)) || !Array.isArray(source.people)) return raw
  const seed = createDemoSeed()
  const baseIds = ['lin', 'su', 'qiao', 'yun', 'chen', 'zhou', 'he', 'li', 'wang', 'luo', 'old']
  const addedIds = ['market-2', 'admin-2', 'admin-leader']
  const retiredIds = seed.people.filter((p) => /^(frontend|backend|quality)-/.test(p.id)).map((p) => p.id)
  const legacyIds = source.schema === 1 ? baseIds : [...baseIds, ...addedIds, ...(source.schema === 3 ? retiredIds : [])]
  if (source.people.length !== legacyIds.length || new Set(source.people.map((p) => p?.id)).size !== legacyIds.length) throw new Error('旧版人员映射不完整')
  for (const id of legacyIds) {
    const old = source.people.find((p) => p?.id === id)
    const person = structuredClone(seed.people.find((p) => p.id === id)!)
    person.department = person.department.replace('技术研发部', '产品研发部')
    person.scope = person.scope.map((d) => d.replace('技术研发部', '产品研发部'))
    if (id === 'lin') person.name = '产品研发部员工1'
    if (id === 'yun') person.name = '产品研发部员工2'
    if (id === 'chen') person.name = '产品研发部主管'
    if (source.schema === 1 && id === 'he') person.manager = 'li'
    if (source.schema === 3 && id === 'li') person.scope.push('前端研发部', '后端研发部', '测试研发部')
    if (retiredIds.includes(id)) {
      const team = id.split('-')[0]!
      const department = { frontend: '前端研发部', backend: '后端研发部', quality: '测试研发部' }[team as 'frontend' | 'backend' | 'quality']
      person.department = department
      person.name = person.name.replace('（历史）', '')
      person.active = true
      person.scope = person.role === 'manager' ? [department] : []
      person.manager = person.role === 'manager' ? 'li' : `${team}-manager`
    }
    if (
      !old ||
      ['role', 'department', 'manager', 'active', 'track'].some((k) => old[k] !== person[k as keyof typeof person]) ||
      JSON.stringify(old.scope) !== JSON.stringify(person.scope)
    )
      throw new Error('旧版组织权限映射被修改，无法安全迁移')
    if (source.schema !== 1 && (old.account !== person.account || old.name !== person.name)) throw new Error('旧版测试账号不匹配')
  }
  const result = structuredClone(source)
  result.schema = 4
  result.revision = Number.isInteger(source.revision) ? Number(source.revision) + 1 : source.revision
  result.people = seed.people
  result.departments = seed.departments
  const period = result.period as Record<string, unknown> | undefined
  if (Array.isArray(result.tasks) && period?.status !== 'sealed') {
    for (const task of result.tasks as Record<string, unknown>[]) {
      const before = { owner: task.owner, creator: task.creator, reviewer: task.reviewer, department: task.department }
      if (['done', 'cancelled'].includes(String(task.status))) continue
      for (const key of ['owner', 'creator', 'reviewer']) {
        const id = String(task[key])
        if (retiredIds.includes(id)) task[key] = id.endsWith('-manager') ? 'chen' : id.startsWith('frontend-') ? 'lin' : 'yun'
      }
      if (['产品研发部', '前端研发部', '后端研发部', '测试研发部'].includes(String(task.department))) task.department = '技术研发部'
      if (
        JSON.stringify(before) !== JSON.stringify({ owner: task.owner, creator: task.creator, reviewer: task.reviewer, department: task.department }) &&
        Array.isArray(task.history)
      )
        task.history.push({
          at: result.clock,
          by: 'chen',
          action: '研发组织合并转交',
          detail: `原归属：${JSON.stringify(before)}；当前：${JSON.stringify({ owner: task.owner, creator: task.creator, reviewer: task.reviewer, department: task.department })}`,
        })
    }
    if (period?.status === 'open')
      for (const task of seed.tasks.filter((t) => addedIds.includes(t.owner)))
        if (!result.tasks.some((t: Record<string, unknown>) => t.id === task.id)) result.tasks.push(structuredClone(task))
  }
  return result
}
