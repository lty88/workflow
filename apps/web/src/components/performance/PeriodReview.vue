<script setup lang="tsx">
  import { computed, ref } from 'vue'
  import { NButton, NInputNumber, NTag } from 'naive-ui'
  import { metricFor, visiblePeople, dateKey } from '@/performance/engine'
  import { policyFor } from '@/performance/policy'
  import type { DemoState, Person, PersonMetric } from '@/performance/types'
  const props = defineProps<{ state: DemoState; actor: Person }>()
  const year = ref(Number(props.state.period.month.slice(0, 4)))
  const periods = computed(() => ({ ...props.state.periods, [props.state.period.month]: props.state.period }))
  const months = computed(() => Array.from({ length: 12 }, (_, i) => `${year.value}-${String(i + 1).padStart(2, '0')}`))
  /** 从封账快照或当前规则计算成员月度指标，不以新规则覆盖历史。@param month 月份 @param id 成员标识 @returns 当月指标或缺月空值 */
  function metric(month: string, id: string): PersonMetric | null {
    const period = periods.value[month]
    if (!period) return null
    if (period.status === 'sealed') return period.snapshots.at(-1)?.totals.find((m) => m.userId === id) || null
    return metricFor({ ...props.state, period }, id)
  }
  const rows = computed(() =>
    months.value.map((month) => {
      const personal = metric(month, props.actor.id)
      const members = props.state.people.filter(
        (p) => p.active && p.role === 'employee' && p.id !== props.actor.id && visiblePeople(props.state, props.actor).includes(p.id)
      )
      const scores = members.map((p) => metric(month, p.id)?.score).filter((v): v is number => v !== null && v !== undefined)
      const organization = scores.length === members.length && scores.length ? scores.reduce((s, v) => s + v, 0) / scores.length : null
      const policy = periods.value[month]?.policies?.find((p) => p.track === props.actor.track) || policyFor(props.state, props.actor.track, month)
      const management =
        organization !== null && personal?.score !== null && personal?.score !== undefined
          ? (organization * policy.organizationWeight + personal.score * policy.personalWeight) / 100
          : null
      const own = props.state.tasks.filter(
        (t) => !t.deletion && t.owner === props.actor.id && !['withdrawn', 'cancelled'].includes(t.status) && dateKey(t.originalDue).slice(0, 7) === month
      )
      return {
        month,
        personal,
        organization,
        management,
        done: own.filter((t) => t.submissions.some((s) => dateKey(s.at).slice(0, 7) === month)).length,
        total: own.length,
        status: periods.value[month]?.status || '未开启',
      }
    })
  )
  const rollups = computed(() =>
    [
      ...Array.from({ length: 4 }, (_, i) => ({ name: `第${i + 1}季度`, start: i * 3, count: 3 })),
      { name: '上半年', start: 0, count: 6 },
      { name: '下半年', start: 6, count: 6 },
      { name: '全年', start: 0, count: 12 },
    ].map((group) => {
      const slice = rows.value.slice(group.start, group.start + group.count)
      const vals = slice.map((r) => (props.actor.role === 'employee' ? r.personal?.score : r.management))
      const complete = vals.every((v) => v !== null && v !== undefined)
      return {
        ...group,
        score: complete ? vals.reduce<number>((s, v) => s + (v || 0), 0) / vals.length : null,
        available: vals.filter((v) => v !== null && v !== undefined).length,
      }
    })
  )
</script>
<template>
  <section class="pm-panel">
    <div class="pm-panel-heading">
      <h2>周期回顾与年度工作画像</h2>
      <NInputNumber v-model:value="year" :min="2000" :max="2100" style="width: 140px" />
    </div>
    <p>来自工作、有效账本及封账版本；缺月不填0、不编造。管理者组织范围排除本人；组织与个人权重按月度方案合成，再等权聚合。</p>
    <div class="pm-native-table">
      <table>
        <thead>
          <tr>
            <th>月份</th>
            <th>有效工作完成/应完成</th>
            <th>W</th>
            <th>I</th>
            <th>S个人</th>
            <th v-if="actor.role !== 'employee'">O / M</th>
            <th>状态</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.month">
            <td>{{ r.month }}</td>
            <td>{{ r.done }} / {{ r.total }}</td>
            <td>{{ r.personal?.workload.toFixed(2) ?? '—' }}</td>
            <td>{{ r.personal?.weightedWorkload?.toFixed(2) ?? '—' }}</td>
            <td>{{ r.personal?.score?.toFixed(2) ?? '待核定' }}</td>
            <td v-if="actor.role !== 'employee'">{{ r.organization?.toFixed(2) ?? '—' }} / {{ r.management?.toFixed(2) ?? '待核定' }}</td>
            <td>{{ r.status }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="pm-form-grid">
      <div v-for="r in rollups" :key="r.name" class="pm-config-preview">
        <strong>{{ r.name }} · {{ r.score?.toFixed(2) ?? '待核定' }}</strong>
        <p>有依据月份 {{ r.available }} / {{ r.count }}；缺月保留待核定</p>
      </div>
    </div>
    <h3>年度事实小结</h3>
    <p>
      本人已提交成果 {{ rows.reduce((s, r) => s + r.done, 0) }} 项，应完成范围 {{ rows.reduce((s, r) => s + r.total, 0) }} 项；原始工作量
      {{ rows.reduce((s, r) => s + (r.personal?.workload || 0), 0).toFixed(2) }}，折算工作量
      {{ rows.reduce((s, r) => s + (r.personal?.weightedWorkload || 0), 0).toFixed(2) }}。详细依据可从积分明细和我的工作查看。
    </p>
  </section>
</template>
