<script setup lang="tsx">
  import { ref } from 'vue'
  import { NButton, NTabPane, NTabs } from 'naive-ui'
  import type { DemoCommand, DemoState } from '@/performance/types'
  import CatalogSettings from './CatalogSettings.vue'
  import TemplateSettings from './TemplateSettings.vue'
  import RulesSettings from './RulesSettings.vue'
  import ConfigurationHistory from './ConfigurationHistory.vue'
  defineProps<{ state: DemoState }>()
  const emit = defineEmits<{ run: [command: DemoCommand, onSuccess: () => void]; navigate: [page: 'organization'] }>()
  const tab = ref('catalog')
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
      <NTabPane name="catalog" :tab="`积分目录（${state.catalogs.length}）`"><CatalogSettings :state="state" @run="forwardRun" /></NTabPane>
      <NTabPane name="templates" :tab="`周期模板（${state.templates.length}）`"><TemplateSettings :state="state" @run="forwardRun" /></NTabPane>
      <NTabPane name="rules" tab="提醒与超时"><RulesSettings :state="state" @run="forwardRun" /></NTabPane>
      <NTabPane name="history" tab="发布记录"><ConfigurationHistory :state="state" /></NTabPane>
      <NTabPane name="policy" tab="制度说明（只读）">
        <div class="pm-panel-heading"><h2>当前固定制度口径</h2></div>
        <div class="pm-native-table">
          <table>
            <thead>
              <tr>
                <th>制度项</th>
                <th>当前口径</th>
                <th>维护位置</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>职能 / 市场</td>
                <td>S = 100 + 有效调整；例行正常0分、正向5—20、负向−5至−1</td>
                <td>事项区间在积分目录维护，例行制度边界固定</td>
              </tr>
              <tr>
                <td>技术研发</td>
                <td>W独立累计；五维80—120等权，S = K × 100</td>
                <td>工作量默认值在积分目录维护，量表和折算暂固定</td>
              </tr>
              <tr>
                <td>管理者</td>
                <td>M = O × 60% + P × 40%</td>
                <td>当前仅预览，权重需HR确认后另行开放</td>
              </tr>
              <tr>
                <td>组织与账号</td>
                <td>沿用组织主数据、上级关系和项目成员授权</td>
                <td><NButton text type="primary" @click="emit('navigate', 'organization')">查看组织架构</NButton></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="pm-note">内置目录是流程样例，HR可在积分目录中补录正式条目。这里明确显示只读制度，不把说明冒充可编辑配置。</p>
      </NTabPane>
    </NTabs>
  </section>
</template>
