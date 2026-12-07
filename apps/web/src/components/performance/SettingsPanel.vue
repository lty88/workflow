<script setup lang="tsx">
  import { ref } from 'vue'
  import { NButton, NTabPane, NTabs } from 'naive-ui'
  import type { DemoCommand, DemoState } from '@/performance/types'
  import PolicySettings from './PolicySettings.vue'
  import CatalogSettings from './CatalogSettings.vue'
  import TemplateSettings from './TemplateSettings.vue'
  import RulesSettings from './RulesSettings.vue'
  import ConfigurationHistory from './ConfigurationHistory.vue'
  defineProps<{ state: DemoState }>()
  const emit = defineEmits<{ run: [command: DemoCommand, onSuccess: () => void]; navigate: [page: 'organization'] }>()
  const tab = ref('policies')
  /**
   * 转交已绑定的配置发布命令，成功回调控制各编辑器关闭或刷新。
   * @param command 目录、模板或规则事务
   * @param onSuccess 事务成功后的界面回调
   */
  function forwardRun(command: DemoCommand, onSuccess: () => void): void {
    emit('run', command, onSuccess)
  }
</script>
<template>
  <section class="pm-panel">
    <p class="pm-config-intro">维护目录、周期模板和提醒规则。发布后本地保存，新工作使用新版本，已有工作保留原口径。</p>
    <NTabs v-model:value="tab" type="line" animated>
      <NTabPane name="policies" tab="考核方案与量表"><PolicySettings :state="state" @run="forwardRun" /></NTabPane>
      <NTabPane name="catalog" :tab="`积分目录（${state.catalogs.length}）`"><CatalogSettings :state="state" @run="forwardRun" /></NTabPane>
      <NTabPane name="templates" :tab="`周期模板（${state.templates.length}）`"><TemplateSettings :state="state" @run="forwardRun" /></NTabPane>
      <NTabPane name="rules" tab="提醒与超时"><RulesSettings :state="state" @run="forwardRun" /></NTabPane>
      <NTabPane name="history" tab="发布记录"><ConfigurationHistory :state="state" /></NTabPane>
    </NTabs>
  </section>
</template>
