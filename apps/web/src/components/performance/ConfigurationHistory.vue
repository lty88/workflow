<script setup lang="tsx">
  import { computed, ref } from 'vue'
  import { NButton, NEmpty, NTag } from 'naive-ui'
  import { personName } from '@/performance/engine'
  import type { DemoState } from '@/performance/types'
  const props = defineProps<{ state: DemoState }>()
  const limit = ref(30)
  const rows = computed(() => [...(props.state.configChanges || [])].reverse().slice(0, limit.value))
</script>
<template>
  <div class="pm-panel-heading">
    <div>
      <h2>配置发布记录</h2>
      <span class="pm-secondary">每次成功发布保存操作者、版本及前后参数；随本地备份保留</span>
    </div>
  </div>
  <NEmpty v-if="!rows.length" size="small" description="尚无发布记录，修改配置后会记录在这里" />
  <article v-for="item in rows" :key="item.id" class="pm-config-change">
    <div class="spread">
      <strong>{{ item.label }}</strong>
      <NTag size="small" :bordered="false">V{{ item.version }}</NTag>
    </div>
    <p class="pm-secondary">
      {{ { catalog: '积分目录', template: '周期模板', rules: '提醒与超时' }[item.section] }} · {{ personName(state, item.by) }} · {{ item.at }}
    </p>
    <details>
      <summary>查看前后参数</summary>
      <div class="pm-form-grid">
        <div>
          <span class="pm-secondary">发布前</span>
          <pre>{{ item.before }}</pre>
        </div>
        <div>
          <span class="pm-secondary">发布后</span>
          <pre>{{ item.after }}</pre>
        </div>
      </div>
    </details>
  </article>
  <NButton v-if="rows.length < (state.configChanges?.length || 0)" secondary block @click="limit += 30">加载更多发布记录</NButton>
</template>
