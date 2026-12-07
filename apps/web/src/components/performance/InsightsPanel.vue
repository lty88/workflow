<script setup lang="tsx">
  import { computed } from 'vue'
  import { NAlert, NButton, NEmpty, NTag } from 'naive-ui'
  import { isOverdue, metricFor, visiblePeople } from '@/performance/engine'
  import { policyFor } from '@/performance/policy'
  import { trackLabels } from '@/performance/seed'
  import type { DemoState, Person, WorkItem } from '@/performance/types'
  import PeriodReview from './PeriodReview.vue'
  import MetricCards from './MetricCards.vue'
  const props = defineProps<{ state: DemoState; actor: Person; tasks: WorkItem[] }>()
  const emit = defineEmits<{ open: [id: string] }>()
  const people = computed(() => props.state.people.filter((p) => p.active && p.role === 'employee' && visiblePeople(props.state, props.actor).includes(p.id)))
  const metrics = computed(() => people.value.map((p) => metricFor(props.state, p.id)))
  const departments = computed(() => [...new Set(people.value.map((p) => p.department))])
  const completed = computed(() => props.tasks.filter((t) => t.status === 'done').length)
  const overdue = computed(() => props.tasks.filter((t) => isOverdue(props.state, t)))
  const values = computed(() => metrics.value.filter((m) => m.score !== null))
  const organization = computed(() =>
    values.value.length && values.value.length === metrics.value.length ? values.value.reduce((sum, m) => sum + (m.score || 0), 0) / values.value.length : null
  )
  const individual = computed(() => metricFor(props.state, props.actor.id).score)
  const management = computed(() =>
    organization.value !== null && individual.value !== null
      ? (organization.value * policyFor(props.state, props.actor.track).organizationWeight +
          individual.value * policyFor(props.state, props.actor.track).personalWeight) /
        100
      : null
  )
  const cards = computed(() => [
    { label: '范围内员工', value: people.value.length, hint: '按当前身份授权范围', tone: 'blue' },
    { label: '可见工作总量', value: props.tasks.length, hint: '含参与的跨部门协作', tone: 'violet' },
    { label: '已完成工作', value: completed.value, hint: '可下钻至交付依据', tone: 'green' },
    { label: '超时风险', value: overdue.value.length, hint: '优先协调阻塞与资源', tone: 'orange' },
  ])
  /**
   * 返回部门工作列表。
   * @param department 部门名称
   * @returns 当前权限内部门工作
   */
  function tasksIn(department: string): WorkItem[] {
    return props.tasks.filter((t) => t.department === department)
  }
</script>
<template>
  <MetricCards :items="cards" />
  <NAlert type="info" :bordered="false" class="mb">按条线、岗位及规则版本查看。工作量 W 与百分制 S 分开，不设置跨条线原始积分总榜。</NAlert>
  <div class="pm-department-grid">
    <section v-for="department in departments" :key="department" class="pm-panel">
      <div class="pm-panel-heading">
        <h2>{{ department }}</h2>
        <NTag :bordered="false">{{ people.filter((p) => p.department === department).length }} 人</NTag>
      </div>
      <div class="pm-dept-value">
        {{ tasksIn(department).filter((t) => t.status === 'done').length }}
        <small>/ {{ tasksIn(department).length }} 项工作完成</small>
      </div>
      <div class="pm-bar large">
        <i
          :style="{
            width: `${tasksIn(department).length ? (tasksIn(department).filter((t) => t.status === 'done').length / tasksIn(department).length) * 100 : 0}%`,
          }"
        />
      </div>
      <div v-for="metric in metrics.filter((m) => m.department === department)" :key="metric.userId" class="pm-insight-person">
        <div>
          <strong>{{ metric.name }}</strong>
          <span class="pm-secondary">{{ trackLabels[metric.track] }}</span>
        </div>
        <div>
          <strong>{{ metric.score?.toFixed(2) || '待核定' }}</strong>
          <span class="pm-secondary">
            {{ metric.explanation }}
          </span>
        </div>
      </div>
    </section>
  </div>
  <section v-if="['manager', 'leader', 'gm'].includes(actor.role)" class="pm-panel">
    <div class="pm-panel-heading">
      <div>
        <h2>管理者考核口径</h2>
        <span class="pm-secondary">当前月汇总 · 下方查看季度与半年结果</span>
      </div>
      <NTag type="warning" :bordered="false">按绑定方案权重</NTag>
    </div>
    <div class="pm-management-formula">
      <div>
        <span>组织绩效 O</span>
        <strong>{{ organization?.toFixed(2) || '待核定' }}</strong>
        <small>范围内已有分数员工等权平均</small>
      </div>
      <b>× {{ policyFor(state, actor.track).organizationWeight }}% ＋</b>
      <div>
        <span>个人绩效 P</span>
        <strong>{{ individual?.toFixed(2) || '待核定' }}</strong>
        <small>本人当前周期绩效</small>
      </div>
      <b>× {{ policyFor(state, actor.track).personalWeight }}% ＝</b>
      <div>
        <span>管理者合成 M</span>
        <strong>{{ management?.toFixed(2) || '待核定' }}</strong>
        <small>无有效个人分数时不生成结果</small>
      </div>
    </div>
    <p class="pm-note">季度、半年与年度结果见下方周期回顾；缺少月份保留待核定。</p>
  </section>
  <section class="pm-panel">
    <div class="pm-panel-heading"><h2>需要优先关注</h2></div>
    <div v-for="task in overdue" :key="task.id" class="pm-risk-row">
      <div>
        <strong>{{ task.title }}</strong>
        <p class="pm-secondary">{{ task.department }} · {{ task.id }}</p>
      </div>
      <NButton secondary type="error" @click="emit('open', task.id)">查看超时事项</NButton>
    </div>
    <NEmpty v-if="!overdue.length" description="当前范围暂无超时风险" />
  </section>
  <PeriodReview :state="state" :actor="actor" />
</template>
