<script setup lang="tsx">
  defineProps<{ items: { label: string; value: string | number; hint: string; tone?: string }[] }>()
</script>
<template>
  <div class="pm-metrics">
    <article v-for="item in items" :key="item.label" class="pm-metric">
      <div class="pm-metric-label">
        {{ item.label }}
        <span :class="['pm-indicator', item.tone]" />
      </div>
      <strong>{{ item.value }}</strong>
      <p>{{ item.hint }}</p>
    </article>
  </div>
</template>
