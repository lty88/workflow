<script setup lang="tsx">
  import { computed, ref, watch } from 'vue'
  import { NAlert, NButton, NForm, NFormItem, NInput, NModal, NSelect } from 'naive-ui'
  import { managedDepartments } from '@/performance/organization'
  import type { DemoState, Person, ProjectGroup, ProjectGroupDraft } from '@/performance/types'
  const props = defineProps<{ show: boolean; state: DemoState; actor: Person; project: ProjectGroup | null }>()
  const emit = defineEmits<{ 'update:show': [value: boolean]; save: [value: ProjectGroupDraft] }>()
  const form = ref<ProjectGroupDraft>({ name: '', members: [] })
  const options = computed(() =>
    props.state.people
      .filter(
        (p) =>
          p.active &&
          (p.id === props.actor.id || ['hr', 'gm'].includes(props.actor.role) || managedDepartments(props.state, props.actor).includes(p.department))
      )
      .map((p) => ({ label: `${p.name} · ${p.department}`, value: p.id }))
  )
  /** 打开表单时克隆项目成员，避免未确认修改影响现有授权。 */
  function initialize(): void {
    if (!props.show) return
    form.value = props.project
      ? { id: props.project.id, name: props.project.name, members: [...props.project.members] }
      : { name: '', members: [props.actor.id] }
  }
  /** 提交项目组名称与成员的独立副本，领域层再次检查维护和跨部门权限。 */
  function submit(): void {
    emit('save', { ...form.value, members: [...form.value.members] })
  }
  watch(() => props.show, initialize)
</script>
<template>
  <NModal
    :show="show"
    preset="card"
    :title="project ? '维护项目成员' : '新建项目组'"
    class="pm-modal"
    :style="{ width: '620px' }"
    @update:show="emit('update:show', $event)"
  >
    <NAlert type="info" :bordered="false" class="mb">
      部门主管只能配置本部门成员；跨部门项目请由分管领导或HR创建。项目成员可看项目公开工作及参与讨论，不自动获得他人的办理或积分权限。
    </NAlert>
    <NForm label-placement="top">
      <NFormItem label="项目组名称"><NInput v-model:value="form.name" maxlength="100" placeholder="例如：绩效平台项目组" /></NFormItem>
      <NFormItem label="项目成员"><NSelect v-model:value="form.members" multiple filterable :options="options" placeholder="选择项目成员" /></NFormItem>
    </NForm>
    <template #footer>
      <div class="pm-dialog-actions">
        <NButton @click="emit('update:show', false)">取消</NButton>
        <NButton type="primary" :disabled="!form.name.trim()" @click="submit">保存项目组</NButton>
      </div>
    </template>
  </NModal>
</template>
