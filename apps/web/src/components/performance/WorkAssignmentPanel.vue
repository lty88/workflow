<script setup lang="tsx">
  import { computed, ref, watch } from 'vue'
  import { NButton, NInput, NInputNumber, NTag } from 'naive-ui'
  import { assignmentLabels, assignmentPeers, canAllocateAssignment } from '@/performance/assignment'
  import { actionsFor, canViewWork, personName } from '@/performance/engine'
  import { operationalPeriod } from '@/performance/period'
  import { statusLabels } from '@/performance/seed'
  import type { DemoCommand, DemoState, Person, WorkItem } from '@/performance/types'
  const props = defineProps<{ state: DemoState; actor: Person; task: WorkItem }>()
  const emit = defineEmits<{ open: [id: string]; run: [command: DemoCommand] }>()
  const peers = computed(() => assignmentPeers(props.state, props.task).filter((task) => !task.deletion && canViewWork(props.state, props.actor, task)))
  const progress = computed(() => {
    const all = assignmentPeers(props.state, props.task)
    return Math.round(
      all.reduce((sum, peer) => sum + peer.progress * (props.task.assignment?.mode === 'team' ? (peer.assignment?.share || 0) / 100 : 1 / all.length), 0)
    )
  })
  const canAllocate = computed(() => operationalPeriod(props.state).status === 'open' && canAllocateAssignment(props.state, props.actor, props.task))
  const shares = ref<{ id: string; share: number }[]>([])
  const reason = ref('')
  const total = computed(() => shares.value.reduce((sum, item) => sum + item.share, 0))
  /** 将已生效贡献带入编辑器，状态更新后清理已提交的依据。 */
  function syncShares(): void {
    shares.value = peers.value.map((peer) => ({ id: peer.id, share: peer.assignment?.share || 0 }))
    reason.value = ''
  }
  watch(() => [props.task.id, props.state.revision], syncShares, { immediate: true })
  /**
   * 修改待提交的贡献比例，不直接改动业务状态。
   * @param id 分工任务标识
   * @param share 新贡献比例
   */
  function changeShare(id: string, share: number | null): void {
    shares.value = shares.value.map((item) => (item.id === id ? { ...item, share: share || 0 } : item))
  }
  /** 提交含调整依据的贡献分配命令，由领域层再次校验权限和预算。 */
  function allocate(): void {
    if (canAllocate.value && reason.value.trim() && Math.abs(total.value - 100) < 0.000001)
      emit('run', { type: 'allocate-work', id: props.task.id, shares: shares.value.map((item) => ({ ...item })), reason: reason.value })
  }
</script>
<template>
  <section v-if="task.assignment && task.assignment.mode !== 'single'" class="pm-panel" style="padding: 16px; margin-top: 16px">
    <div class="pm-panel-heading">
      <strong>{{ assignmentLabels[task.assignment.mode] }}</strong>
      <NTag :bordered="false">
        {{ assignmentPeers(state, task).filter((peer) => peer.owner).length }} / {{ task.assignment.capacity }} 人已承接 · 总进度 {{ progress }}%
      </NTag>
    </div>
    <p>当前分工：{{ task.assignment.role }}</p>
    <p>
      总负责人：{{ personName(state, task.assignment.leadId) }} · {{ task.assignment.mode === 'team' ? '全组共享' : '每人独立' }}工作量预算
      {{ task.assignment.budget }} W
    </p>
    <p class="pm-secondary">
      {{
        task.assignment.mode === 'team'
          ? '各分工分别记录进度与成果，贡献合计100%；开始记账后不直接重分旧账。'
          : '各人独立提交、验收和计分；仅展示当前身份有权查看的执行记录。'
      }}
    </p>
    <article v-for="peer in peers" :key="peer.id" style="padding: 12px 0; border-top: 1px solid #edf0f5">
      <div class="pm-panel-heading" style="margin-bottom: 6px">
        <strong>{{ peer.assignment?.role }} · {{ personName(state, peer.owner) }}</strong>
        <NButton size="small" secondary type="primary" @click="emit('open', peer.id)">
          {{ actionsFor(state, actor, peer).some((item) => item.value === 'claim') ? '查看并领取此分工' : '查看执行记录' }}
        </NButton>
      </div>
      <span class="pm-secondary">
        {{ peer.id }} · {{ statusLabels[peer.status] }} · 进度 {{ peer.progress }}% · 工作量 {{ Number(peer.points.toFixed(4)) }} W
        <span v-if="task.assignment.mode === 'team'">· 贡献 {{ peer.assignment?.share }}%</span>
      </span>
      <NInputNumber
        v-if="canAllocate"
        :value="shares.find((item) => item.id === peer.id)?.share || 0"
        :min="0"
        :max="100"
        :precision="2"
        aria-label="实际贡献比例"
        style="width: 150px; margin-top: 8px"
        @update:value="changeShare(peer.id, $event)"
      />
    </article>
    <template v-if="canAllocate">
      <p :class="Math.abs(total - 100) > 0.000001 ? 'pm-danger' : 'pm-secondary'">待调整贡献合计 {{ total.toFixed(2) }}% / 100%</p>
      <NInput v-model:value="reason" type="textarea" maxlength="1000" placeholder="按实际交付调整贡献的依据（必填）" />
      <NButton type="primary" size="small" :disabled="!reason.trim() || Math.abs(total - 100) > 0.000001" style="margin-top: 8px" @click="allocate">
        保存贡献分配
      </NButton>
    </template>
  </section>
</template>
