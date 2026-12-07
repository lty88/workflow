<script setup lang="tsx">
  import { computed, ref, watch } from 'vue'
  import { NAlert, NButton, NDatePicker, NForm, NFormItem, NInput, NInputNumber, NModal } from 'naive-ui'
  import { dimensions } from '@/performance/seed'
  import type { ActionPayload } from '@/performance/types'
  const props = defineProps<{
    show: boolean
    action: string
    label: string
    title: string
    defaultAmount?: number
    due?: string
    research?: boolean
    min?: number
    max?: number
  }>()
  const emit = defineEmits<{ 'update:show': [value: boolean]; submit: [payload: ActionPayload] }>()
  const reason = ref('')
  const amount = ref<number | null>(0)
  const values = ref([100, 100, 100, 100, 100])
  const date = ref<number | null>(null)
  const files = ref<string[]>([])
  const lifecycleHint = computed(
    () =>
      ({
        withdraw: '仅撤回尚未被处理的工作，保留编号和历史，可在截止时间前重新发布。',
        reissue: '按撤回前的阶段重新发布，沿用原截止时间、预算及规则。',
        'withdraw-submission': '退回进行中并保留已提交材料；补充后可再次提交。验收后不再允许撤回成果。',
        cancel: '终止后续执行，不抹除过程及已有超时扣分；取消不是撤回成果或冲正积分。',
        delete: '仅移入回收站；正常列表隐藏，历史仍保留，可恢复。已计分事项不允许删除。',
        restore: '恢复到删除前的已撤回或已取消状态，不自动继续执行。',
      })[props.action as 'withdraw' | 'reissue' | 'withdraw-submission' | 'cancel' | 'delete' | 'restore'] || ''
  )
  const evaluated = computed(() => ['score', 'evaluate', 'reverse'].includes(props.action))
  const amountVisible = computed(() => ['score', 'score-reverse', 'resolve', 'progress'].includes(props.action))
  /** 按当前操作初始化独立输入，避免角色切换继承上一人的材料。 */
  function initialize(): void {
    if (!props.show) return
    reason.value = ''
    amount.value = props.defaultAmount || 0
    values.value = [100, 100, 100, 100, 100]
    date.value = new Date(props.due || Date.now()).getTime() + 86_400_000
    files.value = []
  }
  /**
   * 仅记录本地附件名称与大小，不上传或保存文件内容。
   * @param event 文件选择事件
   */
  function pickFiles(event: Event): void {
    const input = event.target as HTMLInputElement
    files.value = Array.from(input.files || []).map((f) => `${f.name}（${Math.ceil(f.size / 1024)}KB，模拟附件）`)
  }
  /** 将当前操作输入交给父容器执行状态事务。 */
  function submit(): void {
    emit('submit', {
      type: props.action,
      reason: reason.value,
      amount: amount.value ?? NaN,
      due: date.value ? new Date(date.value).toISOString() : '',
      values: [...values.value],
      files: [...files.value],
    })
  }
  watch(() => props.show, initialize)
</script>
<template>
  <NModal :show="show" preset="card" :title="label" class="pm-modal" :style="{ width: '600px' }" @update:show="emit('update:show', $event)">
    <p class="pm-action-subject">{{ title }}</p>
    <NAlert v-if="evaluated" type="info" :bordered="false" class="mb">
      演示量表：五维80—120分、等权平均后除以100得到K；跨部门执行评价取双方K平均。正式规则待HR审定。
    </NAlert>
    <NAlert v-if="lifecycleHint" type="warning" :bordered="false" class="mb">{{ lifecycleHint }}</NAlert>
    <NForm label-placement="top">
      <NFormItem
        v-if="amountVisible"
        :label="
          action === 'progress'
            ? '当前完成进度（0—99）'
            : action === 'resolve'
              ? '复核后的分值（与原值相同表示维持）'
              : research && action === 'score'
                ? '工作量按发布预算入账，百分制由K折算'
                : `本次加减分（${min ?? -5}至${max ?? 20}）`
        "
      >
        <NInputNumber
          v-if="!research || action !== 'score'"
          v-model:value="amount"
          :min="action === 'progress' ? 0 : (min ?? -5)"
          :max="action === 'progress' ? 99 : (max ?? 20)"
        />
        <span v-else class="pm-secondary">本次仅确认评价系数，不手填百分制分数。</span>
      </NFormItem>
      <div v-if="evaluated" class="pm-rating-grid">
        <NFormItem v-for="(dimension, index) in dimensions" :key="dimension" :label="dimension">
          <NInputNumber v-model:value="values[index]" :min="80" :max="120" :step="5" />
        </NFormItem>
      </div>
      <NFormItem v-if="action === 'extend'" label="申请的新截止时间"><NDatePicker v-model:value="date" type="datetime" /></NFormItem>
      <NFormItem
        :label="
          action === 'submit'
            ? '成果说明（必填）'
            : action === 'progress'
              ? '进展记录（必填）'
              : action === 'comment'
                ? '讨论内容（必填）'
                : '原因 / 评价依据（必填）'
        "
      >
        <NInput v-model:value="reason" type="textarea" :rows="4" maxlength="5000" show-count placeholder="请填写具体事实、成果或调整理由" />
      </NFormItem>
      <NFormItem v-if="action === 'submit'" label="佐证材料（仅记录文件信息）">
        <div>
          <input type="file" multiple aria-label="选择模拟佐证文件" @change="pickFiles" />
          <p class="pm-note">{{ files.join('、') || '文件内容不上传，演示中只保存名称与大小。' }}</p>
        </div>
      </NFormItem>
    </NForm>
    <template #footer>
      <div class="pm-dialog-actions">
        <NButton @click="emit('update:show', false)">取消</NButton>
        <NButton type="primary" :disabled="!reason.trim()" @click="submit">确认{{ label }}</NButton>
      </div>
    </template>
  </NModal>
</template>
