<script setup lang="tsx">
  import { ref, watch } from 'vue'
  import { NButton, NForm, NFormItem, NInput, NInputNumber, NModal, NSelect, NSwitch } from 'naive-ui'
  import { groups } from '@/performance/seed'
  import type { CatalogItem } from '@/performance/types'
  const props = defineProps<{ show: boolean; item: CatalogItem | null }>()
  const emit = defineEmits<{ 'update:show': [show: boolean]; save: [item: CatalogItem, expected: number] }>()
  const form = ref<CatalogItem>(blank())
  const expected = ref(0)
  const groupOptions = groups.map((value) => ({ label: value, value }))
  const trackOptions = [
    { label: '通用', value: 'all' },
    { label: '技术研发', value: 'research' },
    { label: '市场', value: 'market' },
    { label: '职能', value: 'function' },
  ]
  /**
   * 创建三级目录空白草案，不向业务状态写入条目。
   * @returns 目录默认字段及启用状态
   */
  function blank(): CatalogItem {
    return { id: '', group: groups[0]!, category: '', name: '', track: 'all', points: 0, min: -5, max: 20, active: true, version: 0 }
  }
  /** 打开时复制最新目录并绑定编辑版本，取消不会修改原条目。 */
  function initialize(): void {
    if (!props.show) return
    expected.value = props.item ? props.item.version || 1 : 0
    form.value = props.item ? { ...props.item, active: props.item.active !== false } : blank()
  }
  /** 提交目录字段及编辑版本，成功关闭由父容器确认。 */
  function submit(): void {
    emit('save', { ...form.value }, expected.value)
  }
  watch(() => props.show, initialize)
</script>
<template>
  <NModal
    :show="show"
    preset="card"
    :title="item ? '编辑积分目录' : '新增积分目录'"
    class="pm-modal"
    :style="{ width: '640px' }"
    @update:show="emit('update:show', $event)"
  >
    <NForm label-placement="top">
      <div class="pm-form-grid">
        <NFormItem label="一级板块"><NSelect v-model:value="form.group" filterable tag :options="groupOptions" /></NFormItem>
        <NFormItem label="二级分类"><NInput v-model:value="form.category" maxlength="80" placeholder="例如：产品与技术交付" /></NFormItem>
      </div>
      <NFormItem label="三级事项名称"><NInput v-model:value="form.name" maxlength="100" placeholder="例如：核心功能研发交付" /></NFormItem>
      <div class="pm-form-grid">
        <NFormItem label="适用条线"><NSelect v-model:value="form.track" :options="trackOptions" /></NFormItem>
        <NFormItem label="默认工作量 W"><NInputNumber v-model:value="form.points" :min="0" :max="100" /></NFormItem>
        <NFormItem label="最低调整分"><NInputNumber v-model:value="form.min" :min="-100" :max="0" /></NFormItem>
        <NFormItem label="最高调整分"><NInputNumber v-model:value="form.max" :min="0" :max="100" /></NFormItem>
      </div>
      <NFormItem label="启用状态"><NSwitch v-model:value="form.active" /></NFormItem>
      <p class="pm-note">
        发布新版本只影响后续工作。旧工作保留原工作量和评分区间；例行表现仍受−5至20、正向最低5分的制度约束。被启用模板引用的目录须先停用模板后才能停用。
      </p>
    </NForm>
    <template #footer>
      <div class="pm-dialog-actions">
        <NButton @click="emit('update:show', false)">取消</NButton>
        <NButton type="primary" :disabled="!form.name.trim() || !form.category.trim()" @click="submit">发布目录版本</NButton>
      </div>
    </template>
  </NModal>
</template>
