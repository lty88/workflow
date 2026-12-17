<script setup lang="tsx">
  import { computed, ref, watch } from 'vue'
  import { NButton, NForm, NFormItem, NInput, NModal, NSelect, NSwitch } from 'naive-ui'
  import { kindLabels } from '@/performance/seed'
  import type { DemoState, WorkTemplate } from '@/performance/types'
  const props = defineProps<{ show: boolean; state: DemoState; item: WorkTemplate | null }>()
  const emit = defineEmits<{ 'update:show': [show: boolean]; save: [value: WorkTemplate, expected: number] }>()
  const form = ref<WorkTemplate>(blank())
  const expected = ref(0)
  const departments = computed(() => props.state.departments.filter((item) => item.parentId).map((item) => ({ label: item.name, value: item.name })))
  const owners = computed(() =>
    props.state.people
      .filter((person) => person.active && person.role === 'employee' && person.department === form.value.department)
      .map((person) => ({ label: person.name, value: person.id }))
  )
  const department = computed(() => props.state.departments.find((item) => item.name === form.value.department))
  const catalogs = computed(() =>
    props.state.catalogs
      .filter((item) => (item.active !== false || item.id === form.value.catalogId) && (item.track === 'all' || item.track === department.value?.track))
      .map((item) => ({ label: `${item.name}${item.active === false ? '（已停用）' : ''}`, value: item.id, disabled: item.active === false }))
  )
  const kinds = computed(() =>
    ['project', ...(department.value?.track === 'research' ? [] : ['routine']), ...(department.value?.track === 'market' ? ['plan'] : [])].map((value) => ({
      label: kindLabels[value as WorkTemplate['kind']],
      value,
    }))
  )
  /**
   * 创建周期模板草案。
   * @returns 行政例行的默认字段，可在表单切换部门
   */
  function blank(): WorkTemplate {
    return {
      id: '',
      name: '',
      department: '行政人事部',
      kind: 'routine',
      catalogId: props.state.catalogs.find((item) => item.active !== false && ['function', 'all'].includes(item.track))?.id || '',
      frequency: 'daily',
      ownerIds: [],
      weekdays: [],
      dueTime: '18:00',
      description: '',
      criteria: '',
      active: true,
      version: 0,
    }
  }
  /** 打开时复制模板和版本，取消不改变已生成任务。 */
  function initialize(): void {
    if (!props.show) return
    expected.value = props.item?.version || 0
    form.value = props.item ? { ...props.item, dueTime: props.item.dueTime || '18:00' } : blank()
  }
  /**
   * 切换部门后选取兼容任务类型和目录，清除不适用字段。
   * @param value 新的部门名称
   */
  function changeDepartment(value: string): void {
    form.value.department = value
    form.value.ownerIds = []
    const track = props.state.departments.find((item) => item.name === value)?.track
    form.value.kind = track === 'research' ? 'project' : track === 'market' ? 'plan' : 'routine'
    form.value.catalogId = props.state.catalogs.find((item) => item.active !== false && (item.track === track || item.track === 'all'))?.id || ''
  }
  /** 提交模板副本及编辑版本，由父容器确认保存结果。 */
  function submit(): void {
    emit('save', { ...form.value }, expected.value)
  }
  watch(() => props.show, initialize)
</script>
<template>
  <NModal
    :show="show"
    preset="card"
    :title="item ? '编辑周期模板' : '新增周期模板'"
    class="pm-modal"
    :style="{ width: '650px' }"
    @update:show="emit('update:show', $event)"
  >
    <NForm label-placement="top">
      <NFormItem label="模板名称"><NInput v-model:value="form.name" maxlength="80" /></NFormItem>
      <div class="pm-form-grid">
        <NFormItem label="适用部门"><NSelect :value="form.department" :options="departments" @update:value="changeDepartment" /></NFormItem>
        <NFormItem label="任务类型"><NSelect v-model:value="form.kind" :options="kinds" /></NFormItem>
      </div>
      <NFormItem label="执行员工（留空表示本部门全体有效员工）">
        <NSelect v-model:value="form.ownerIds" multiple clearable :options="owners" placeholder="可按岗位选择对应员工" />
      </NFormItem>
      <NFormItem label="每周执行日（留空表示每天，暂不含法定节假日日历）">
        <NSelect
          v-model:value="form.weekdays"
          multiple
          clearable
          :options="[
            { label: '周一', value: 1 },
            { label: '周二', value: 2 },
            { label: '周三', value: 3 },
            { label: '周四', value: 4 },
            { label: '周五', value: 5 },
            { label: '周六', value: 6 },
            { label: '周日', value: 0 },
          ]"
        />
      </NFormItem>
      <NFormItem label="积分目录"><NSelect v-model:value="form.catalogId" :options="catalogs" placeholder="选择该部门适用的生效目录" /></NFormItem>
      <div class="pm-form-grid">
        <NFormItem label="生成周期">
          <NSelect
            v-model:value="form.frequency"
            :options="[
              { label: '每日', value: 'daily' },
              { label: '每周', value: 'weekly' },
              { label: '每月', value: 'monthly' },
            ]"
          />
        </NFormItem>
        <NFormItem label="生成日截止时间（HH:mm）"><NInput v-model:value="form.dueTime" maxlength="5" placeholder="18:00" /></NFormItem>
      </div>
      <NFormItem label="工作说明"><NInput v-model:value="form.description" type="textarea" :rows="2" maxlength="5000" /></NFormItem>
      <NFormItem label="成果与验收要求"><NInput v-model:value="form.criteria" type="textarea" :rows="2" maxlength="5000" /></NFormItem>
      <NFormItem label="启用状态"><NSwitch v-model:value="form.active" /></NFormItem>
      <p class="pm-note">
        职能部门例行模板保存后自动补齐当天待办；打开页面、返回页面及页面运行期间定期检查。按演示时钟日期执行，同模板/员工/周期只生成一次；停用影响后续生成，已有任务不改写。非职能例行模板仍通过HR生成入口执行。
      </p>
    </NForm>
    <template #footer>
      <div class="pm-dialog-actions">
        <NButton @click="emit('update:show', false)">取消</NButton>
        <NButton type="primary" :disabled="!form.name.trim() || !form.catalogId" @click="submit">发布模板版本</NButton>
      </div>
    </template>
  </NModal>
</template>
