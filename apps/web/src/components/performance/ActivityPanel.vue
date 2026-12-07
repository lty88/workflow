<script setup lang="tsx">
  import { computed, ref, watch } from 'vue'
  import { activitiesForScope, reminderActivities, activityScopes } from '@/performance/activity'
  import type { ActivityScope, DemoState, Person } from '@/performance/types'
  import ActivityList from './ActivityList.vue'
  import ActivityDrawer from './ActivityDrawer.vue'
  const props = defineProps<{ state: DemoState; actor: Person }>()
  const emit = defineEmits<{ open: [id: string] }>()
  const tab = ref<'activity' | 'reminders'>('activity')
  const scope = ref<ActivityScope>('all')
  const drawer = ref(false)

  const reminders = computed(() => reminderActivities(props.state, props.actor))
  const entries = computed(() => (tab.value === 'activity' ? activitiesForScope(props.state, props.actor, scope.value) : reminders.value))
  const preview = computed(() => entries.value.slice(0, 8))
  /** 切换身份后关闭旧筛选抽屉，恢复本人工作台视角。 */
  function resetView(): void {
    tab.value = 'activity'
    scope.value = 'all'
    drawer.value = false
  }
  watch(() => props.actor.id, resetView)
</script>
<template>
  <section class="pm-panel pm-stream-panel" aria-label="提醒与动态">
    <header class="pm-stream-heading">
      <h2>提醒与动态</h2>
      <button class="pm-stream-more" @click="drawer = true">
        查看全部
        <span aria-hidden="true">›</span>
      </button>
    </header>
    <div class="pm-stream-tabs" role="tablist" aria-label="提醒与动态分类">
      <button role="tab" :aria-selected="tab === 'activity'" :class="{ 'is-active': tab === 'activity' }" @click="tab = 'activity'">工作动态</button>
      <button role="tab" :aria-selected="tab === 'reminders'" :class="{ 'is-active': tab === 'reminders' }" @click="tab = 'reminders'">
        我的提醒
        <span v-if="reminders.length" class="pm-stream-count">{{ reminders.length }}</span>
      </button>
      <span class="pm-stream-total">{{ entries.length }} 条</span>
    </div>
    <div v-if="tab === 'activity'" class="pm-stream-scopes" aria-label="动态范围">
      <button
        v-for="item in activityScopes"
        :key="item.value"
        :aria-pressed="scope === item.value"
        :class="{ 'is-active': scope === item.value }"
        @click="scope = item.value"
      >
        {{ item.label }}
      </button>
    </div>
    <div class="pm-stream-preview">
      <ActivityList
        :entries="preview"
        :clock="state.clock"
        compact
        :empty-text="tab === 'reminders' ? '暂无需要关注的提醒' : '暂无动态，工作更新后会显示在这里'"
        @open="emit('open', $event)"
      />
    </div>
    <button v-if="entries.length > preview.length" class="pm-stream-bottom-more" @click="drawer = true">
      查看其余 {{ entries.length - preview.length }} 条{{ tab === 'activity' ? '动态' : '提醒' }}
      <span aria-hidden="true">›</span>
    </button>
  </section>
  <ActivityDrawer v-model:show="drawer" :state="state" :actor="actor" :initial-tab="tab" :initial-scope="scope" @open="emit('open', $event)" />
</template>
