<script setup lang="tsx">
  import { ref } from 'vue'
  import { NButton, NTag } from 'naive-ui'
  import { kindLabels } from '@/performance/seed'
  import type { DemoCommand, DemoState, WorkTemplate } from '@/performance/types'
  import TemplateEditor from './TemplateEditor.vue'
  defineProps<{ state: DemoState }>()
  const emit = defineEmits<{ run: [command: DemoCommand, onSuccess: () => void] }>()
  const show = ref(false)
  const selected = ref<WorkTemplate | null>(null)
  /**
   * 打开周期模板新建或编辑表单。
   * @param item 待编辑模板，缺省表示新建
   */
  function edit(item?: WorkTemplate): void {
    selected.value = item || null
    show.value = true
  }
  /**
   * 发布模板副本，成功后才关闭输入。
   * @param template 模板字段
   * @param expected 编辑时读取的版本
   */
  function publish(template: WorkTemplate, expected: number): void {
    emit(
      'run',
      { type: 'template', template, expectedVersion: expected },
      /** 保存成功关闭模板表单。 */ () => {
        show.value = false
      }
    )
  }
  /**
   * 发布启停状态，保留已经生成的工作和模板历史。
   * @param item 待切换的模板
   */
  function toggle(item: WorkTemplate): void {
    emit(
      'run',
      { type: 'template', template: { ...item, active: !item.active }, expectedVersion: item.version },
      /** 发布后保持当前列表。 */ () => {
        show.value = false
      }
    )
  }
  /** 按已发布模板补齐当期任务，执行结果由父容器提示，不自动重复生成。 */
  function generate(): void {
    emit(
      'run',
      { type: 'generate' },
      /** 本次无输入表单需要保留。 */ () => {
        show.value = false
      }
    )
  }
</script>
<template>
  <div class="pm-panel-heading">
    <div>
      <h2>周期任务模板</h2>
      <span class="pm-secondary">研发专项、市场计划及职能例行，按部门配置</span>
    </div>
    <div class="gap">
      <NButton @click="generate">生成当期待办</NButton>
      <NButton type="primary" @click="edit()">新增模板</NButton>
    </div>
  </div>
  <div class="pm-native-table">
    <table>
      <thead>
        <tr>
          <th>模板名称</th>
          <th>部门 / 类型</th>
          <th>周期 / 截止</th>
          <th>积分目录</th>
          <th>状态 / 版本</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in state.templates" :key="item.id">
          <td>{{ item.name }}</td>
          <td>
            {{ item.department }}
            <small>{{ kindLabels[item.kind] }}</small>
          </td>
          <td>
            {{ { daily: '每日', weekly: '每周', monthly: '每月' }[item.frequency] }}
            <small>生成日 {{ item.dueTime || '18:00' }}</small>
          </td>
          <td>{{ state.catalogs.find((catalog) => catalog.id === item.catalogId)?.name }}</td>
          <td>
            <NTag :type="item.active ? 'success' : 'default'" :bordered="false" size="small">{{ item.active ? '启用中' : '已停用' }}</NTag>
            <small>V{{ item.version }}</small>
          </td>
          <td>
            <div class="gap">
              <NButton text type="primary" @click="edit(item)">编辑</NButton>
              <NButton text @click="toggle(item)">{{ item.active ? '停用' : '启用' }}</NButton>
            </div>
          </td>
        </tr>
        <tr v-if="!state.templates.length"><td colspan="6" class="pm-secondary">暂无周期模板</td></tr>
      </tbody>
    </table>
  </div>
  <p class="pm-note">自然日日历；同模板/员工/日周月周期去重。改模板不会重建当期已生成任务，也不改历史工作。</p>
  <TemplateEditor v-model:show="show" :state="state" :item="selected" @save="publish" />
</template>
