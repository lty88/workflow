<script setup lang="tsx">
  import { computed } from 'vue'
  import { NEmpty } from 'naive-ui'
  import { activityTime, groupActivities } from '@/performance/activity'
  import { statusLabels } from '@/performance/seed'
  import type { WorkActivity } from '@/performance/types'
  const props = defineProps<{ entries: WorkActivity[]; clock: string; compact?: boolean; emptyText?: string }>()
  const emit = defineEmits<{ open: [id: string] }>()
  const groups = computed(() => groupActivities(props.entries, props.clock))
</script>
<template>
  <div class="pm-stream-list" :class="{ 'is-compact': compact }">
    <NEmpty v-if="!entries.length" size="small" :description="emptyText || '暂无工作动态，工作更新后会显示在这里'" class="pm-stream-empty" />
    <section v-for="group in groups" :key="group.day" class="pm-stream-day">
      <h3 class="pm-stream-day-label">{{ group.label }}</h3>
      <article v-for="entry in group.entries" :key="entry.id" class="pm-stream-row">
        <span class="pm-stream-avatar" :class="{ 'is-system': entry.by === 'system' }" aria-hidden="true">{{ entry.actorName.slice(-2) }}</span>
        <div class="pm-stream-body">
          <div class="pm-stream-sentence">
            <span class="pm-stream-actor">{{ entry.actorName }}</span>
            <span class="pm-stream-action">{{ entry.action }}</span>
            <button class="pm-stream-target" :title="`${entry.title} · ${entry.taskId}`" @click="emit('open', entry.taskId)">{{ entry.title }}</button>
          </div>
          <div v-if="!compact || (entry.fromStatus && entry.toStatus && entry.fromStatus !== entry.toStatus)" class="pm-stream-meta">
            <span v-if="!compact">{{ entry.taskId }} · {{ entry.department }}</span>
            <span v-if="entry.fromStatus && entry.toStatus && entry.fromStatus !== entry.toStatus">
              {{ statusLabels[entry.fromStatus] }} → {{ statusLabels[entry.toStatus] }}
            </span>
          </div>
          <details v-if="!compact && entry.detail" class="pm-stream-detail">
            <summary>查看说明</summary>
            <p class="pm-prewrap">{{ entry.detail }}</p>
          </details>
        </div>
        <time class="pm-stream-time" :datetime="entry.at" :title="entry.at">{{ activityTime(entry.at) }}</time>
      </article>
    </section>
  </div>
</template>
