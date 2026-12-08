<script setup lang="tsx">
  import { computed } from 'vue'
  import { NButton } from 'naive-ui'
  import { actionsFor } from '@/performance/engine'
  import type { DemoState, Person, WorkItem } from '@/performance/types'

  const props = defineProps<{ state: DemoState; actor: Person; task: WorkItem; hall?: boolean }>()
  const emit = defineEmits<{ open: [id: string]; action: [id: string, value: string, label: string] }>()
  const actions = computed(() =>
    actionsFor(props.state, props.actor, props.task).filter((item) => ['withdraw', 'delete', 'cancel', 'restore', 'reissue'].includes(item.value))
  )

  /**
   * 为列表提供简短且明确的操作名称。
   * @param value 领域动作码
   * @param label 领域动作名称
   * @returns 列表按钮文案
   */
  function actionLabel(value: string, label: string): string {
    return value === 'withdraw' ? '撤回' : value === 'delete' ? '删除' : label
  }

  /**
   * 点击时重新校验权限与状态，再交由工作区打开原有原因确认表单。
   * @param value 所选动作码
   */
  function requestAction(value: string): void {
    const action = actions.value.find((item) => item.value === value)
    if (action) emit('action', props.task.id, action.value, action.label)
  }
</script>

<template>
  <div class="pm-work-row-actions" style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px">
    <NButton size="small" secondary type="primary" @click="emit('open', task.id)">
      {{ hall && actionsFor(state, actor, task).some((item) => item.value === 'claim') ? '查看并领取' : '查看详情' }}
    </NButton>
    <NButton
      v-for="item in actions"
      :key="item.value"
      size="small"
      secondary
      :type="['delete', 'cancel'].includes(item.value) ? 'error' : 'default'"
      @click="requestAction(item.value)"
    >
      {{ actionLabel(item.value, item.label) }}
    </NButton>
  </div>
</template>
