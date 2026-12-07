<script setup lang="tsx">
  import { computed, ref, watch } from 'vue'
  import { NButton, NDatePicker, NDrawer, NDrawerContent, NInput, NSelect } from 'naive-ui'
  import { activitiesForScope, reminderActivities } from '@/performance/activity'
  import type { ActivityScope, DemoState, Person } from '@/performance/types'
  import ActivityList from './ActivityList.vue'
  const props = defineProps<{ show: boolean; state: DemoState; actor: Person; initialTab: 'activity' | 'reminders'; initialScope: ActivityScope }>()
  const emit = defineEmits<{ 'update:show': [value: boolean]; open: [id: string] }>()
  const tab = ref<'activity' | 'reminders'>('activity')
  const scope = ref<ActivityScope>('all')
  const query = ref('')
  const department = ref<string | null>(null)
  const projectId = ref<string | null>(null)
  const action = ref<string | null>(null)
  const range = ref<[number, number] | null>(null)
  const limit = ref(50)
  const entries = computed(() =>
    tab.value === 'activity' ? activitiesForScope(props.state, props.actor, scope.value) : reminderActivities(props.state, props.actor)
  )
  const departmentOptions = computed(() => [...new Set(entries.value.map((entry) => entry.department))].map((value) => ({ label: value, value })))
  const projectOptions = computed(() =>
    (props.state.projects || [])
      .filter((project) => entries.value.some((entry) => entry.projectId === project.id))
      .map((project) => ({ label: project.name, value: project.id }))
  )
  const actionOptions = computed(() => [...new Set(entries.value.map((entry) => entry.action))].map((value) => ({ label: value, value })))
  const filtered = computed(() =>
    entries.value.filter(
      (entry) =>
        (!department.value || entry.department === department.value) &&
        (!projectId.value || entry.projectId === projectId.value) &&
        (!action.value || entry.action === action.value) &&
        (!range.value || (Date.parse(entry.at) >= range.value[0] && Date.parse(entry.at) < range.value[1] + 86_400_000)) &&
        (!query.value.trim() || `${entry.title} ${entry.actorName} ${entry.action} ${entry.detail}`.toLowerCase().includes(query.value.trim().toLowerCase()))
    )
  )
  const shown = computed(() => filtered.value.slice(0, limit.value))
  /** 打开完整动态抽屉时继承工作台当前页签与范围，清除旧搜索条件。 */
  function initialize(): void {
    if (!props.show) return
    tab.value = props.initialTab
    scope.value = props.initialScope
    query.value = ''
    department.value = null
    projectId.value = null
    action.value = null
    range.value = null
    limit.value = 50
  }
  /** 切换提醒或动态时清除不适用的高级筛选条件。 */
  function resetFilters(): void {
    query.value = ''
    department.value = null
    projectId.value = null
    action.value = null
    range.value = null
    limit.value = 50
  }
  watch(tab, resetFilters)
  /** 筛选变化后恢复首批列表，不向浏览器存储写入数据。 */
  function resetLimit(): void {
    limit.value = 50
  }
  watch(() => props.show, initialize)
  watch([tab, scope, query, department, projectId, action, range], resetLimit)
</script>
<template>
  <NDrawer :show="show" :width="880" :style="{ maxWidth: '100vw' }" @update:show="emit('update:show', $event)">
    <NDrawerContent title="提醒与动态" closable class="pm-stream-drawer">
      <div class="pm-stream-tabs">
        <button :class="{ 'is-active': tab === 'activity' }" @click="tab = 'activity'">工作动态</button>
        <button :class="{ 'is-active': tab === 'reminders' }" @click="tab = 'reminders'">我的提醒</button>
        <span class="pm-stream-total">{{ filtered.length }} 条</span>
      </div>
      <div class="pm-stream-filters">
        <NInput v-model:value="query" clearable placeholder="搜索工作、人员或动态" aria-label="搜索全部动态" />
        <NSelect
          v-if="tab === 'activity'"
          v-model:value="scope"
          :options="[
            { label: '全部授权动态', value: 'all' },
            { label: '与我有关', value: 'mine' },
            { label: '项目', value: 'project' },
            { label: '部门', value: 'department' },
            { label: '协同', value: 'collaboration' },
          ]"
        />
        <NSelect v-model:value="department" clearable :options="departmentOptions" placeholder="全部授权部门" />
        <NSelect v-model:value="projectId" clearable :options="projectOptions" placeholder="全部授权项目" />
        <NSelect v-model:value="action" clearable :options="actionOptions" placeholder="全部操作" />
        <NDatePicker v-model:value="range" type="daterange" clearable />
      </div>
      <ActivityList :entries="shown" :clock="state.clock" @open="emit('open', $event)" />
      <NButton v-if="shown.length < filtered.length" secondary block @click="limit += 50">加载更多</NButton>
    </NDrawerContent>
  </NDrawer>
</template>
