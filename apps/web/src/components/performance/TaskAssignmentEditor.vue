<script setup lang="tsx">
  import { computed } from 'vue'
  import { NAlert, NButton, NFormItem, NInput, NInputNumber, NRadioButton, NRadioGroup, NSelect } from 'naive-ui'
  import { assignmentLabels } from '@/performance/assignment'
  import type { AssignmentMode, Person, TaskAssignmentDraft, TaskAssignmentSlot } from '@/performance/types'
  const props = defineProps<{ modelValue: TaskAssignmentDraft; people: Person[]; actor: Person; hasOwners: boolean }>()
  const emit = defineEmits<{ 'update:modelValue': [value: TaskAssignmentDraft] }>()
  const peopleOptions = computed(() => props.people.map((p) => ({ label: p.name, value: p.id })))
  const leadOptions = computed(() => [...new Map([props.actor, ...props.people].map((p) => [p.id, p])).values()].map((p) => ({ label: p.name, value: p.id })))
  const total = computed(() => props.modelValue.slots.reduce((sum, slot) => sum + slot.share, 0))
  /**
   * 切换执行模式并清理上一模式的名额与分工。
   * @param mode 新执行模式
   */
  function changeMode(mode: AssignmentMode): void {
    const capacity = mode === 'single' ? 1 : Math.max(2, props.modelValue.capacity)
    emit('update:modelValue', { mode, leadId: props.modelValue.leadId || props.actor.id, capacity, slots: mode === 'team' ? makeSlots(capacity) : [] })
  }
  /**
   * 生成总贡献恰为100%的分工名额，增减人数后保留原人员和描述。
   * @param count 名额数
   * @returns 贡献默认均分的分工列表
   */
  function makeSlots(count: number): TaskAssignmentSlot[] {
    const share = Math.floor(10000 / count) / 100
    return Array.from({ length: count }, (_, index) => ({
      ownerId: props.modelValue.slots[index]?.ownerId || '',
      role: props.modelValue.slots[index]?.role || '',
      share: index === count - 1 ? Number((100 - share * (count - 1)).toFixed(2)) : share,
    }))
  }
  /**
   * 调整开放名额数，协作任务同步生成分工并重置贡献均分。
   * @param value 新名额数量
   */
  function changeCapacity(value: number | null): void {
    const capacity = value && Number.isInteger(value) ? Math.max(2, Math.min(100, value)) : 2
    emit('update:modelValue', { ...props.modelValue, capacity, slots: props.modelValue.mode === 'team' ? makeSlots(capacity) : [] })
  }
  /**
   * 更新一项分工；不自动改动其他成员已经填写的贡献比例。
   * @param index 分工序号
   * @param field 待更新字段
   * @param value 新人员、描述或比例
   */
  function changeSlot(index: number, field: keyof TaskAssignmentSlot, value: string | number | null): void {
    const slots = props.modelValue.slots.map((slot, i) => (i === index ? { ...slot, [field]: value ?? (field === 'share' ? 0 : '') } : { ...slot }))
    emit('update:modelValue', { ...props.modelValue, slots })
  }
  /**
   * 指定协调交付的总负责人，不赋予额外评价或计分权限。
   * @param leadId 总负责人标识
   */
  function changeLead(leadId: string): void {
    emit('update:modelValue', { ...props.modelValue, leadId })
  }
</script>
<template>
  <NFormItem label="执行模式">
    <NRadioGroup :value="modelValue.mode" aria-label="执行模式" @update:value="changeMode">
      <NRadioButton v-for="(label, value) in assignmentLabels" :key="value" :value="value">{{ label }}</NRadioButton>
    </NRadioGroup>
  </NFormItem>
  <NAlert type="info" :bordered="false" class="mb">
    {{
      modelValue.mode === 'single'
        ? '一人负责，领取后停止领取。'
        : modelValue.mode === 'team'
          ? '共同交付：每个分工由一人承担，共享工作量预算，贡献合计100%。人员留空则开放该分工领取。'
          : '各自交付：每人独立提交、验收和评价，工作量预算为每人标准，不在成员间平分。'
    }}
  </NAlert>
  <template v-if="modelValue.mode !== 'single'">
    <NFormItem label="总负责人（协调交付，不自动获得他人的评价权限）">
      <NSelect :value="modelValue.leadId" :options="leadOptions" @update:value="changeLead" />
    </NFormItem>
    <NFormItem v-if="modelValue.mode === 'team' || !hasOwners" :label="modelValue.mode === 'team' ? '协作人数 / 分工名额' : '开放领取人数'">
      <NInputNumber :value="modelValue.capacity" :min="2" :max="100" :precision="0" @update:value="changeCapacity" />
    </NFormItem>
  </template>
  <template v-if="modelValue.mode === 'team'">
    <section v-for="(slot, index) in modelValue.slots" :key="index" class="pm-panel" style="padding: 12px; margin-bottom: 12px">
      <strong>分工 {{ index + 1 }}</strong>
      <NFormItem label="交付分工（必填）">
        <NInput :value="slot.role" maxlength="200" placeholder="如：前端页面开发 / 后端接口开发" @update:value="changeSlot(index, 'role', $event)" />
      </NFormItem>
      <div class="pm-form-grid">
        <NFormItem label="指定执行人（可留空待领取）">
          <NSelect :value="slot.ownerId || null" clearable :options="peopleOptions" @update:value="changeSlot(index, 'ownerId', $event)" />
        </NFormItem>
        <NFormItem label="贡献比例（%）">
          <NInputNumber :value="slot.share" :min="0" :max="100" :precision="2" @update:value="changeSlot(index, 'share', $event)" />
        </NFormItem>
      </div>
    </section>
    <p :class="Math.abs(total - 100) > 0.000001 ? 'pm-danger' : 'pm-secondary'">贡献合计 {{ total.toFixed(2) }}% / 100%；计分前主管可按实际贡献调整。</p>
    <NButton size="small" @click="changeCapacity(modelValue.capacity)">重新均分贡献</NButton>
  </template>
</template>
