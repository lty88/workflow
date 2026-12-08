<script setup lang="tsx">
  import { computed, defineAsyncComponent, ref, watch } from 'vue'
  import { NAlert, NButton, NDescriptions, NDescriptionsItem, NDrawer, NDrawerContent, NEmpty, NTabPane, NTabs, NTag, NTimeline, NTimelineItem } from 'naive-ui'
  import type { BusinessGraphModel } from '@/components/graph/types'
  import { actionsFor, dateKey, isOverdue, personName } from '@/performance/engine'
  import { visibleWorkHistory } from '@/performance/activity'
  import { canReadEvaluation } from '@/performance/collaboration'
  import { operationalPeriod } from '@/performance/period'
  import RemedyPanel from './RemedyPanel.vue'
  import { taskPolicy, policyFactor } from '@/performance/policy'
  import WorkResponsibility from './WorkResponsibility.vue'
  import WorkAssignmentPanel from './WorkAssignmentPanel.vue'
  import { kindLabels, statusLabels } from '@/performance/seed'
  import type { DemoState, Person, WorkItem } from '@/performance/types'
  const props = defineProps<{ show: boolean; task: WorkItem | null; actor: Person; state: DemoState }>()
  const emit = defineEmits<{
    'update:show': [show: boolean]
    open: [id: string]
    action: [action: string, label: string]
    run: [command: import('@/performance/types').DemoCommand]
  }>()
  const workingPeriod = computed(() => operationalPeriod(props.state))
  const tab = ref('overview')
  const BusinessGraph = defineAsyncComponent(
    /**
     * 延迟载入现有G6组件，减少工作列表首屏开销。
     * @returns 图组件模块
     */ () => import('@/components/graph/BusinessGraph.vue')
  )
  const dimensions = computed(() => (props.task ? taskPolicy(props.task).dimensions.map((d) => d.name) : []))
  const appliedCatalog = computed(() => props.task?.catalogSnapshot || props.state.catalogs.find((item) => item.id === props.task?.catalogId))
  const projectName = computed(() => props.state.projects?.find((p) => p.id === props.task?.projectId)?.name || '未关联项目组')
  const evaluationVisible = computed(() => !!props.task && canReadEvaluation(props.state, props.actor, props.task))
  const historyItems = computed(() => (props.task ? visibleWorkHistory(props.state, props.actor, props.task) : []))
  const actions = computed(() => (props.task ? actionsFor(props.state, props.actor, props.task).filter((a) => a.value !== 'dispatch') : []))
  const ledger = computed(() =>
    props.state.ledger.filter(
      (e) =>
        e.taskId === props.task?.id &&
        (e.userId === props.actor.id ||
          ['hr', 'gm'].includes(props.actor.role) ||
          props.actor.scope.includes(props.state.people.find((p) => p.id === e.userId)?.department || ''))
    )
  )
  const graph = computed<BusinessGraphModel>(() => {
    const task = props.task
    if (!task) return { data: { nodes: [], edges: [] } }
    const steps =
      task.kind === 'routine'
        ? ['生成待办', '执行记录', '完成留档']
        : task.kind === 'collaboration'
          ? ['需求发起', '提供方接收', '执行与验收', '双方评价', '赋分与反评']
          : ['发布与承接', '执行记录', '成果验收', '评价赋分']
    const current =
      task.status === 'done'
        ? steps.length
        : ['pending', 'open', 'withdrawn', 'cancelled'].includes(task.status)
          ? 0
          : task.status === 'active'
            ? 1
            : task.status === 'submitted'
              ? 2
              : steps.length - 1
    return {
      data: {
        nodes: steps.map((label, index) => ({
          id: `pm-${index}`,
          data: {
            label,
            summary: index < current ? '已推进' : index === current ? '当前阶段' : '待推进',
            kind: 'runtime',
            businessId: task.id,
            tone: index < current ? 'success' : 'normal',
          },
          style: {
            labelText: `${label}\n${index < current ? '已推进' : index === current ? '当前阶段' : '待推进'}`,
            fill: index < current ? '#eaf7f2' : index === current ? '#edf3ff' : '#ffffff',
            stroke: index === current ? '#235de9' : '#d9e1ef',
            labelFill: '#24324a',
          },
        })),
        edges: steps.slice(1).map((_, index) => ({ id: `pm-edge-${index}`, source: `pm-${index}`, target: `pm-${index + 1}` })),
      },
    }
  })
  /** 切换事项后恢复基本资料页，避免旧图形或材料保持可见。 */
  function resetTab(): void {
    tab.value = 'overview'
  }
  watch(() => props.task?.id, resetTab)
</script>
<template>
  <NDrawer :show="show" width="min(780px, 100vw)" :auto-focus="false" @update:show="emit('update:show', $event)">
    <NDrawerContent :title="task?.title || '工作详情'" closable>
      <template v-if="task">
        <div class="pm-detail-tags">
          <NTag :bordered="false">{{ task.id }}</NTag>
          <NTag type="info" :bordered="false">{{ kindLabels[task.kind] }}</NTag>
          <NTag :type="isOverdue(state, task) ? 'error' : task.status === 'done' ? 'success' : 'warning'" :bordered="false">
            {{ isOverdue(state, task) ? '已逾期' : statusLabels[task.status] }}
          </NTag>
        </div>
        <NAlert
          v-if="workingPeriod.status !== 'open' && !actions.some((a) => ['extend', 'extension-approve', 'extension-reject'].includes(a.value))"
          type="warning"
          :bordered="false"
          class="mb"
        >
          {{ workingPeriod.status === 'sealed' ? '当前周期已封账，资料只读。' : '当前周期核对中，处理业务前请由 HR 重开周期。' }}
        </NAlert>
        <NAlert v-if="task.deletion" type="warning" :bordered="false" class="mb">
          已移入回收站：{{ personName(state, task.deletion.by) }} · {{ dateKey(task.deletion.at) }}；原因：{{ task.deletion.reason }}
        </NAlert>
        <NAlert v-else-if="task.status === 'withdrawn'" type="info" :bordered="false" class="mb">
          工作已撤回，停止待办和超时计算；可重新发布或移入回收站。
        </NAlert>
        <WorkResponsibility :task="task" :state="state" :actor="actor" @run="emit('run', $event)" />
        <WorkAssignmentPanel :task="task" :state="state" :actor="actor" @open="emit('open', $event)" @run="emit('run', $event)" />
        <NTabs v-model:value="tab" type="line" animated>
          <NTabPane v-if="evaluationVisible && task.remedies?.length" name="remedy-history" tab="历史补救">
            <RemedyPanel history-only :state="state" :actor="actor" :task="task" @run="emit('run', $event)" />
          </NTabPane>
          <NTabPane name="overview" tab="基本信息">
            <NDescriptions :column="2" bordered label-placement="top">
              <NDescriptionsItem label="负责人">{{ personName(state, task.owner) }}</NDescriptionsItem>
              <NDescriptionsItem v-if="task.kind === 'self'" label="申报审批方式">
                {{ task.approvalRequired === false ? '免领导审批，直接记录及完成' : '需领导确认（含旧版工作）' }}
              </NDescriptionsItem>
              <NDescriptionsItem label="发起人">{{ personName(state, task.creator) }}</NDescriptionsItem>
              <NDescriptionsItem label="归属部门">{{ task.department }}</NDescriptionsItem>
              <NDescriptionsItem label="项目组 / 可见范围">
                {{ projectName }} / {{ task.visibility === 'project' ? '项目组成员' : task.visibility === 'department' ? '归属部门' : '责任人与协同成员' }}
              </NDescriptionsItem>
              <NDescriptionsItem label="直接上级 / 验收人">{{ personName(state, task.reviewer) }}</NDescriptionsItem>
              <NDescriptionsItem label="原截止日期">{{ dateKey(task.originalDue) }}</NDescriptionsItem>
              <NDescriptionsItem label="当前截止日期">{{ dateKey(task.due) }}</NDescriptionsItem>
              <NDescriptionsItem label="目录口径">
                {{ appliedCatalog?.name }} · V{{ appliedCatalog?.version || 1 }} · 调整区间 {{ appliedCatalog?.min }} 至 {{ appliedCatalog?.max }}
              </NDescriptionsItem>
              <NDescriptionsItem label="工作量预算">{{ task.points }} W（与百分制分开）</NDescriptionsItem>
              <NDescriptionsItem label="进度 / 规则版本">{{ task.progress }}% / V{{ task.ruleVersion }}</NDescriptionsItem>
            </NDescriptions>
            <p class="pm-note">
              未开工且未计分的待确认自发工作可撤回或删除，延期记录不影响；成果验收前可由执行人撤回提交；已开展工作由发起人或验收主管取消。已撤回/已取消且无积分记录才可移入回收站，恢复不会自动重新发布。
            </p>
            <h3 class="pm-detail-heading">工作内容与价值</h3>
            <p class="pm-prewrap">{{ task.description }}</p>
            <h3 class="pm-detail-heading">验收标准</h3>
            <p class="pm-prewrap">{{ task.criteria }}</p>
            <NAlert v-if="task.groupId" type="info" :bordered="false">
              多人协作组 {{ task.groupId }}：此事项只记录本成员的交付份额，组内工作量合计为发布预算。
            </NAlert>
            <div v-if="task.extension" class="pm-extension">
              <strong>延期申请 · {{ { pending: '审批中', approved: '已通过', rejected: '已拒绝', cancelled: '已关闭' }[task.extension.status] }}</strong>
              <p>{{ task.extension.reason }}</p>
              <span>
                申请截止：{{ dateKey(task.extension.due) }}；{{
                  task.extension.status === 'approved'
                    ? '新截止时间已生效。'
                    : task.extension.status === 'pending'
                      ? '待审批。'
                      : task.extension.status === 'cancelled'
                        ? '申请随工作撤回关闭。'
                        : '保留原截止时间。'
                }}
              </span>
            </div>
          </NTabPane>
          <NTabPane name="evidence" tab="成果与过程">
            <NEmpty v-if="!task.submissions.length" description="尚未提交成果，执行进展保存在操作记录中" />
            <article v-for="(submission, index) in task.submissions" :key="`${submission.at}-${index}`" class="pm-evidence">
              <div class="spread">
                <strong>第 {{ index + 1 }} 次成果提交</strong>
                <span class="pm-secondary">{{ personName(state, submission.by) }} · {{ dateKey(submission.at) }}</span>
              </div>
              <p class="pm-prewrap">{{ submission.text }}</p>
              <NTag v-for="file in submission.files" :key="file" :bordered="false" size="small">{{ file }}</NTag>
            </article>
            <p class="pm-note">模拟附件仅保留名称与大小，无文件上传或下载。</p>
          </NTabPane>
          <NTabPane v-if="evaluationVisible" name="evaluation" tab="审批评价">
            <NEmpty v-if="!task.evaluations.length && !task.reverse" description="暂无协同评价，专项赋分依据可在关联积分中查看" />
            <article v-for="entry in task.evaluations" :key="entry.by" class="pm-evidence">
              <strong>{{ entry.side === 'requester' ? '需求方评价' : '分派负责人评价' }} · {{ personName(state, entry.by) }}</strong>
              <p>{{ entry.reason }}</p>
              <div class="pm-evaluation-values">
                <span v-for="(value, index) in entry.values" :key="index">{{ dimensions[index] }} {{ value }}</span>
              </div>
              <p>评价系数 K = {{ policyFactor(entry.values, taskPolicy(task)).toFixed(2) }}</p>
            </article>
            <article v-if="task.reverse" class="pm-evidence">
              <strong>提供方反向评价需求方</strong>
              <p>{{ task.reverse.reason }}</p>
              <NTag :type="task.reverse.scored ? 'success' : 'warning'">{{ task.reverse.scored ? '需求方上级已确认贡献赋分' : '等待需求方上级确认贡献' }}</NTag>
            </article>
          </NTabPane>
          <NTabPane name="ledger" tab="关联积分">
            <article v-for="entry in ledger" :key="entry.id" class="pm-evidence">
              <div class="spread">
                <strong>{{ personName(state, entry.userId) }} · {{ entry.type === 'workload' ? '工作量 W' : '绩效调整 Δ' }}</strong>
                <strong>{{ entry.amount > 0 ? '+' : '' }}{{ entry.amount }}</strong>
              </div>
              <p>{{ entry.reason }}</p>
              <span class="pm-secondary">{{ entry.id }} · {{ personName(state, entry.by) }} · 规则 V{{ entry.ruleVersion }}</span>
            </article>
            <NEmpty v-if="!ledger.length" description="暂无当前身份可见的关联积分" />
          </NTabPane>
          <NTabPane name="history" tab="操作记录">
            <NTimeline>
              <NTimelineItem
                v-for="(item, index) in [...historyItems].reverse()"
                :key="index"
                :title="item.action"
                :time="`${dateKey(item.at)} · ${personName(state, item.by)}`"
              >
                <p class="pm-prewrap">{{ item.detail }}</p>
              </NTimelineItem>
            </NTimeline>
          </NTabPane>
          <NTabPane name="flow" tab="流程图">
            <BusinessGraph v-if="tab === 'flow' && show" :model="graph" :height="420" direction="LR" label="绩效事项处理流程" :node-width="190" />
            <p class="pm-note">复用项目 G6 业务图组件；当前阶段以蓝色突出，办理依据以历史记录为准。</p>
          </NTabPane>
        </NTabs>
      </template>
      <template #footer>
        <div class="pm-drawer-actions">
          <NButton
            v-for="action in actions"
            :key="action.value"
            :type="['cancel', 'return', 'withdraw', 'withdraw-submission', 'delete'].includes(action.value) ? 'default' : 'primary'"
            :secondary="action.value === 'progress' || action.value === 'extend'"
            @click="emit('action', action.value, action.label)"
          >
            {{ action.label }}
          </NButton>
          <span v-if="!actions.length" class="pm-secondary">当前身份暂无可办理动作</span>
        </div>
      </template>
    </NDrawerContent>
  </NDrawer>
</template>
