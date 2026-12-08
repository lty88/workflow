<script setup lang="tsx">
  import { computed } from 'vue'
  import { NButton, NEmpty, NTag } from 'naive-ui'
  import { statusLabels } from '@/performance/seed'
  import { dateKey, personName } from '@/performance/engine'
  import type { DemoState, Person, WorkItem } from '@/performance/types'
  import WorkRowActions from './WorkRowActions.vue'
  import { assignmentLabels } from '@/performance/assignment'
  const props = defineProps<{ tasks: WorkItem[]; state: DemoState; actor: Person; hall?: boolean }>()
  const emit = defineEmits<{ open: [id: string]; action: [id: string, value: string, label: string] }>()
  const groups = computed(() =>
    Object.entries(statusLabels)
      .map(([value, label]) => ({ value, label, tasks: props.tasks.filter((t) => t.status === value) }))
      .filter((g) => g.tasks.length)
  )
  /**
   * 转发看板卡片操作，复用列表的原因确认与权限校验。
   * @param id 工作标识
   * @param value 动作码
   * @param label 动作名称
   */
  function requestAction(id: string, value: string, label: string): void {
    emit('action', id, value, label)
  }
</script>
<template>
  <div style="display: flex; gap: 16px; overflow-x: auto; padding: 8px 0" aria-label="授权工作状态看板">
    <section v-for="g in groups" :key="g.value" style="min-width: 240px; max-width: 300px; flex: 1; background: #f5f7fb; padding: 12px; border-radius: 8px">
      <h3>
        {{ g.label }}
        <NTag size="small">{{ g.tasks.length }}</NTag>
      </h3>
      <article v-for="t in g.tasks" :key="t.id" class="pm-panel">
        <NButton text type="primary" style="white-space: normal; text-align: left" @click="emit('open', t.id)">{{ t.title }}</NButton>
        <p>{{ personName(state, t.owner) }} · {{ t.progress }}%</p>
        <p v-if="t.assignment" class="pm-secondary">{{ assignmentLabels[t.assignment.mode] }} · {{ t.assignment.role }}</p>
        <span class="pm-secondary">截止 {{ dateKey(t.due) }}</span>
        <WorkRowActions :state="state" :actor="actor" :task="t" :hall="hall" style="margin-top: 12px" @open="emit('open', $event)" @action="requestAction" />
      </article>
    </section>
  </div>
  <NEmpty v-if="!tasks.length" description="暂无符合筛选的工作" />
</template>
