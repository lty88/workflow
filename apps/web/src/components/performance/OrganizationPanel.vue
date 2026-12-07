<script setup lang="tsx">
  import { computed, defineAsyncComponent, ref } from 'vue'
  import { NAlert, NButton, NEmpty, NInput, NSelect, NTag, NTree } from 'naive-ui'
  import type { TreeOption } from 'naive-ui'
  import type { BusinessGraphModel, GraphSelection } from '@/components/graph/types'
  import { managedDepartments, organizationDepartments, organizationPeople, visibleMemberIds } from '@/performance/organization'
  import { personName } from '@/performance/engine'
  import { roleLabels, trackLabels } from '@/performance/seed'
  import type { DemoState, Person } from '@/performance/types'
  const props = defineProps<{ state: DemoState; actor: Person }>()
  const emit = defineEmits<{ switch: [id: string]; team: [] }>()
  const BusinessGraph = defineAsyncComponent(/** 按需加载项目已有的G6业务图组件。 @returns G6组件模块 */ () => import('@/components/graph/BusinessGraph.vue'))
  const department = ref<string | null>(null)
  const search = ref('')
  const role = ref<string | null>('employee')
  const selectedKey = ref('')
  const people = computed(() => organizationPeople(props.state, props.actor))
  const departments = computed(() => organizationDepartments(props.state, props.actor))
  const managed = computed(() => managedDepartments(props.state, props.actor))
  const scopeIds = computed(() => visibleMemberIds(props.state, props.actor))
  const staff = computed(() => people.value.filter((p) => scopeIds.value.includes(p.id) && p.role === 'employee'))
  const departmentOptions = computed(() => departments.value.filter((d) => d.parentId).map((d) => ({ label: d.name, value: d.name })))
  const rows = computed(() =>
    people.value.filter(
      (p) =>
        (!department.value || p.department === department.value) &&
        (!role.value || p.role === role.value) &&
        (!search.value || `${p.name} ${p.account}`.includes(search.value))
    )
  )
  const graph = computed<BusinessGraphModel>(() => {
    const nodes: NonNullable<BusinessGraphModel['data']['nodes']> = []
    const edges: NonNullable<BusinessGraphModel['data']['edges']> = []
    nodes.push({
      id: 'company',
      data: { label: '公司', summary: '组织与汇报关系', kind: 'department', businessId: 'company', tone: 'normal' },
      style: { labelText: '公司\n组织与汇报关系', fill: '#e6edff', stroke: '#9ab3e7', labelFill: '#263854' },
    })
    for (const person of people.value.filter((p) => ['leader', 'gm', 'hr'].includes(p.role))) {
      const summary = roleLabels[person.role]
      nodes.push({
        id: `member:${person.id}`,
        data: { label: person.name, summary, kind: 'member', businessId: person.id, tone: 'normal' },
        style: { labelText: `${person.name}\n${person.account}`, fill: '#f0edff', stroke: '#b8a8e6', labelFill: '#594581' },
      })
      edges.push({
        id: `relation:${person.id}`,
        source: person.manager && people.value.some((p) => p.id === person.manager) ? `member:${person.manager}` : 'company',
        target: `member:${person.id}`,
      })
    }
    for (const item of departments.value.filter((d) => d.parentId)) {
      const count = staff.value.filter((p) => p.department === item.name).length
      nodes.push({
        id: `dept:${item.id}`,
        data: { label: item.name, summary: `${count}名可见员工`, kind: 'department', businessId: item.id, tone: 'normal' },
        style: {
          labelText: `${item.name}\n${count}名可见员工 · ${trackLabels[item.track as keyof typeof trackLabels] || '综合'}`,
          fill: '#edf3ff',
          stroke: '#a9bee9',
          labelFill: '#315eaa',
        },
      })
      edges.push({
        id: `department:${item.id}`,
        source: people.value.some((p) => p.id === item.leaderId) ? `member:${item.leaderId}` : 'company',
        target: `dept:${item.id}`,
      })
      for (const person of people.value.filter((p) => p.department === item.name && !['leader', 'gm', 'hr'].includes(p.role))) {
        nodes.push({
          id: `member:${person.id}`,
          data: { label: person.name, summary: person.account, kind: 'member', businessId: person.id, tone: 'normal' },
          style: {
            labelText: `${person.name}\n${person.account}`,
            fill: person.role === 'manager' ? '#eaf7f1' : '#ffffff',
            stroke: person.role === 'manager' ? '#90c9b0' : '#d5deed',
            labelFill: '#314a67',
          },
        })
        edges.push({
          id: `relation:${person.id}`,
          source: person.role === 'manager' ? `dept:${item.id}` : `member:${person.manager}`,
          target: `member:${person.id}`,
        })
      }
    }
    return { data: { nodes, edges } }
  })
  const tree = computed<TreeOption[]>(() => {
    const nodes = graph.value.data.nodes || []
    const edges = graph.value.data.edges || []
    /** 构造具有完整授权汇报链的可访问树节点。
     * @param id 图节点标识
     * @returns Naive UI树节点及其子节点
     */
    function branch(id: string): TreeOption {
      const node = nodes.find((n) => n.id === id)
      return { key: id, label: String(node?.data?.label || id), children: edges.filter((e) => e.source === id).map((e) => branch(e.target)) }
    }
    return [branch('company')]
  })
  /** 将树选择与图形及成员筛选同步。
   * @param keys 当前选中节点标识
   */
  function selectTree(keys: Array<string | number>): void {
    if (!keys.length) {
      clear()
      return
    }
    const key = String(keys[0])
    selectNode({ graphId: key, id: key.includes(':') ? key.split(':')[1]! : 'company', kind: key.startsWith('member:') ? 'member' : 'department' })
  }
  /** 点击图节点联动成员清单，不改变账号权限。 @param selection 当前图节点 */
  function selectNode(selection: GraphSelection): void {
    selectedKey.value = selection.graphId
    if (selection.kind === 'department') {
      department.value = props.state.departments.find((d) => d.id === selection.id && d.parentId)?.name || null
      search.value = ''
      role.value = 'employee'
    } else {
      department.value = null
      role.value = null
      search.value = props.state.people.find((p) => p.id === selection.id)?.account || ''
    }
  }
  /** 清除图形筛选并恢复可见员工清单。 */
  function clear(): void {
    selectedKey.value = ''
    department.value = null
    search.value = ''
    role.value = 'employee'
  }
  /** 根据当前成员获取必要的汇报链说明。 @param person 组织成员 @returns 直属上级名称 */
  function supervisor(person: Person): string {
    return person.manager ? personName(props.state, person.manager) : '公司最高负责人'
  }
</script>
<template>
  <NAlert type="info" :bordered="false" class="mb">
    已建立{{
      state.departments.filter((d) => d.parentId).length
    }}个业务部门，每部门2名员工和1名主管。组织图按当前身份裁剪；主管只管理本人部门，分管领导查看分管部门，员工绩效仅本人可见。
  </NAlert>
  <section class="pm-panel">
    <div class="pm-panel-heading">
      <div>
        <h2>组织架构</h2>
        <span class="pm-secondary">公司 → 分管领导 → 部门 → 主管 → 员工</span>
      </div>
      <div class="gap">
        <NTag :bordered="false" type="info">
          {{ actor.role === 'employee' ? '本人部门与汇报链' : ['hr', 'gm'].includes(actor.role) ? '全公司组织' : managed.join('、') }}
        </NTag>
        <NButton @click="clear">清除筛选</NButton>
      </div>
    </div>
    <div class="pm-organization-layout">
      <div class="pm-organization-tree">
        <h3>部门与汇报关系</h3>
        <NTree :data="tree" block-line default-expand-all :selected-keys="selectedKey ? [selectedKey] : []" @update:selected-keys="selectTree" />
      </div>
      <div class="pm-organization-graph">
        <BusinessGraph
          :model="graph"
          :selected-key="selectedKey"
          :height="520"
          :node-width="240"
          label="公司绩效组织架构"
          direction="TB"
          @select="selectNode"
          @clear="clear"
        />
      </div>
    </div>
    <p class="pm-note">点击部门筛选员工，点击成员查看账号及上级。图中保留必要的汇报链，不因此开放上级或其他部门的绩效明细。</p>
  </section>
  <section class="pm-panel">
    <div class="pm-panel-heading">
      <div>
        <h2>{{ actor.role === 'manager' ? '本部门员工与测试账号' : '可见成员与测试账号' }}</h2>
        <span class="pm-secondary">{{ rows.length }} 个账号 · 纯前端身份切换，无真实登录口令</span>
      </div>
      <NButton v-if="actor.role !== 'employee'" secondary type="primary" @click="emit('team')">查看范围内团队任务</NButton>
    </div>
    <div class="pm-filters">
      <NInput v-model:value="search" clearable placeholder="搜索部门员工名或测试账号" aria-label="搜索测试账号" />
      <NSelect v-model:value="department" clearable :options="departmentOptions" placeholder="全部可见部门" aria-label="组织部门筛选" />
      <NSelect
        v-model:value="role"
        clearable
        :options="Object.entries(roleLabels).map(([value, label]) => ({ value, label }))"
        placeholder="全部角色"
        aria-label="组织角色筛选"
      />
    </div>
    <div class="pm-native-table">
      <table>
        <thead>
          <tr>
            <th>测试成员</th>
            <th>测试账号</th>
            <th>角色 / 部门</th>
            <th>直属上级</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="person in rows" :key="person.id">
            <td>
              <strong>{{ person.name }}</strong>
              <small>{{ trackLabels[person.track] }}</small>
            </td>
            <td>
              <code>{{ person.account }}</code>
            </td>
            <td>
              {{ roleLabels[person.role] }}
              <small>{{ person.department }}</small>
            </td>
            <td>{{ supervisor(person) }}</td>
            <td>
              <NButton size="small" :disabled="person.id === actor.id" @click="emit('switch', person.id)">
                {{ person.id === actor.id ? '当前身份' : '切换体验' }}
              </NButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <NEmpty v-if="!rows.length" description="当前筛选下没有可见成员" class="pm-empty" />
  </section>
</template>

<style scoped>
  .pm-organization-layout {
    display: grid;
    grid-template-columns: 270px minmax(0, 1fr);
    gap: 18px;
  }
  .pm-organization-tree {
    border: 1px solid #e7ebf2;
    border-radius: 10px;
    padding: 15px 10px;
    max-height: 520px;
    overflow: auto;
  }
  .pm-organization-tree h3 {
    font-size: 14px;
    padding: 0 8px;
    color: #64738a;
  }
  .pm-organization-graph {
    min-width: 0;
  }
  @media (max-width: 1100px) {
    .pm-organization-layout {
      grid-template-columns: 1fr;
    }
    .pm-organization-tree {
      max-height: 400px;
    }
  }
</style>
