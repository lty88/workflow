<script setup lang="tsx">
  import WorkBoard from './WorkBoard.vue'
  import { assignmentLabels, assignmentPeers } from '@/performance/assignment'
  import WorkRowActions from './WorkRowActions.vue'
  import { computed, ref } from 'vue'
  import { NButton, NDataTable, NInput, NSelect, NTag } from 'naive-ui'
  import type { DataTableColumns } from 'naive-ui'
  import { canViewWork, dateKey, isOverdue, personName } from '@/performance/engine'
  import { kindLabels, statusLabels } from '@/performance/seed'
  import type { DemoState, Person, WorkItem } from '@/performance/types'
  const props = defineProps<{ state: DemoState; actor: Person; tasks: WorkItem[]; title?: string; hall?: boolean }>()
  const emit = defineEmits<{ open: [id: string]; action: [id: string, value: string, label: string] }>()
  const board = ref(false)
  const search = ref('')
  const status = ref<string | null>(null)
  const kind = ref<string | null>(null)
  const statusOptions = Object.entries(statusLabels).map(([value, label]) => ({ value, label }))
  const kindOptions = Object.entries(kindLabels).map(([value, label]) => ({ value, label }))
  const filtered = computed(() =>
    props.tasks.flatMap((task) => {
      const candidates =
        props.hall && task.assignment && task.groupId ? [task, ...assignmentPeers(props.state, task).filter((peer) => peer.id !== task.id)] : [task]
      const match = candidates.find((item) => (!props.hall || !item.deletion) && canViewWork(props.state, props.actor, item) && matchesFilters(item))
      return match ? [match] : []
    })
  )
  /**
   * 按可见成员、分工及工作状态筛选，同组任一分工符合即可在大厅定位展示。
   * @param task 待筛选执行记录
   * @returns 是否符合当前筛选
   */
  function matchesFilters(task: WorkItem): boolean {
    return (
      (!status.value || task.status === status.value) &&
      (!kind.value || task.kind === kind.value) &&
      (!search.value ||
        `${task.title}${task.id}${personName(props.state, task.owner)}${task.assignment?.role || ''}`.toLowerCase().includes(search.value.toLowerCase()))
    )
  }
  /**
   * 打开事项详情，由父容器再次校验数据范围。
   * @param id 工作标识
   */
  function open(id: string): void {
    emit('open', id)
  }
  /**
   * 转发所选工作的行操作，由父容器校验并弹出确认表单。
   * @param id 工作标识
   * @param value 动作码
   * @param label 动作名称
   */
  function requestAction(id: string, value: string, label: string): void {
    emit('action', id, value, label)
  }
  /**
   * 将状态转换为语义颜色。
   * @param item 工作事项
   * @returns 标签颜色
   */
  function tone(item: WorkItem): 'error' | 'success' | 'warning' | 'info' | 'default' {
    return isOverdue(props.state, item)
      ? 'error'
      : item.status === 'done'
        ? 'success'
        : ['submitted', 'evaluating', 'scoring', 'pending'].includes(item.status)
          ? 'warning'
          : 'info'
  }
  /**
   * 渲染可通过键盘打开的事项标题。
   * @param row 工作事项
   * @returns 标题按钮与来源
   */
  function renderTitle(row: WorkItem) {
    return (
      <div>
        <NButton text class="pm-task-title" onClick={/** 打开所选事项。 */ () => open(row.id)}>
          {row.title}
        </NButton>
        <div class="pm-secondary">
          {row.id} · {kindLabels[row.kind]}
          {row.assignment ? ` · ${assignmentLabels[row.assignment.mode]}` : row.groupId ? ' · 历史多人拆分' : ''}
          {row.assignment?.mode === 'team' ? ` · ${row.assignment.role}` : ''}
          {props.hall && row.assignment && row.groupId
            ? ` · 已承接 ${assignmentPeers(props.state, row).filter((peer) => peer.owner).length}/${row.assignment.capacity} 人`
            : ''}
        </div>
      </div>
    )
  }
  /**
   * 渲染负责人名称。
   * @param row 工作事项
   * @returns 成员名称
   */
  function renderOwner(row: WorkItem) {
    return (
      <div class="pm-person">
        <span class="pm-avatar small">{personName(props.state, row.owner).slice(0, 1)}</span>
        {personName(props.state, row.owner)}
      </div>
    )
  }
  /**
   * 渲染状态并强调超时。
   * @param row 工作事项
   * @returns 状态标签
   */
  function renderStatus(row: WorkItem) {
    return (
      <NTag type={tone(row)} size="small" bordered={false}>
        {isOverdue(props.state, row) ? '已逾期' : statusLabels[row.status]}
      </NTag>
    )
  }
  /**
   * 渲染进度，成果验收与进度分别展示。
   * @param row 工作事项
   * @returns 进度条
   */
  function renderProgress(row: WorkItem) {
    return (
      <div class="pm-progress-cell">
        <div class="pm-bar">
          <i style={{ width: `${row.progress}%` }} />
        </div>
        <span>{row.progress}%</span>
      </div>
    )
  }
  /**
   * 渲染截止日期。
   * @param row 工作事项
   * @returns 日期文本
   */
  function renderDue(row: WorkItem) {
    return <span class={{ 'pm-danger': isOverdue(props.state, row) }}>{dateKey(row.due)}</span>
  }
  /**
   * 渲染详情及当前身份有权执行的撤回、删除等行操作。
   * @param row 工作事项
   * @returns 与详情权限一致的操作按钮组
   */
  function renderAction(row: WorkItem) {
    return <WorkRowActions state={props.state} actor={props.actor} task={row} hall={props.hall} onOpen={open} onAction={requestAction} />
  }
  const columns: DataTableColumns<WorkItem> = [
    { title: '工作事项', key: 'title', minWidth: 260, render: renderTitle },
    { title: '负责人', key: 'owner', width: 135, render: renderOwner },
    { title: '状态', key: 'status', width: 110, render: renderStatus },
    { title: '完成进度', key: 'progress', width: 155, render: renderProgress },
    { title: '截止日期', key: 'due', width: 125, render: renderDue },
    { title: '操作', key: 'actions', width: 250, fixed: 'right', render: renderAction },
  ]
  /**
   * 提供稳定行标识，避免筛选时复用错误行。
   * @param row 工作事项
   * @returns 工作标识
   */
  function rowKey(row: WorkItem): string {
    return row.id
  }
</script>
<template>
  <section class="pm-panel">
    <div class="pm-panel-heading">
      <div>
        <h2>{{ title || '工作事项' }}</h2>
        <span class="pm-secondary">
          {{ filtered.length }} 项工作 · {{ hall ? '本部门可见任务总览，领取后仍保留，可按状态筛选' : '同一份记录，贯穿执行与评价' }}
        </span>
      </div>
    </div>
    <div class="gap mb">
      <NButton :type="!board ? 'primary' : 'default'" @click="board = false">列表</NButton>
      <NButton :type="board ? 'primary' : 'default'" @click="board = true">看板</NButton>
    </div>
    <div class="pm-filters">
      <NInput v-model:value="search" clearable placeholder="搜索工作名称、编号或负责人" aria-label="搜索工作" />
      <NSelect v-model:value="kind" clearable :options="kindOptions" placeholder="全部类型" aria-label="工作类型" />
      <NSelect v-model:value="status" clearable :options="statusOptions" placeholder="全部状态" aria-label="工作状态" />
    </div>
    <WorkBoard v-if="board" :tasks="filtered" :state="state" :actor="actor" :hall="hall" @open="open" @action="requestAction" />
    <NDataTable v-else :columns="columns" :data="filtered" :row-key="rowKey" :pagination="{ pageSize: 8 }" :bordered="false" :scroll-x="1035" />
  </section>
</template>
