<script setup lang="tsx">
  import { computed, ref, watch } from 'vue'
  import { NAlert, NButton, NForm, NFormItem, NInputNumber } from 'naive-ui'
  import type { DemoCommand, DemoRules, DemoState } from '@/performance/types'
  const props = defineProps<{ state: DemoState }>()
  const emit = defineEmits<{ run: [command: DemoCommand, onSuccess: () => void] }>()
  const baseline = ref<DemoRules>({ ...props.state.rules })
  const form = ref<DemoRules>({ ...props.state.rules })
  const dirty = computed(() => JSON.stringify(form.value) !== JSON.stringify(baseline.value))
  /** 载入当前已发布版本，可放弃未提交的参数修改。 */
  function reload(): void {
    baseline.value = { ...props.state.rules }
    form.value = { ...props.state.rules }
  }
  /** 发布提醒与超时参数，旧工作保留参数快照，冲突时由父容器提示重载。 */
  function publish(): void {
    emit(
      'run',
      {
        type: 'rules',
        dailyPenalty: form.value.dailyPenalty,
        penaltyCap: form.value.penaltyCap,
        reminderHours: form.value.reminderHours,
        expectedVersion: baseline.value.version,
      },
      reload
    )
  }
  /** 外部参数更新时仅同步未编辑的表单，不覆盖本地未提交输入。 */
  function syncPublished(): void {
    if (!dirty.value) reload()
  }
  watch(() => props.state.rules.version, syncPublished)
</script>
<template>
  <div class="pm-panel-heading">
    <div>
      <h2>提醒与超时</h2>
      <span class="pm-secondary">当前规则 V{{ state.rules.version }} · 修改不追溯旧工作</span>
    </div>
  </div>
  <NAlert v-if="baseline.version !== state.rules.version" type="warning" :bordered="false" class="mb">
    其他标签页已发布新版本，当前输入仍保留。
    <NButton text type="primary" @click="reload">载入最新配置</NButton>
  </NAlert>
  <NForm label-placement="top">
    <div class="pm-config-rule-fields">
      <NFormItem label="提前提醒（小时）"><NInputNumber v-model:value="form.reminderHours" :min="1" :max="168" :step="1" /></NFormItem>
      <NFormItem label="超时每日扣分（自然日进一）"><NInputNumber v-model:value="form.dailyPenalty" :min="0" :max="5" /></NFormItem>
      <NFormItem label="单任务累计扣分上限"><NInputNumber v-model:value="form.penaltyCap" :min="form.dailyPenalty" :max="50" /></NFormItem>
    </div>
  </NForm>
  <div class="pm-config-preview">
    <strong>本次发布效果</strong>
    <p>之后发起或生成的工作，在截止前 {{ form.reminderHours }} 小时提醒；超时每日 {{ form.dailyPenalty }} 分，单任务最多 {{ form.penaltyCap }} 分。</p>
    <p class="pm-secondary">已有工作沿用原提前提醒、扣分值和上限；已封账数据不重算。演示提醒由HR生成待办/推进时钟触发，不是后台定时任务。</p>
  </div>
  <div class="pm-dialog-actions">
    <NButton @click="reload">还原输入</NButton>
    <NButton type="primary" :disabled="!dirty" @click="publish">发布新规则版本</NButton>
  </div>
</template>
