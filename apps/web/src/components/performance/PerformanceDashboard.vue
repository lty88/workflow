<script setup lang="tsx">
  import { policyFor } from '@/performance/policy'
  import { computed } from 'vue'
  import { NButton, NEmpty, NTag } from 'naive-ui'
  import { actionsFor, dateKey, isOverdue, metricFor, personName } from '@/performance/engine'
  import { kindLabels, statusLabels, trackLabels } from '@/performance/seed'
  import type { DemoState, Person, WorkItem } from '@/performance/types'
  import ActivityPanel from './ActivityPanel.vue'
  import MetricCards from './MetricCards.vue'
  import PerformanceIcon from './PerformanceIcon.vue'
  const props = defineProps<{ state: DemoState; actor: Person; tasks: WorkItem[] }>()
  const emit = defineEmits<{ open: [id: string]; navigate: [page: 'work' | 'reviews' | 'ledger']; create: [] }>()
  const own = computed(() => props.tasks.filter((t) => t.owner === props.actor.id))
  const active = computed(() => own.value.filter((t) => !['done', 'cancelled', 'withdrawn'].includes(t.status)))
  const score = computed(() => metricFor(props.state, props.actor.id))
  const done = computed(() => own.value.filter((t) => t.status === 'done').length)
  const reviewCount = computed(
    () =>
      props.tasks.filter(
        (t) =>
          !(t.kind === 'self' && t.approvalRequired === false && t.status === 'done') &&
          actionsFor(props.state, props.actor, t).some(
            (a) =>
              !['progress', 'submit', 'extend', 'cancel', 'claim', 'withdraw', 'reissue', 'withdraw-submission', 'delete', 'restore', 'comment'].includes(
                a.value
              )
          )
      ).length
  )
  const items = computed(() => [
    { label: '我的在办', value: active.value.length.toString().padStart(2, '0'), hint: '当前需要推进的工作', tone: 'blue' },
    { label: '待我审批 / 评价', value: reviewCount.value.toString().padStart(2, '0'), hint: '让协作不在等待中停滞', tone: 'violet' },
    { label: '本月已完成', value: done.value.toString().padStart(2, '0'), hint: '已完成并留有成果依据', tone: 'green' },
    {
      label: '超时关注',
      value: props.tasks
        .filter((t) => isOverdue(props.state, t))
        .length.toString()
        .padStart(2, '0'),
      hint: '当前权限范围内的风险',
      tone: 'orange',
    },
  ])
  const urgent = computed(() =>
    active.value
      .filter((t) => actionsFor(props.state, props.actor, t).some((a) => ['progress', 'submit'].includes(a.value)))
      .sort((a, b) => a.due.localeCompare(b.due))
      .slice(0, 5)
  )
  const completion = computed(() => {
    const valid = own.value.filter((t) => !['cancelled', 'withdrawn'].includes(t.status))
    return valid.length ? Math.round((valid.filter((t) => t.status === 'done').length / valid.length) * 100) : 0
  })
</script>
<template>
  <section class="pm-hero">
    <div>
      <div class="pm-eyebrow">WORKFLOW / PERFORMANCE</div>
      <h1>让每一份付出，都有迹可循。</h1>
      <p>{{ actor.name }}，今天的工作，从清晰的目标开始。</p>
      <div class="pm-hero-actions">
        <NButton type="primary" @click="emit('navigate', 'work')">查看我的工作</NButton>
        <span>{{ dateKey(state.clock) }} · {{ trackLabels[actor.track] }}</span>
      </div>
    </div>
    <div class="pm-hero-art" aria-hidden="true">
      <div class="pm-orbit" />
      <div class="pm-art-card">
        <PerformanceIcon name="reviews" :size="25" />
        <span>过程有记录</span>
        <strong>评价有依据</strong>
        <div class="pm-art-lines">
          <i />
          <i />
          <i />
        </div>
      </div>
      <div class="pm-art-badge">工作 · 成果 · 成长</div>
    </div>
  </section>
  <MetricCards :items="items" />
  <div class="pm-dashboard-grid">
    <section class="pm-panel">
      <div class="pm-panel-heading">
        <div>
          <h2>接下来要做的事</h2>
          <span class="pm-secondary">按截止时间排序，优先处理当前工作</span>
        </div>
        <NButton text type="primary" @click="emit('navigate', 'work')">全部工作</NButton>
      </div>
      <div v-if="urgent.length" class="pm-todo-list">
        <button v-for="task in urgent" :key="task.id" class="pm-todo" @click="emit('open', task.id)">
          <span :class="['pm-todo-symbol', { warning: isOverdue(state, task) }]">
            <PerformanceIcon :name="task.kind === 'collaboration' ? 'collaboration' : 'work'" />
          </span>
          <div class="pm-todo-main">
            <strong>{{ task.title }}</strong>
            <span>{{ kindLabels[task.kind] }} · 截止 {{ dateKey(task.due) }}</span>
          </div>
          <NTag :type="isOverdue(state, task) ? 'error' : 'info'" :bordered="false" size="small">
            {{ isOverdue(state, task) ? '已超时' : statusLabels[task.status] }}
          </NTag>
          <span class="pm-todo-percent">{{ task.progress }}%</span>
        </button>
      </div>
      <NEmpty v-else description="当前暂无待办，去任务大厅发现新的工作" class="pm-empty" />
      <div class="pm-panel-foot">
        <PerformanceIcon name="clock" :size="16" />
        日常工作完成即记录，专项成果提交后进入验收。
      </div>
    </section>
    <section class="pm-panel pm-score-card">
      <div class="pm-panel-heading">
        <div>
          <h2>我的本月绩效</h2>
          <span class="pm-secondary">{{ state.period.month }} · 演示计算口径</span>
        </div>
        <NTag :bordered="false" size="small">{{ actor.track === 'research' ? '工作量制' : '基础分制' }}</NTag>
      </div>
      <div class="pm-score-number">
        {{ score.score?.toFixed(2) || '—' }}
        <small>{{ score.score === null ? '待核定' : '百分制分数 S' }}</small>
      </div>
      <div class="pm-score-detail" v-if="actor.track === 'research'">
        <div>
          <span>工作量 W</span>
          <strong>{{ score.workload.toFixed(1) }}</strong>
        </div>
        <div>
          <span>评价系数 K</span>
          <strong>{{ score.factor?.toFixed(2) || '—' }}</strong>
        </div>
      </div>
      <div class="pm-score-detail" v-else>
        <div>
          <span>周期基础分</span>
          <strong>{{ policyFor(state, actor.track).base }}</strong>
        </div>
        <div>
          <span>已生效加减分</span>
          <strong>{{ score.adjustment > 0 ? '+' : '' }}{{ score.adjustment }}</strong>
        </div>
      </div>
      <p class="pm-note">
        {{ actor.track === 'research' ? score.explanation || '按绑定方案折算，工作量与百分制分列' : '每一笔加减都能追溯到具体事项、原因和评分人。' }}
      </p>
      <NButton block secondary type="primary" @click="emit('navigate', 'ledger')">查看积分明细</NButton>
    </section>
  </div>
  <div class="pm-dashboard-grid pm-dashboard-bottom">
    <section class="pm-panel">
      <div class="pm-panel-heading">
        <div>
          <h2>工作推进概览</h2>
          <span class="pm-secondary">聚焦交付，少一些重复汇报</span>
        </div>
        <span class="pm-secondary">本人事项</span>
      </div>
      <div class="pm-completion">
        <strong>
          {{ completion }}
          <small>%</small>
        </strong>
        <div>
          <h3>本月工作完成率</h3>
          <p>已完成 {{ done }} 项 / 共 {{ own.length }} 项</p>
          <div class="pm-bar large"><i :style="{ width: `${completion}%` }" /></div>
        </div>
      </div>
      <div class="pm-workflow-strip">
        <span>明确目标</span>
        <span>记录过程</span>
        <span>成果验收</span>
        <span>评价入账</span>
      </div>
    </section>
    <ActivityPanel :state="state" :actor="actor" @open="emit('open', $event)" />
  </div>
</template>
