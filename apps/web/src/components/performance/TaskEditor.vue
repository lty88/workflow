<script setup lang="tsx">
  import { computed, ref, watch } from 'vue'
  import { NAlert, NButton, NDatePicker, NForm, NFormItem, NInput, NInputNumber, NModal, NSelect, NRadioGroup, NRadioButton, NSwitch } from 'naive-ui'
  import TaskAssignmentEditor from './TaskAssignmentEditor.vue'
  import { dateKey } from '@/performance/engine'
  import { policyFor } from '@/performance/policy'
  import { kindLabels } from '@/performance/seed'
  import { accessibleProjects } from '@/performance/collaboration'
  import type { DemoState, Person, TaskAssignmentDraft, TaskDraft, WorkKind } from '@/performance/types'
  const props = defineProps<{ show: boolean; actor: Person; state: DemoState }>()
  const emit = defineEmits<{ 'update:show': [show: boolean]; save: [draft: TaskDraft] }>()
  const form = ref<TaskDraft>(initial())
  const draftWarning = ref('')
  const kindOptions = computed(() =>
    Object.entries(kindLabels)
      .filter(
        ([key]) =>
          key !== 'routine' &&
          (key !== 'plan' || props.actor.track === 'market') &&
          (props.actor.role !== 'employee' || ['self', 'collaboration', ...(props.actor.track === 'market' ? ['plan'] : [])].includes(key))
      )
      .map(([value, label]) => ({ value, label }))
  )
  const departmentOptions = computed(() =>
    [...new Set(props.state.people.filter((p) => p.role === 'employee' && p.active).map((p) => p.department))].map((value) => ({ label: value, value }))
  )
  const ownerOptions = computed(() =>
    props.state.people
      .filter(
        (p) =>
          p.active &&
          p.role === 'employee' &&
          (!form.value.projectId || props.state.projects?.find((group) => group.id === form.value.projectId)?.members.includes(p.id)) &&
          (form.value.kind === 'collaboration'
            ? p.department !== props.actor.department
            : props.actor.role !== 'manager' || props.actor.scope.includes(p.department))
      )
      .map((p) => ({ label: `${p.name} · ${p.department}`, value: p.id }))
  )
  const catalogOptions = computed(() =>
    props.state.catalogs.filter((c) => c.active !== false).map((c) => ({ value: c.id, label: `${c.name} · ${c.points} 工作量标准` }))
  )
  const projectOptions = computed(() => accessibleProjects(props.state, props.actor).map((project) => ({ label: project.name, value: project.id })))
  const participantOptions = computed(() =>
    props.state.people
      .filter(
        (p) =>
          p.active &&
          (form.value.projectId
            ? props.state.projects?.find((group) => group.id === form.value.projectId)?.members.includes(p.id)
            : form.value.kind === 'collaboration' || p.department === form.value.department)
      )
      .map((p) => ({ label: p.name, value: p.id }))
  )
  const visibilityOptions = computed(() => [
    { value: 'participants', label: '仅责任人与协同成员' },
    { value: 'department', label: '归属部门成员可见' },
    ...(form.value.projectId ? [{ value: 'project', label: '项目组全体成员可见' }] : []),
  ])
  const policy = computed(() => policyFor(props.state, props.actor.track, dateKey(props.state.clock).slice(0, 7)))
  const due = computed({ get: () => new Date(form.value.due).getTime(), set: setDue })
  /**
   * 根据当前身份及生效目录生成默认免审批的自发工作草案，使目录默认工作量实际进入表单。
   * @returns 默认表单
   */
  function initial(): TaskDraft {
    const preferred = props.actor.track === 'market' ? 'c4' : props.actor.track === 'function' ? 'c5' : 'c2'
    const selectedCatalog =
      props.state.catalogs.find((item) => item.id === preferred && item.active !== false) ||
      props.state.catalogs.find((item) => item.active !== false && (item.track === props.actor.track || item.track === 'all'))
    return {
      title: '',
      scoringEnabled: true,
      approvalRequired: false,
      projectId: '',
      visibility: 'participants',
      participants: [],
      kind: props.actor.track === 'market' && props.actor.role === 'employee' ? 'plan' : props.actor.role === 'employee' ? 'self' : 'project',
      owners: [],
      assignment: { mode: 'single', leadId: props.actor.id, capacity: 1, slots: [] },
      department: props.actor.department === '管理层' ? '技术研发部' : props.actor.department,
      due: `${dateKey(new Date(new Date(props.state.clock).getTime() + 86_400_000).toISOString())}T18:00:00+08:00`,
      description: '',
      criteria: '',
      catalogId: selectedCatalog?.id || '',
      points: selectedCatalog?.points || 0,
      priority: 'normal',
      publish: true,
    }
  }
  /**
   * 更新上海时区截止时间。
   * @param value 日期组件时间戳
   */
  function setDue(value: number | null): void {
    if (value) form.value.due = new Date(value).toISOString()
  }
  /**
   * 按业务类型切换目录及承接人，避免复用不合适的隐藏字段。
   * @param value 新业务类型
   */
  function changeKind(value: WorkKind): void {
    form.value.kind = value
    form.value.approvalRequired = false
    form.value.owners = []
    form.value.assignment = { mode: 'single', leadId: props.actor.id, capacity: 1, slots: [] }
    form.value.participants = []
    const id = value === 'collaboration' ? 'c3' : value === 'plan' ? 'c4' : props.actor.track === 'function' ? 'c5' : 'c2'
    changeCatalog(id)
  }
  /**
   * 采用目录默认工作量，实际绩效加减分留待上级确认。
   * @param id 积分目录标识
   */
  function changeCatalog(id: string): void {
    form.value.catalogId = id
    form.value.points = props.state.catalogs.find((c) => c.id === id)?.points || 0
  }
  /** 打开时恢复当前身份草稿，解析失败回到默认表单。 */
  function restoreDraft(): void {
    if (!props.show) return
    form.value = initial()
    draftWarning.value = ''
    try {
      const raw = localStorage.getItem(`workflow:performance-draft:${props.actor.id}`)
      if (raw) {
        const parsed = JSON.parse(raw) as TaskDraft
        if (
          typeof parsed.title === 'string' &&
          Array.isArray(parsed.owners) &&
          typeof parsed.description === 'string' &&
          typeof parsed.criteria === 'string' &&
          Number.isFinite(Date.parse(parsed.due)) &&
          kindOptions.value.some((o) => o.value === parsed.kind)
        )
          form.value = {
            ...initial(),
            ...parsed,
            approvalRequired: parsed.approvalRequired === true,
            assignment:
              parsed.assignment ||
              (parsed.owners.length > 1
                ? {
                    mode: 'team',
                    leadId: props.actor.id,
                    capacity: parsed.owners.length,
                    slots: parsed.owners.map((id, index) => ({ ownerId: id, role: `分工${index + 1}`, share: 100 / parsed.owners.length })),
                  }
                : initial().assignment),
          }
      }
    } catch {
      draftWarning.value = '草稿存储不可用，当前表单仍可提交。'
    }
  }
  /**
   * 绑定有权参与的项目组并初始化共享范围，清除旧协同成员避免残留授权。
   * @param id 选中的项目组标识，清空时恢复责任人可见
   */
  function changeProject(id: string | null): void {
    form.value.projectId = id || ''
    form.value.visibility = id ? 'project' : 'participants'
    form.value.participants = []
    form.value.owners = []
    if (form.value.assignment) form.value.assignment.slots = form.value.assignment.slots.map((slot) => ({ ...slot, ownerId: '' }))
  }
  /** 保存当前身份草稿并关闭，不发送网络请求。 */
  function saveDraft(): void {
    try {
      localStorage.setItem(`workflow:performance-draft:${props.actor.id}`, JSON.stringify(form.value))
    } catch {
      draftWarning.value = '草稿保存失败，请复制内容后再关闭。'
      return
    }
    emit('update:show', false)
  }
  /**
   * 更新执行模式，单人模式清除多余成员，协作人员由分工表指定。
   * @param assignment 执行模式及分工配置
   */
  function changeAssignment(assignment: TaskAssignmentDraft): void {
    form.value.assignment = assignment
    if (assignment.mode === 'single') form.value.owners = form.value.owners.slice(0, 1)
    if (assignment.mode === 'team') form.value.owners = []
  }
  /** 提交独立表单副本，父容器成功后再关闭。 */
  function submit(): void {
    emit('save', JSON.parse(JSON.stringify(form.value)) as TaskDraft)
  }
  watch(() => props.show, restoreDraft)
</script>
<template>
  <NModal :show="show" preset="card" title="发起一项工作" class="pm-modal" :style="{ width: '720px' }" @update:show="emit('update:show', $event)">
    <NAlert type="info" :bordered="false" class="mb">
      自发工作默认直接申报、记录日志和完成留档；需要审批时主动选择。主管任务可选择单人负责、多人协作或每人独立完成。
    </NAlert>
    <NAlert v-if="draftWarning" type="warning">{{ draftWarning }}</NAlert>
    <NForm label-placement="top">
      <div class="pm-form-grid">
        <NFormItem label="业务类型"><NSelect :value="form.kind" :options="kindOptions" @update:value="changeKind" /></NFormItem>
        <NFormItem label="优先级">
          <NSelect
            v-model:value="form.priority"
            :options="[
              { value: 'normal', label: '普通' },
              { value: 'high', label: '重要' },
            ]"
          />
        </NFormItem>
      </div>
      <NFormItem label="是否参与积分评价">
        <NSwitch v-model:value="form.scoringEnabled" />
        <span class="pm-note">关闭后仅记录工作，不要求积分目录，不生成积分。</span>
      </NFormItem>
      <NFormItem v-if="form.kind === 'plan'" label="计划执行日期 YYYY-MM-DD">
        <NInput v-model:value="form.executionDate" placeholder="不填则按截止日期" />
        <p>计划提交与执行结果分别留时间戳；执行日前仅查看计划。</p>
      </NFormItem>
      <NFormItem v-if="form.kind === 'collaboration'" label="提供方部门（可先不选执行人，接收后分派）">
        <NSelect v-model:value="form.department" :options="departmentOptions.filter((d) => d.value !== actor.department)" />
      </NFormItem>
      <NAlert v-if="form.kind === 'self' && policy.selfApproval === 'required'" type="warning">本条线HR方案要求领导确认，提交后按制度进入待确认。</NAlert>
      <NFormItem v-if="form.kind === 'self'" label="是否需要领导审批">
        <div>
          <NRadioGroup :disabled="policy.selfApproval === 'required'" v-model:value="form.approvalRequired" aria-label="是否需要领导审批">
            <NRadioButton :value="false">不需要（默认）</NRadioButton>
            <NRadioButton :value="true">需要领导审批</NRadioButton>
          </NRadioGroup>
          <p class="pm-note">根据线下沟通或HR制度选择。免审批可直接记录并完成，不自动加分；延期和绩效赋分仍按原制度办理。</p>
        </div>
      </NFormItem>
      <NFormItem label="所属项目组">
        <NSelect
          :value="form.projectId || null"
          :options="projectOptions"
          clearable
          placeholder="可选；项目组由主管、分管或HR创建"
          @update:value="changeProject"
        />
      </NFormItem>
      <NFormItem label="工作可见范围"><NSelect v-model:value="form.visibility" :options="visibilityOptions" /></NFormItem>
      <NFormItem label="额外协同成员（可查看与讨论，不获得验收或计分权限）">
        <NSelect v-model:value="form.participants" multiple filterable clearable :options="participantOptions" placeholder="按需选择协同参与人" />
      </NFormItem>
      <NFormItem label="工作标题（必填）"><NInput v-model:value="form.title" maxlength="100" placeholder="用一句话说明要交付什么" /></NFormItem>
      <NFormItem label="工作内容与价值（必填）">
        <NInput v-model:value="form.description" type="textarea" maxlength="3000" placeholder="背景、目标及工作范围" />
      </NFormItem>
      <NFormItem label="验收标准（必填）">
        <NInput v-model:value="form.criteria" type="textarea" maxlength="3000" placeholder="明确交付物、质量与核对方式" />
      </NFormItem>
      <TaskAssignmentEditor
        v-if="!['self', 'plan'].includes(form.kind) && ['manager', 'leader', 'gm', 'hr'].includes(actor.role) && form.assignment"
        :model-value="form.assignment"
        :people="state.people.filter((person) => ownerOptions.some((option) => option.value === person.id))"
        :actor="actor"
        :has-owners="!!form.owners.length"
        @update:model-value="changeAssignment"
      />
      <NFormItem
        v-if="!['self', 'plan'].includes(form.kind) && form.assignment?.mode !== 'team'"
        :label="form.assignment?.mode === 'independent' ? '执行成员（可多选；留空开放多人领取）' : '执行成员（指定一人；留空进入部门大厅）'"
      >
        <NSelect
          v-model:value="form.owners"
          :max="form.assignment?.mode === 'single' ? 1 : undefined"
          multiple
          clearable
          :options="ownerOptions"
          placeholder="选择负责交付的成员"
        />
      </NFormItem>
      <div class="pm-form-grid">
        <NFormItem v-if="!form.owners.length && !['self', 'plan', 'collaboration'].includes(form.kind)" label="任务大厅部门">
          <NSelect v-model:value="form.department" :options="departmentOptions" />
        </NFormItem>
        <NFormItem label="截止时间（按本机日期组件显示）"><NDatePicker v-model:value="due" type="datetime" clearable /></NFormItem>
        <NFormItem v-if="form.scoringEnabled !== false" label="积分目录">
          <NSelect :value="form.catalogId" :options="catalogOptions" @update:value="changeCatalog" />
        </NFormItem>
        <NFormItem
          v-if="form.scoringEnabled !== false"
          :label="
            form.assignment?.mode === 'independent'
              ? '每人工作量预算（各自交付）'
              : form.assignment?.mode === 'team'
                ? '共享工作量预算（全组总额）'
                : '工作量预算（非百分制加分）'
          "
        >
          <NInputNumber v-model:value="form.points" :min="0" :max="100" />
        </NFormItem>
      </div>
    </NForm>
    <template #footer>
      <div class="pm-dialog-actions">
        <NButton @click="saveDraft">保存草稿</NButton>
        <NButton type="primary" @click="submit">
          {{ form.kind === 'self' ? (form.approvalRequired ? '提交上级确认' : '申报并开始记录') : form.kind === 'plan' ? '提交计划并生成待办' : '发布工作' }}
        </NButton>
      </div>
    </template>
  </NModal>
</template>
