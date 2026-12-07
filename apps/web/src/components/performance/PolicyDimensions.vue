<script setup lang="tsx">
  import { NButton, NFormItem, NInput, NInputNumber } from 'naive-ui'
  import type { RatingDimension } from '@/performance/policy-types'
  const model = defineModel<RatingDimension[]>({ required: true })
  /** 添加权重为零的新维度，发布前要求调整权重合计100%。 */
  function add(): void {
    model.value.push({ id: `dimension-${Date.now()}`, name: '新维度', min: 0, max: 100, weight: 0, divisor: 100 })
  }
</script>
<template>
  <p>各维K=原始分÷折算除数，再按权重合成；旧事项量表不变。</p>
  <section v-for="(d, i) in model" :key="d.id" class="pm-panel">
    <div class="pm-form-grid">
      <NFormItem label="维度名称"><NInput v-model:value="d.name" /></NFormItem>
      <NFormItem label="最低原始分"><NInputNumber v-model:value="d.min" /></NFormItem>
      <NFormItem label="最高原始分"><NInputNumber v-model:value="d.max" /></NFormItem>
      <NFormItem label="权重 %"><NInputNumber v-model:value="d.weight" :min="0" :max="100" /></NFormItem>
      <NFormItem label="折算除数"><NInputNumber v-model:value="d.divisor" :min="0.01" /></NFormItem>
    </div>
    <NButton :disabled="model.length === 1" @click="model.splice(i, 1)">移除此维度</NButton>
  </section>
  <NButton @click="add">增加维度</NButton>
</template>
