<script setup lang="tsx">
  import { computed, ref, watch, nextTick } from 'vue'
  import { NButton, NEmpty, NInput, NTag } from 'naive-ui'
  import { accessibleProjects, canManageProject } from '@/performance/collaboration'
  import { canViewWork, personName } from '@/performance/engine'
  import type { DemoCommand, DemoState, Person, ProjectGroup, ProjectGroupDraft, WorkItem } from '@/performance/types'
  import ProjectGroupEditor from './ProjectGroupEditor.vue'
  import WorkList from './WorkList.vue'
  const props = defineProps<{ state: DemoState; actor: Person }>()
  const emit = defineEmits<{ run: [command: DemoCommand, onSuccess: () => void]; open: [id: string]; action: [id: string, value: string, label: string] }>()
  const editor = ref(false)
  const editingProject = ref<ProjectGroup | null>(null)
  const selectedId = ref('')
  const query = ref('')
  const projects = computed(() => accessibleProjects(props.state, props.actor))
  const filtered = computed(() =>
    projects.value.filter((project) => !query.value.trim() || `${project.name} ${personName(props.state, project.managerId)}`.includes(query.value.trim()))
  )
  const selected = computed(() => filtered.value.find((project) => project.id === selectedId.value) || filtered.value[0] || null)
  const works = computed(() => (selected.value ? projectWork(selected.value.id) : []))
  /**
   * 将项目工作行操作交给工作区统一校验和确认。
   * @param id 工作标识
   * @param value 动作码
   * @param label 动作名称
   */
  function requestAction(id: string, value: string, label: string): void {
    emit('action', id, value, label)
  }
  /**
   * 返回项目内当前身份有权查看的工作，不泄露私有工作数量。
   * @param id 项目组标识
   * @returns 未删除且授权可见的项目工作
   */
  function projectWork(id: string): WorkItem[] {
    return props.state.tasks.filter((task) => task.projectId === id && !task.deletion && canViewWork(props.state, props.actor, task))
  }
  /**
   * 打开项目新建或成员维护表单。
   * @param project 待维护项目，缺省表示新建
   */
  function editProject(project?: ProjectGroup): void {
    editingProject.value = project || null
    editor.value = true
  }
  /**
   * 发布项目配置，成功后收起表单并定位所维护的项目。
   * @param project 项目名称及成员输入
   */
  function saveProject(project: ProjectGroupDraft): void {
    emit(
      'run',
      { type: 'save-project', project },
      /** 保存成功后定位项目，新建项目按更新后的目录显示。 */ () => {
        editor.value = false
        query.value = ''
        selectedId.value = project.id || ''
        void nextTick(
          /** 等待父状态更新后定位新建项目。 */ () => {
            selectedId.value =
              project.id || props.state.projects?.filter((item) => item.managerId === props.actor.id && item.name === project.name.trim()).at(-1)?.id || ''
          }
        )
      }
    )
  }
  /** 身份变化后收起旧编辑器并恢复本人的授权项目目录。 */
  function resetView(): void {
    editor.value = false
    editingProject.value = null
    selectedId.value = ''
    query.value = ''
  }
  watch(() => props.actor.id, resetView)
</script>
<template>
  <div class="pm-project-page-heading">
    <div>
      <h2>项目协作空间</h2>
      <p class="pm-secondary">{{ projects.length }} 个可见项目组 · 查看成员与项目工作</p>
    </div>
    <NButton v-if="canManageProject(state, actor)" type="primary" @click="editProject()">新建项目组</NButton>
  </div>
  <div v-if="projects.length" class="pm-project-workspace">
    <section class="pm-panel pm-project-directory" aria-label="项目组目录">
      <NInput v-model:value="query" clearable placeholder="搜索项目或负责人" aria-label="搜索项目组" />
      <div v-if="filtered.length" class="pm-project-choices">
        <button
          v-for="project in filtered"
          :key="project.id"
          :class="['pm-project-choice', { 'is-active': selected?.id === project.id }]"
          :aria-pressed="selected?.id === project.id"
          @click="selectedId = project.id"
        >
          <strong>{{ project.name }}</strong>
          <span>{{ personName(state, project.managerId) }}负责</span>
          <small>{{ project.members.length }} 位成员 · {{ projectWork(project.id).length }} 项可见工作</small>
        </button>
      </div>
      <NEmpty
        v-else
        size="small"
        :description="query ? '没有匹配的项目组' : canManageProject(state, actor) ? '暂无项目组，可在右上角新建' : '尚未加入项目组，请联系主管或HR'"
        class="pm-stream-empty"
      />
    </section>
    <div v-if="selected" class="pm-project-content">
      <section class="pm-panel">
        <div class="pm-panel-heading">
          <div>
            <h2>{{ selected.name }}</h2>
            <span class="pm-secondary">负责人：{{ personName(state, selected.managerId) }}</span>
          </div>
          <NButton v-if="canManageProject(state, actor, selected)" secondary @click="editProject(selected)">维护成员</NButton>
        </div>
        <div class="pm-project-members">
          <NTag v-for="id in selected.members" :key="id" :bordered="false" size="small">{{ personName(state, id) }}</NTag>
        </div>
        <p class="pm-note">成员按共享范围查看工作、进展和讨论；办理及个人积分仍按原权限。</p>
      </section>
      <WorkList :state="state" :actor="actor" :tasks="works" title="项目内授权工作" @open="emit('open', $event)" @action="requestAction" />
    </div>
    <section v-else class="pm-panel"><NEmpty description="在左侧选择项目组，即可查看成员和相关工作" class="pm-stream-empty" /></section>
  </div>
  <section v-else class="pm-panel">
    <NEmpty :description="canManageProject(state, actor) ? '暂无项目组，请从右上角新建' : '尚未加入项目组，请联系主管或HR添加成员'" class="pm-stream-empty" />
  </section>
  <ProjectGroupEditor v-model:show="editor" :state="state" :actor="actor" :project="editingProject" @save="saveProject" />
</template>
