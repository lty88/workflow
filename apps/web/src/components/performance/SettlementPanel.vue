<script setup lang="tsx">
  import { computed } from 'vue'
  import { NAlert, NButton, NEmpty, NTag } from 'naive-ui'
  import { metricFor, settlementIssues } from '@/performance/engine'
  import type { DemoState, DemoCommand } from '@/performance/types'
  const props = defineProps<{ state: DemoState }>()
  const emit = defineEmits<{ run: [command: DemoCommand]; export: [] }>()
  const issues = computed(() => settlementIssues(props.state))
  const metrics = computed(() => props.state.people.filter((p) => p.active && p.role === 'employee').map((p) => metricFor(props.state, p.id)))
  const steps = ['过程记录', '缺项校验', '员工核对', '审定封账']
  const step = computed(() => (props.state.period.status === 'sealed' ? 3 : props.state.period.status === 'review' ? 2 : 1))
</script>
<template>
  <section class="pm-panel">
    <div class="pm-panel-heading">
      <div>
        <h2>{{ state.period.month }} 月度结算</h2>
        <span class="pm-secondary">先核对事实，再形成考核结果</span>
      </div>
      <NTag :type="state.period.status === 'sealed' ? 'success' : 'info'" :bordered="false">
        {{ { open: '记录中', review: '员工核对中', sealed: '已封账' }[state.period.status] }}
      </NTag>
    </div>
    <div class="pm-settlement-steps">
      <div v-for="(label, index) in steps" :key="label" :class="{ current: index === step, passed: index < step }">
        <span>{{ index < step ? '✓' : index + 1 }}</span>
        {{ label }}
      </div>
    </div>
    <div class="gap">
      <NButton v-if="state.period.status === 'open'" type="primary" @click="emit('run', { type: 'begin-review' })">开始员工核对</NButton>
      <NButton v-if="state.period.status === 'review'" type="primary" :disabled="issues.length > 0" @click="emit('run', { type: 'seal' })">审定并封账</NButton>
      <NButton v-if="state.period.status !== 'open'" @click="emit('run', { type: 'reopen' })">授权重开周期</NButton>
      <NButton @click="emit('export')">导出结算预览 CSV</NButton>
    </div>
    <p class="pm-note">重开保留旧快照，下次封账生成新版本。演示不接工资或奖金核算。</p>
  </section>
  <section class="pm-panel">
    <div class="pm-panel-heading">
      <div>
        <h2>结算前检查</h2>
        <span class="pm-secondary">未解决的事项与未确认的员工会阻断封账</span>
      </div>
      <NTag :type="issues.length ? 'warning' : 'success'">{{ issues.length }} 项待处理</NTag>
    </div>
    <NAlert v-if="state.period.status === 'review' && issues.length" type="info" :bordered="false" class="mb">
      员工确认：切换对应员工，在“积分与考核”点击确认。需处理业务时，先由HR重开周期；再次开始核对会重置确认记录。
    </NAlert>
    <ul class="pm-issue-list">
      <li v-for="issue in issues" :key="issue">{{ issue }}</li>
    </ul>
    <NEmpty v-if="!issues.length" description="检查通过，可以审定封账" />
  </section>
  <section class="pm-panel">
    <div class="pm-panel-heading"><h2>月度分类出账预览</h2></div>
    <div class="pm-native-table">
      <table>
        <thead>
          <tr>
            <th>成员</th>
            <th>部门</th>
            <th>W 工作量</th>
            <th>K 系数</th>
            <th>Δ 调整</th>
            <th>S 百分制</th>
            <th>本人确认</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="metric in metrics" :key="metric.userId">
            <td>{{ metric.name }}</td>
            <td>{{ metric.department }}</td>
            <td>{{ metric.workload.toFixed(2) }}</td>
            <td>{{ metric.factor?.toFixed(2) || '—' }}</td>
            <td>{{ metric.adjustment }}</td>
            <td>{{ metric.score?.toFixed(2) || '待核定' }}</td>
            <td>
              <NTag size="small" :type="state.period.confirmations.includes(metric.userId) ? 'success' : 'default'">
                {{ state.period.confirmations.includes(metric.userId) ? '已确认' : '未确认' }}
              </NTag>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
  <section class="pm-panel">
    <div class="pm-panel-heading"><h2>封账版本档案</h2></div>
    <article v-for="snapshot in [...state.period.snapshots].reverse()" :key="snapshot.version" class="pm-evidence">
      <strong>V{{ snapshot.version }} · {{ snapshot.at }}</strong>
      <p>
        保留 {{ snapshot.totals.length }} 人结果、{{ snapshot.ledger.length }} 笔账本、{{ snapshot.tasks.length }} 项事项与规则 V{{ snapshot.rules.version }}。
      </p>
      <div class="pm-snapshot-results">
        <span v-for="metric in snapshot.totals" :key="metric.userId">{{ metric.name }}：{{ metric.score?.toFixed(2) || '待核定' }}</span>
      </div>
    </article>
    <NEmpty v-if="!state.period.snapshots.length" description="尚未封账，审定后生成不可覆盖的历史快照" />
  </section>
</template>
