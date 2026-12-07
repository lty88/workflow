<script setup lang="tsx">
  import { computed, ref } from 'vue'
  import { NButton, NInput, NSelect, NTag, useDialog } from 'naive-ui'
  import { trackLabels } from '@/performance/seed'
  import type { CatalogItem, DemoCommand, DemoState } from '@/performance/types'
  import CatalogEditor from './CatalogEditor.vue'
  const props = defineProps<{ state: DemoState }>()
  const emit = defineEmits<{ run: [command: DemoCommand, onSuccess: () => void] }>()
  const dialog = useDialog()
  const show = ref(false)
  const selected = ref<CatalogItem | null>(null)
  const query = ref('')
  const status = ref<string | null>(null)
  const rows = computed(() =>
    props.state.catalogs.filter(
      (item) =>
        (!status.value || (status.value === 'active' ? item.active !== false : item.active === false)) &&
        (!query.value.trim() || `${item.group}${item.category}${item.name}`.includes(query.value.trim()))
    )
  )
  /**
   * 打开目录新建或编辑表单。
   * @param item 要编辑的目录，缺省为新建
   */
  function edit(item?: CatalogItem): void {
    selected.value = item || null
    show.value = true
  }
  /**
   * 发布目录副本，领域保存成功后才关闭表单。
   * @param catalog 目录输入
   * @param expected 编辑时读取的版本
   */
  function publish(catalog: CatalogItem, expected: number): void {
    emit(
      'run',
      { type: 'catalog', catalog, expectedVersion: expected },
      /** 发布成功后关闭目录编辑器。 */ () => {
        show.value = false
      }
    )
  }
  /**
   * 确认启停目录，只改变后续可选目录，不删除历史引用。
   * @param item 要切换的目录条目
   */
  function toggle(item: CatalogItem): void {
    const active = item.active === false
    const prompt = dialog.warning({
      title: `${active ? '启用' : '停用'}目录？`,
      content: `「${item.name}」将发布新版本；已有工作和积分保持原口径。`,
      positiveText: '确认发布',
      negativeText: '取消',
      onPositiveClick: /** 提交启停事务，失败时保留确认框。 */ () => {
        emit('run', { type: 'catalog', catalog: { ...item, active }, expectedVersion: item.version || 1 }, /** 成功后关闭确认。 */ () => prompt.destroy())
        return false
      },
    })
  }
</script>
<template>
  <div class="pm-panel-heading">
    <div>
      <h2>积分目录</h2>
      <span class="pm-secondary">维护一级板块下的分类、事项、适用条线及计分边界</span>
    </div>
    <NButton type="primary" @click="edit()">新增目录</NButton>
  </div>
  <div class="pm-config-toolbar">
    <NInput v-model:value="query" clearable placeholder="搜索板块、分类或事项" />
    <NSelect
      v-model:value="status"
      clearable
      :options="[
        { label: '启用中', value: 'active' },
        { label: '已停用', value: 'inactive' },
      ]"
      placeholder="全部状态"
    />
  </div>
  <div class="pm-native-table">
    <table>
      <thead>
        <tr>
          <th>一级 / 二级</th>
          <th>三级事项</th>
          <th>适用条线</th>
          <th>默认工作量</th>
          <th>调整区间</th>
          <th>状态 / 版本</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in rows" :key="item.id">
          <td>
            {{ item.group }}
            <small>{{ item.category }}</small>
          </td>
          <td>{{ item.name }}</td>
          <td>{{ item.track === 'all' ? '通用' : trackLabels[item.track] }}</td>
          <td>{{ item.points }} W</td>
          <td>{{ item.min }} 至 {{ item.max }}</td>
          <td>
            <NTag :type="item.active === false ? 'default' : 'success'" size="small" :bordered="false">{{ item.active === false ? '已停用' : '启用中' }}</NTag>
            <small>V{{ item.version || 1 }}</small>
          </td>
          <td>
            <div class="gap">
              <NButton text type="primary" @click="edit(item)">编辑</NButton>
              <NButton text @click="toggle(item)">{{ item.active === false ? '启用' : '停用' }}</NButton>
            </div>
          </td>
        </tr>
        <tr v-if="!rows.length"><td colspan="7" class="pm-secondary">暂无匹配目录</td></tr>
      </tbody>
    </table>
  </div>
  <CatalogEditor v-model:show="show" :item="selected" @save="publish" />
</template>
