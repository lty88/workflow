<script setup lang="tsx">
  import { computed, ref, watch } from 'vue'
  import { NButton, NEmpty, NSelect, NTag } from 'naive-ui'
  import { dateKey, metricFor, personName, visiblePeople } from '@/performance/engine'
  import { trackLabels } from '@/performance/seed'
  import type { DemoState, Person } from '@/performance/types'
  import PeriodReview from './PeriodReview.vue'
  import MetricCards from './MetricCards.vue'
  const props = defineProps<{ state: DemoState; actor: Person }>()
  const emit = defineEmits<{ open: [id: string]; appeal: [id: string]; confirm: [] }>()
  const selected = ref(props.actor.id)
  const options = computed(() =>
    props.state.people.filter((p) => visiblePeople(props.state, props.actor).includes(p.id)).map((p) => ({ label: `${p.name} · ${p.department}`, value: p.id }))
  )
  const metric = computed(() => metricFor(props.state, selected.value))
  const entries = computed(() =>
    props.state.ledger
      .filter((e) => e.userId === selected.value && e.period === props.state.period.month)
      .slice()
      .reverse()
  )
  const appeals = computed(() => props.state.appeals.filter((a) => a.userId === selected.value))
  const cards = computed(() => [
    { label: '折算工作量 I', value: (metric.value.weightedWorkload ?? metric.value.workload).toFixed(2), hint: '按方案 Σ(W×K) 或 W，与S分列', tone: 'blue' },
    { label: '工作量积分 W', value: metric.value.workload.toFixed(2), hint: '原始工作量，独立累计', tone: 'blue' },
    { label: '平均评价系数 K', value: metric.value.factor?.toFixed(2) || '—', hint: metric.value.explanation || '按绑定方案统计', tone: 'violet' },
    {
      label: '绩效调整 Δ',
      value: metric.value.adjustment.toFixed(2),
      hint: metric.value.track === 'research' ? '异常单列，未再次并入 K' : '本期已生效加减分',
      tone: 'orange',
    },
    {
      label: '百分制分数 S',
      value: metric.value.score?.toFixed(2) || '待核定',
      hint: metric.value.explanation || '旧规则口径',
      tone: 'green',
    },
  ])
  /** 身份变化时重置成员筛选，防止沿用上个身份的账本。 */
  function resetSelection(): void {
    selected.value = props.actor.id
  }
  watch(() => props.actor.id, resetSelection)
</script>
<template>
  <div class="pm-panel pm-ledger-intro">
    <div>
      <h2>每一分，都有来处</h2>
      <p>工作量、评价与绩效调整分开记录，历史更正通过冲正保留完整依据。</p>
    </div>
    <NSelect v-model:value="selected" :options="options" style="width: 260px" aria-label="查看成员积分" />
  </div>
  <MetricCards :items="cards" />
  <section class="pm-panel">
    <div class="pm-panel-heading">
      <div>
        <h2>积分明细</h2>
        <span class="pm-secondary">{{ state.period.month }} · {{ trackLabels[metric.track] }} · {{ entries.length }} 笔</span>
      </div>
      <NButton
        v-if="actor.role === 'employee' && selected === actor.id && state.period.status === 'review'"
        type="primary"
        :disabled="state.period.confirmations.includes(actor.id)"
        @click="emit('confirm')"
      >
        {{ state.period.confirmations.includes(actor.id) ? '已确认本人结果' : '确认本人周期结果' }}
      </NButton>
    </div>
    <article v-for="entry in entries" :key="entry.id" class="pm-ledger-row">
      <div :class="['pm-ledger-value', entry.amount < 0 ? 'negative' : 'positive']">
        {{ entry.amount > 0 ? '+' : '' }}{{ entry.amount.toFixed(2) }}
        <small>{{ entry.type === 'workload' ? '工作量 W' : '调整 Δ' }}</small>
      </div>
      <div class="pm-ledger-main">
        <div class="gap">
          <strong>{{ state.tasks.find((t) => t.id === entry.taskId)?.title }}</strong>
          <NTag v-if="entry.reverses" size="small" :bordered="false">冲正记录</NTag>
        </div>
        <p>{{ entry.reason }}</p>
        <span class="pm-secondary">
          {{ entry.id }} · {{ dateKey(entry.at) }} · {{ personName(state, entry.by) }} · 规则 V{{ entry.ruleVersion }}
          <template v-if="entry.type === 'workload'">· K {{ entry.factor.toFixed(2) }}</template>
        </span>
      </div>
      <div class="pm-ledger-actions">
        <NButton size="small" text type="primary" @click="emit('open', entry.taskId)">查看依据</NButton>
        <NButton
          v-if="entry.userId === actor.id && state.period.status !== 'sealed' && !entry.reverses && !state.ledger.some((e) => e.reverses === entry.id)"
          size="small"
          quaternary
          @click="emit('appeal', entry.id)"
        >
          提交申诉
        </NButton>
      </div>
    </article>
    <NEmpty v-if="!entries.length" description="暂无入账记录，验收赋分后会出现在这里" class="pm-empty" />
  </section>
  <section class="pm-panel" v-if="appeals.length">
    <div class="pm-panel-heading"><h2>申诉与反馈</h2></div>
    <article v-for="appeal in appeals" :key="appeal.id" class="pm-evidence">
      <div class="spread">
        <strong>{{ appeal.id }} · {{ appeal.reason }}</strong>
        <NTag :type="appeal.status === 'open' ? 'warning' : 'success'">{{ appeal.status === 'open' ? '复核中' : '已处理' }}</NTag>
      </div>
      <p v-if="appeal.resolution">复核结论：{{ appeal.resolution }} · {{ personName(state, appeal.by || '') }}</p>
    </article>
  </section>
  <PeriodReview :state="state" :actor="actor" />
</template>
