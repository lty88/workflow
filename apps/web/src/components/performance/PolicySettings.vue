<script setup lang="tsx">
  import { computed, ref } from 'vue'
  import { NAlert, NButton, NForm, NFormItem, NInput, NInputNumber, NSelect, NSwitch } from 'naive-ui'
  import { availablePolicies, policyFactor, convertedScore, validatePolicy } from '@/performance/policy'
  import { trackLabels, kindLabels } from '@/performance/seed'
  import type { DemoState, DemoCommand } from '@/performance/types'
  import type { PerformancePolicy } from '@/performance/policy-types'
  import PolicyDimensions from './PolicyDimensions.vue'
  const props = defineProps<{ state: DemoState }>()
  const emit = defineEmits<{ run: [command: DemoCommand, onSuccess: () => void] }>()
  const form = ref<PerformancePolicy>(availablePolicies(props.state).at(-1)!)
  const expected = ref(form.value.version)
  const error = ref('')
  const selected = ref(form.value.id)
  const options = computed(() => [...new Map(availablePolicies(props.state).map((p) => [p.id, { label: `${p.name} · V${p.version}`, value: p.id }])).values()])
  const trial = computed(() => {
    try {
      validatePolicy(form.value)
      const k = policyFactor(
        form.value.dimensions.map((d) => (d.min + d.max) / 2),
        form.value
      )
      return `中位输入 K=${k.toFixed(4)}；Δ=5 → S=${convertedScore(k, 5, form.value) ?? '映射未覆盖'}；O=92/P=85 → M=${((92 * form.value.organizationWeight + 85 * form.value.personalWeight) / 100).toFixed(2)}`
    } catch (e) {
      return e instanceof Error ? e.message : '方案未完善'
    }
  })
  /** 载入方案最新发布版本，防止旧表单覆盖。@param id 方案标识 */
  function load(id: string): void {
    form.value = availablePolicies(props.state)
      .filter((p) => p.id === id)
      .sort((a, b) => b.version - a.version)[0]!
    expected.value = form.value.version
    selected.value = id
    error.value = ''
  }
  /** 复制方案草案，使用新标识保留原版本。 */
  function copy(): void {
    form.value = { ...JSON.parse(JSON.stringify(form.value)), id: `policy-copy-${Date.now()}`, name: form.value.name + '（副本）', version: 0 }
    expected.value = 0
  }
  /** 保存未发布参数到独立本地草稿键。 */
  function saveDraft(): void {
    try {
      localStorage.setItem('workflow:performance-policy-draft', JSON.stringify(form.value))
      error.value = '草稿已保存'
    } catch {
      error.value = '草稿保存失败'
    }
  }
  /** 校验恢复草稿，发布时继续检查版本冲突。 */
  function restoreDraft(): void {
    try {
      const p = JSON.parse(localStorage.getItem('workflow:performance-policy-draft') || 'null') as PerformancePolicy
      validatePolicy(p)
      form.value = p
      expected.value = p.version
    } catch {
      error.value = '草稿不存在或参数无效'
    }
  }
  /** 校验后发布新版本，成功后载入已确认方案。 */
  function publish(): void {
    try {
      validatePolicy(form.value)
      emit('run', { type: 'publish-policy', policy: JSON.parse(JSON.stringify(form.value)), expectedVersion: expected.value }, () => load(form.value.id))
    } catch (e) {
      error.value = e instanceof Error ? e.message : '发布失败'
    }
  }
</script>
<template>
  <NAlert type="info" class="mb" :bordered="false">规则驱动评价、账本及出账，旧工作保留快照。已有账本月份请选下月生效。默认超期仅提醒。</NAlert>
  <div class="gap mb">
    <NSelect :value="selected" :options="options" style="width: 300px" @update:value="load" />
    <NButton @click="copy">复制新方案</NButton>
    <NButton @click="saveDraft">保存草稿</NButton>
    <NButton @click="restoreDraft">恢复草稿</NButton>
  </div>
  <NAlert v-if="error" class="mb">{{ error }}</NAlert>
  <NForm label-placement="top">
    <h3>适用对象与版本</h3>
    <div class="pm-form-grid">
      <NFormItem label="方案名称"><NInput v-model:value="form.name" /></NFormItem>
      <NFormItem label="适用条线">
        <NSelect v-model:value="form.track" :options="Object.entries(trackLabels).map(([value, label]) => ({ value, label }))" />
      </NFormItem>
      <NFormItem label="生效月份 YYYY-MM"><NInput v-model:value="form.effectiveMonth" /></NFormItem>
      <NFormItem label="新事项启用"><NSwitch v-model:value="form.active" /></NFormItem>
    </div>
    <h3>基础分、调整与折算</h3>
    <div class="pm-form-grid">
      <NFormItem label="基础分 B"><NInputNumber v-model:value="form.base" /></NFormItem>
      <NFormItem label="最低调整"><NInputNumber v-model:value="form.adjustmentMin" /></NFormItem>
      <NFormItem label="最高调整"><NInputNumber v-model:value="form.adjustmentMax" /></NFormItem>
      <NFormItem label="例行正向最低奖励"><NInputNumber v-model:value="form.bonusMin" /></NFormItem>
      <NFormItem label="分数保底（可空）"><NInputNumber v-model:value="form.scoreMin" clearable /></NFormItem>
      <NFormItem label="分数封顶（可空）"><NInputNumber v-model:value="form.scoreMax" clearable /></NFormItem>
      <NFormItem label="K平均方式">
        <NSelect
          v-model:value="form.average"
          :options="[
            { label: '任务等权', value: 'equal' },
            { label: '工作量加权', value: 'workload' },
          ]"
        />
      </NFormItem>
      <NFormItem label="研发S转换">
        <NSelect
          v-model:value="form.conversion"
          :options="[
            { label: '系数乘倍率', value: 'multiply' },
            { label: '区间映射', value: 'bands' },
          ]"
        />
      </NFormItem>
      <NFormItem label="研发S折算倍率"><NInputNumber v-model:value="form.multiplier" :min="0.01" /></NFormItem>
      <NFormItem label="独立Δ纳入S"><NSwitch v-model:value="form.includeAdjustment" /></NFormItem>
      <NFormItem label="输出 I=Σ(W×K)，关闭则I=W"><NSwitch v-model:value="form.weightedWorkload" /></NFormItem>
    </div>
    <template v-if="form.conversion === 'bands'">
      <p>左闭右开连续区间，未覆盖系数显示待核定。</p>
      <div v-for="(b, i) in form.bands" :key="i" class="gap mb">
        <NInputNumber v-model:value="b.min" placeholder="下限" />
        <NInputNumber v-model:value="b.max" placeholder="上限" />
        <NInputNumber v-model:value="b.score" placeholder="对应分数" />
        <NButton @click="form.bands.splice(i, 1)">移除</NButton>
      </div>
      <NButton @click="form.bands.push({ min: form.bands.at(-1)?.max || 0, max: (form.bands.at(-1)?.max || 0) + 1, score: 100 })">增加映射区间</NButton>
    </template>
    <h3>评价量表</h3>
    <PolicyDimensions v-model="form.dimensions" />
    <h3>审批、节点与管理者</h3>
    <div class="pm-form-grid">
      <NFormItem label="自发工作审批">
        <NSelect
          v-model:value="form.selfApproval"
          :options="[
            { label: '员工自选，默认免审批', value: 'optional' },
            { label: 'HR制度强制确认', value: 'required' },
          ]"
        />
      </NFormItem>
      <NFormItem label="需成果验收的类型">
        <NSelect v-model:value="form.acceptanceKinds" multiple :options="Object.entries(kindLabels).map(([value, label]) => ({ value, label }))" />
      </NFormItem>
      <NFormItem label="宽限补办期（小时，0为关闭）"><NInputNumber v-model:value="form.graceHours" :min="0" :max="8760" /></NFormItem>
      <NFormItem label="补救申请回复时限（小时）"><NInputNumber v-model:value="form.remedyResponseHours" :min="1" :max="8760" /></NFormItem>
      <NFormItem label="办理节点时限（小时）"><NInputNumber v-model:value="form.nodeHours" :min="1" /></NFormItem>
      <NFormItem label="超期处理">
        <NSelect
          v-model:value="form.overdueMode"
          :options="[
            { label: '只记录提醒', value: 'remind' },
            { label: '按已发布超期规则自动扣分', value: 'auto' },
          ]"
        />
      </NFormItem>
      <NFormItem label="需求方评价权重 %"><NInputNumber v-model:value="form.requesterWeight" :min="0" :max="100" /></NFormItem>
      <NFormItem label="提供方评价权重 %"><NInputNumber v-model:value="form.providerWeight" :min="0" :max="100" /></NFormItem>
      <NFormItem label="管理者组织权重 %"><NInputNumber v-model:value="form.organizationWeight" :min="0" :max="100" /></NFormItem>
      <NFormItem label="管理者个人权重 %"><NInputNumber v-model:value="form.personalWeight" :min="0" :max="100" /></NFormItem>
    </div>
  </NForm>
  <div class="pm-config-preview">
    <strong>试算与影响预览</strong>
    <p>{{ trial }}</p>
    <p>本条线现有工作不重算；生效月新事项采用本次发布方案，旧事项继续使用原快照。</p>
  </div>
  <NButton type="primary" @click="publish">校验并发布新版本</NButton>
</template>
