/**
 * 从当前种子构造旧版组织备份，覆盖升级兼容而不依赖浏览器存储。
 * @param seed 当前完整演示种子，函数内会克隆，原对象不变
 * @param schema 旧版数据结构版本，支持1、2、3
 * @returns 包含旧部门、旧账号和研发历史任务的备份
 */
export function legacyOrganizationFixture(seed, schema) {
  const state = structuredClone(seed)
  state.schema = schema
  const baseIds = ['lin', 'su', 'qiao', 'yun', 'chen', 'zhou', 'he', 'li', 'wang', 'luo', 'old']
  state.people = state.people.filter((p) => schema === 3 || (schema === 1 ? baseIds.includes(p.id) : !/^(frontend|backend|quality)-/.test(p.id)))
  for (const person of state.people) {
    person.department = person.department.replace('技术研发部', '产品研发部')
    person.scope = person.scope.map((d) => d.replace('技术研发部', '产品研发部'))
    if (person.id === 'lin') person.name = '产品研发部员工1'
    if (person.id === 'yun') person.name = '产品研发部员工2'
    if (person.id === 'chen') person.name = '产品研发部主管'
    if (schema === 1) {
      delete person.account
      person.name = '旧版姓名'
      if (person.id === 'he') person.manager = 'li'
    }
    if (schema === 3 && person.id === 'li') person.scope.push('前端研发部', '后端研发部', '测试研发部')
    if (/^(frontend|backend|quality)-/.test(person.id)) {
      const team = person.id.split('-')[0]
      person.department = { frontend: '前端研发部', backend: '后端研发部', quality: '测试研发部' }[team]
      person.name = person.name.replace('（历史）', '')
      person.active = true
      person.manager = person.role === 'manager' ? 'li' : `${team}-manager`
      person.scope = person.role === 'manager' ? [person.department] : []
    }
  }
  state.departments = state.departments.map((d) => ({ ...d, name: d.name.replace('技术研发部', '产品研发部') }))
  state.tasks = state.tasks.filter((t) => schema !== 1 || !['market-2', 'admin-2'].includes(t.owner))
  for (const task of state.tasks) task.department = task.department.replace('技术研发部', '产品研发部')
  if (schema === 1) delete state.departments
  if (schema === 3)
    for (const team of ['frontend', 'backend', 'quality']) {
      const name = { frontend: '前端研发部', backend: '后端研发部', quality: '测试研发部' }[team]
      state.departments.push({ id: team, name, parentId: 'company', managerId: `${team}-manager`, leaderId: 'li', track: 'research' })
      const task = structuredClone(state.tasks[0])
      Object.assign(task, {
        id: `TECH-${team}-1`,
        title: `${name}迁移验证`,
        owner: `${team}-1`,
        creator: `${team}-manager`,
        reviewer: `${team}-manager`,
        department: name,
      })
      state.tasks.push(task)
    }
  return state
}
