<script setup lang="tsx">
  import { computed, ref } from 'vue'
  import { NButton, NSelect, NTag } from 'naive-ui'
  import { actionsFor } from '@/performance/engine'
  import type { DemoState, Person, WorkItem, DemoCommand } from '@/performance/types'
  const props = defineProps<{ task: WorkItem; state: DemoState; actor: Person }>()
  const emit = defineEmits<{ run: [command: DemoCommand] }>()
  const owner = ref<string | null>(null)
  const canDispatch = computed(() => actionsFor(props.state, props.actor, props.task).some((a) => a.value === 'dispatch'))
  const options = computed(() =>
    props.state.people
      .filter(
        (p) =>
          p.active &&
          p.role === 'employee' &&
          p.department === props.task.department &&
          (!props.task.projectId || props.state.projects?.find((g) => g.id === props.task.projectId)?.members.includes(p.id))
      )
      .map((p) => ({ label: p.name, value: p.id }))
  )
  /** 提交提供方主管的分派请求，权限与人员范围由引擎再次校验。 */
  function dispatch(): void {
    if (owner.value) emit('run', { type: 'dispatch', id: props.task.id, ownerId: owner.value, reason: '提供方接收后分派执行人' })
  }
</script>
<template>
  <section class="pm-panel" v-if="task.policySnapshot">
    <NTag>{{ task.scoringEnabled === false ? '仅工作记录，不计分' : `${task.policySnapshot.name} V${task.policySnapshot.version}` }}</NTag>
    <p v-if="task.planSubmittedAt">
      计划提交：{{ task.planSubmittedAt }} · 执行日期：{{ task.executionDate }} · 结果提交：{{ task.resultSubmittedAt || '尚未提交' }}
    </p>
    <div v-if="canDispatch" class="gap">
      <NSelect v-model:value="owner" :options="options" placeholder="选择提供方执行人" />
      <NButton :disabled="!owner" @click="dispatch">确认分派</NButton>
    </div>
    <details>
      <summary>节点责任与时限（{{ task.nodes?.length || 0 }}）</summary>
      <p v-for="(n, i) in task.nodes" :key="i">
        {{ n.status }} · {{ state.people.find((p) => p.id === n.owner)?.name || '待分派' }} · 截止 {{ n.due }} ·
        {{ n.leftAt ? '已流转 ' + n.leftAt : '当前责任段' }}
      </p>
    </details>
    <details>
      <summary>独立工作日志（{{ task.logs?.length || 0 }}）</summary>
      <p v-for="(l, i) in task.logs" :key="i">{{ l.occurredAt }} · {{ l.progress }}% · {{ l.text }}</p>
    </details>
  </section>
</template>
