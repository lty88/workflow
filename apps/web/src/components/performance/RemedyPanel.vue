<script setup lang="tsx">
  import { computed, ref, watch } from 'vue'
  import { NAlert, NButton, NDatePicker, NInput, NSelect, NSwitch, NTag } from 'naive-ui'
  import { operationalPeriod } from '@/performance/period'
  import { remedyLabel, responsibleFor } from '@/performance/remedy'
  import type { DemoState, Person, WorkItem, DemoCommand } from '@/performance/types'
  import type { OverdueRemedy } from '@/performance/remedy-types'
  const props = defineProps<{ state: DemoState; actor: Person; task: WorkItem; historyOnly?: boolean }>()
  const emit = defineEmits<{ run: [command: DemoCommand] }>()
  const kind = ref<OverdueRemedy['kind']>('extension')
  const reason = ref('')
  const due = ref<number | null>(null)
  const occurred = ref<number | null>(null)
  const decision = ref('')
  const waive = ref(false)
  const error = ref('')
  const pending = computed(() => props.task.remedies?.find((r) => r.status === 'pending'))
  const open = computed(() => operationalPeriod(props.state).status === 'open')
  const eligible = computed(() => !props.task.deletion && !['done', 'withdrawn', 'cancelled'].includes(props.task.status))
  const canRequest = computed(
    () =>
      !props.historyOnly &&
      open.value &&
      eligible.value &&
      [props.task.owner, props.task.creator, responsibleFor(props.task)].includes(props.actor.id) &&
      !pending.value &&
      props.task.extension?.status !== 'pending' &&
      !props.task.actualCompletedAt
  )
  const canDecide = computed(
    () =>
      open.value &&
      !props.task.deletion &&
      !['cancelled', 'withdrawn'].includes(props.task.status) &&
      pending.value?.approver === props.actor.id &&
      pending.value?.by !== props.actor.id
  )
  const label = computed(() => remedyLabel(props.state, props.task))
  const options = computed(() => [
    { value: 'extension', label: '延期补办：申请新的完成时间' },
    { value: 'blocker', label: '报告阻塞：请求协调与调整期限' },
    ...(props.task.status === 'active' ? [{ value: 'completed', label: '已完成未填报：核实实际完成时间' }] : []),
  ])
  /** 切换事项或身份时重置输入，不复用其他人的补救材料。 */
  function reset(): void {
    reason.value = ''
    decision.value = ''
    waive.value = false
    kind.value = 'extension'
    due.value = Math.max(Date.parse(props.task.due), Date.parse(props.state.clock)) + 86400000
    occurred.value = Date.parse(props.state.clock)
    error.value = ''
  }
  /** 提交有明确依据和预计时间的补救申请，领域层再次校验时限及权限。 */
  function request(): void {
    if (!due.value || !reason.value.trim()) {
      error.value = '请填写原因、已有进展与预计解决时间'
      return
    }
    emit('run', {
      type: 'request-remedy',
      id: props.task.id,
      kind: kind.value,
      reason: reason.value,
      due: new Date(due.value).toISOString(),
      ...(kind.value === 'completed' && occurred.value ? { occurredAt: new Date(occurred.value).toISOString() } : {}),
    })
  }
  /** 独立上级确认或退回补救，批准减免通过账本冲正保留原记录。@param approve 是否批准 */
  function decide(approve: boolean): void {
    if (!pending.value || !decision.value.trim()) {
      error.value = '请填写核实依据或退回原因'
      return
    }
    emit('run', { type: 'decide-remedy', id: props.task.id, remedyId: pending.value.id, approve, waive: approve && waive.value, reason: decision.value })
  }
  watch(() => [props.task.id, props.actor.id, props.state.clock], reset, { immediate: true })
</script>
<template>
  <section v-if="eligible || task.remedies?.length" class="pm-panel">
    <h3>延期、阻塞与超时补救</h3>
    <NAlert type="info" :bordered="false" class="mb">
      先补救、再核实责任。逾期不终止工作；申请待处理时暂停自动扣分，处理超时提醒HR协调。旧扣分需批准减免，不自动抹除。
    </NAlert>
    <NTag v-if="label" type="warning">{{ label }}</NTag>
    <p>
      当前责任人：{{ state.people.find((p) => p.id === responsibleFor(task))?.name || '待协调' }}；宽限期
      {{ task.policySnapshot?.graceHours ?? 0 }} 小时（原有事项按原快照）。
    </p>
    <NAlert v-if="!open" type="warning">请在演示时钟所在的开放周期办理；核对或封账期须由HR授权重开。</NAlert>
    <NAlert v-if="error" type="warning">{{ error }}</NAlert>
    <template v-if="canRequest">
      <NSelect v-model:value="kind" :options="options" class="mb" />
      <NInput v-model:value="reason" type="textarea" maxlength="5000" placeholder="说明原因、已完成内容、需要的支持或完成佐证" class="mb" />
      <p>预计完成 / 阻塞解决时间（补录完成时填写后续补交成果期限）</p>
      <NDatePicker v-model:value="due" type="datetime" />
      <template v-if="kind === 'completed'">
        <p>实际完成时间（由上级核实，填报时间仍保留）</p>
        <NDatePicker v-model:value="occurred" type="datetime" />
      </template>
      <p><NButton type="primary" @click="request">提交补救申请</NButton></p>
    </template>
    <section v-if="pending" class="pm-config-preview">
      <strong>申请待处理</strong>
      <p>{{ pending.reason }}</p>
      <p>预计完成：{{ pending.proposedDue }}；处理人：{{ state.people.find((p) => p.id === pending?.approver)?.name }}；回复期限：{{ pending.responseDue }}</p>
    </section>
    <template v-if="canDecide">
      <NInput v-model:value="decision" type="textarea" maxlength="5000" placeholder="核实原因、支持安排与处理依据" class="mb" />
      <p>
        <NSwitch v-model:value="waive" />
        批准时减免本事项本期已生效超期扣分（账本冲正；本人或跨期扣分走独立申诉）
      </p>
      <div class="gap">
        <NButton type="primary" @click="decide(true)">同意补救</NButton>
        <NButton @click="decide(false)">退回并说明原因</NButton>
      </div>
    </template>
    <details v-if="task.remedies?.length">
      <summary>全部补救记录（{{ task.remedies.length }}）</summary>
      <p v-for="r in task.remedies" :key="r.id">
        {{ r.at }} · {{ r.status }} · {{ r.reason }}
        <template v-if="r.decision">/ {{ r.decision.reason }}</template>
      </p>
    </details>
  </section>
</template>
