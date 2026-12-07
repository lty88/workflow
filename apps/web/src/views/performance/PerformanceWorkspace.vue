<script setup lang="tsx">
  import { computed, ref, watch } from 'vue'
  import { NAlert, NBadge, NButton, NEmpty, NModal, NSelect, NTag, NRadioGroup, NRadioButton, useDialog, useMessage } from 'naive-ui'
  import { usePerformanceDemo } from '@/stores/performance-demo'
  import { actionsFor, canViewWork, dateKey, metricFor, personName } from '@/performance/engine'
  import { operationalPeriod } from '@/performance/period'
  import { taskPolicy } from '@/performance/policy'
  import { personalWork } from '@/performance/work-list'
  import { roleLabels } from '@/performance/seed'
  import { CLEAN_BACKUP_KEY } from '@/performance/storage'
  import type { ActionPayload, DemoCommand, PageKey, TaskDraft, WorkRelationship } from '@/performance/types'
  import PerformanceIcon from '@/components/performance/PerformanceIcon.vue'
  import PerformanceDashboard from '@/components/performance/PerformanceDashboard.vue'
  import WorkList from '@/components/performance/WorkList.vue'
  import WorkDrawer from '@/components/performance/WorkDrawer.vue'
  import TaskEditor from '@/components/performance/TaskEditor.vue'
  import ActionDialog from '@/components/performance/ActionDialog.vue'
  import LedgerPanel from '@/components/performance/LedgerPanel.vue'
  import InsightsPanel from '@/components/performance/InsightsPanel.vue'
  import SettlementPanel from '@/components/performance/SettlementPanel.vue'
  import SettingsPanel from '@/components/performance/SettingsPanel.vue'
  import ProjectGroupManager from '@/components/performance/ProjectGroupManager.vue'
  import About from '@/components/performance/About.vue'
  import OrganizationPanel from '@/components/performance/OrganizationPanel.vue'
  const demo = usePerformanceDemo()
  const message = useMessage()
  const dialog = useDialog()
  const workingPeriod = computed(() => operationalPeriod(demo.state))
  const page = ref<PageKey>('dashboard')
  const relationship = ref<WorkRelationship>('all')
  const drawer = ref(false)
  const editor = ref(false)
  const tools = ref(false)
  const guide = ref(false)
  const mobileNav = ref(false)
  const selectedId = ref('')
  const action = ref('')
  const label = ref('')
  const actionShow = ref(false)
  const entryId = ref('')
  const appealId = ref('')
  const importInput = ref<HTMLInputElement | null>(null)
  const menus: { key: PageKey; label: string; caption: string; group: string; roles?: string[] }[] = [
    { key: 'dashboard', label: '工作台', caption: '工作有序，成长有据', group: '工作空间' },
    { key: 'work', label: '我的工作', caption: '一处记录，完整沉淀每项工作', group: '工作空间' },
    { key: 'projects', label: '项目组', caption: '按项目协作，查看成员与授权工作', group: '工作空间' },
    { key: 'recycle', label: '回收站', caption: '删除可恢复，工作过程仍可追溯', group: '工作空间' },
    { key: 'hall', label: '任务大厅', caption: '发现授权范围内可承接的工作', group: '工作空间' },
    { key: 'collaboration', label: '协同中心', caption: '需求、承接、交付与评价全程在线', group: '工作空间' },
    { key: 'reviews', label: '审批与评价', caption: '每一次评价，都基于真实成果', group: '工作空间' },
    { key: 'ledger', label: '积分与考核', caption: '看见每一分背后的工作与贡献', group: '工作空间' },
    { key: 'team', label: '团队任务', caption: '把握团队交付与当前风险', group: '管理与洞察', roles: ['manager', 'leader', 'gm', 'hr'] },
    { key: 'insights', label: '绩效洞察', caption: '按相同口径，理解工作成果', group: '管理与洞察', roles: ['manager', 'leader', 'gm', 'hr'] },
    { key: 'settlement', label: '周期结算', caption: '核对、确认、审定与版本归档', group: '管理与洞察', roles: ['hr'] },
    { key: 'settings', label: '绩效配置', caption: '让制度通过清晰规则落地', group: '管理与洞察', roles: ['hr'] },
    { key: 'organization', label: '组织架构', caption: '部门、汇报关系与分部门测试账号', group: '工作空间' },
    { key: 'about', label: '关于', caption: '所有权限账号都有', group: '关于' },
  ]
  const navigation = computed(() => menus.filter((m) => !m.roles || m.roles.includes(demo.actor.role)))
  const navigationGroups = computed(() => [...new Set(navigation.value.map((menu) => menu.group))])
  const current = computed(() => navigation.value.find((m) => m.key === page.value) || navigation.value[0]!)
  const actorOptions = computed(() =>
    [...new Set(demo.state.people.filter((p) => p.active).map((p) => p.department))].map((department) => ({
      type: 'group' as const,
      label: department,
      key: department,
      children: demo.state.people.filter((p) => p.active && p.department === department).map((p) => ({ label: p.name, value: p.id })),
    }))
  )
  const selected = computed(() => demo.state.tasks.filter((t) => canViewWork(demo.state, demo.actor, t)).find((t) => t.id === selectedId.value) || null)
  const work = computed(() => personalWork(demo.state, demo.actor, relationship.value))
  const recycled = computed(() => demo.state.tasks.filter((t) => t.deletion && canViewWork(demo.state, demo.actor, t)))
  const hall = computed(() => demo.tasks.filter((t) => t.status === 'open' && t.department === demo.actor.department))
  const collaboration = computed(() => demo.tasks.filter((t) => t.kind === 'collaboration'))
  const reviewTasks = computed(() =>
    demo.tasks.filter(
      (t) =>
        t.remedies?.some((r) => r.status === 'pending' && r.approver === demo.actor.id) ||
        (!(t.kind === 'self' && t.approvalRequired === false && t.status === 'done') &&
          actionsFor(demo.state, demo.actor, t).some(
            (a) =>
              !['progress', 'submit', 'extend', 'cancel', 'claim', 'withdraw', 'reissue', 'withdraw-submission', 'delete', 'restore', 'comment'].includes(
                a.value
              )
          ))
    )
  )
  const appeals = computed(() =>
    demo.state.appeals.filter(
      (a) =>
        a.status === 'open' &&
        ['hr', 'gm'].includes(demo.actor.role) &&
        a.userId !== demo.actorId &&
        demo.state.ledger.find((e) => e.id === a.entryId)?.by !== demo.actorId
    )
  )
  const personalNotices = computed(() => demo.state.notices.filter((n) => n.userId === demo.actorId).length)
  const targetEntry = computed(() => demo.state.ledger.find((e) => e.id === entryId.value))
  const defaultAmount = computed(() =>
    action.value === 'resolve' ? targetEntry.value?.amount || 0 : action.value === 'progress' ? selected.value?.progress || 0 : 0
  )
  const research = computed(() => !!selected.value && demo.state.people.find((p) => p.id === selected.value?.owner)?.track === 'research')
  const catalog = computed(() => selected.value?.catalogSnapshot || demo.state.catalogs.find((c) => c.id === selected.value?.catalogId))
  const contextTitle = computed(() =>
    ['appeal', 'resolve'].includes(action.value) ? `${targetEntry.value?.id} · ${targetEntry.value?.reason}` : selected.value?.title || ''
  )
  /**
   * 执行事务并给出可见结果，校验失败时保留原数据。
   * @param command 已绑定的业务命令
   * @returns 是否成功
   */
  function run(command: DemoCommand): boolean {
    try {
      demo.run(command)
      message.success('操作已完成，记录已更新')
      return true
    } catch (error) {
      message.error(error instanceof Error ? error.message : '操作失败，请重试')
      return false
    }
  }
  /**
   * 执行项目或绩效配置发布命令，成功后通知子组件关闭表单。
   * @param command 已校验输入的配置命令
   * @param onSuccess 保存成功的界面回调
   */
  function runConfirmed(command: DemoCommand, onSuccess: () => void): void {
    if (run(command)) onSuccess()
  }
  /**
   * 选择菜单并检查当前模拟角色权限。
   * @param key 页面标识
   */
  function navigate(key: PageKey): void {
    if (!navigation.value.some((m) => m.key === key)) {
      message.warning('当前身份无此页面权限')
      return
    }
    page.value = key
    mobileNav.value = false
  }
  /**
   * 打开当前身份有权查看的事项。
   * @param id 工作标识
   */
  function openTask(id: string): void {
    const task = demo.state.tasks.find((t) => t.id === id)
    if (!task || !canViewWork(demo.state, demo.actor, task)) {
      message.warning('当前身份无权查看该事项')
      return
    }
    selectedId.value = id
    drawer.value = true
  }
  /**
   * 身份切换时关闭旧材料与操作弹窗，并回到有权访问的入口。
   * @param id 新模拟成员标识
   */
  function switchActor(id: string): void {
    demo.switchActor(id)
    drawer.value = false
    editor.value = false
    actionShow.value = false
    selectedId.value = ''
    relationship.value = 'all'
    page.value = 'dashboard'
  }
  /**
   * 发布新工作并保存本地，成功后展示我发起的列表，避免指派给他人的工作被隐藏。
   * @param draft 工作表单
   */
  function createWork(draft: TaskDraft): void {
    if (!run({ type: 'create', draft })) return
    editor.value = false
    try {
      localStorage.removeItem(`workflow:performance-draft:${demo.actorId}`)
    } catch {
      /* 草稿无法清理时不影响已发布事项。 */
    }
    relationship.value = 'created'
    page.value = 'work'
    const task = demo.state.tasks.at(-1)
    if (task) openTask(task.id)
  }
  /**
   * 打开事项操作输入；领取和验收等确认类操作也保留确认说明。
   * @param value 动作码
   * @param text 动作名称
   */
  function selectAction(value: string, text: string): void {
    action.value = value
    label.value = text
    actionShow.value = true
  }
  /**
   * 从列表或看板绑定目标工作，权限通过后直接打开原有原因确认表单。
   * @param id 工作标识
   * @param value 所选动作码
   * @param text 按钮动作名称
   */
  function selectWorkAction(id: string, value: string, text: string): void {
    const task = demo.state.tasks.find((item) => item.id === id)
    if (!task || !actionsFor(demo.state, demo.actor, task).some((item) => item.value === value)) {
      message.warning('当前工作状态或权限已变化，请刷新操作列表')
      return
    }
    selectedId.value = id
    selectAction(value, text)
  }
  /**
   * 绑定本人账本条目并打开申诉输入。
   * @param id 积分条目标识
   */
  function appeal(id: string): void {
    entryId.value = id
    selectAction('appeal', '提交申诉')
  }
  /**
   * 绑定待处理申诉及原明细，供独立复核人裁决。
   * @param id 申诉标识
   */
  function resolveAppeal(id: string): void {
    const item = demo.state.appeals.find((a) => a.id === id)
    if (!item) return
    appealId.value = id
    entryId.value = item.entryId
    selectAction('resolve', '复核申诉')
  }
  /**
   * 将办理、撤回、删除及恢复的原因转换为业务命令，权限与状态由领域逻辑再次校验。
   * @param input 弹窗输入
   */
  function applyAction(input: ActionPayload): void {
    const id = selectedId.value
    let command: DemoCommand
    switch (input.type) {
      case 'submit':
        command = { type: 'submit', id, text: input.reason, files: input.files }
        break
      case 'progress':
        command = { type: 'progress', id, progress: input.amount, text: input.reason }
        break
      case 'extend':
        command = { type: 'extend', id, due: input.due, reason: input.reason }
        break
      case 'extension-approve':
      case 'extension-reject':
        command = { type: 'decide-extension', id, approve: input.type === 'extension-approve', reason: input.reason }
        break
      case 'claim':
      case 'receive':
      case 'approve-self':
      case 'cancel':
      case 'accept':
        command = { type: input.type, id, reason: input.reason }
        break
      case 'return':
      case 'withdraw':
      case 'reissue':
      case 'withdraw-submission':
      case 'delete':
      case 'restore':
      case 'comment':
        command = { type: input.type, id, reason: input.reason }
        break
      case 'evaluate':
      case 'reverse':
        command = { type: input.type, id, values: input.values, reason: input.reason }
        break
      case 'score':
        command = { type: 'score', id, amount: input.amount, values: input.values, reason: input.reason }
        break
      case 'score-reverse':
        command = { type: 'score-reverse', id, amount: input.amount, reason: input.reason }
        break
      case 'appeal':
        command = { type: 'appeal', entryId: entryId.value, reason: input.reason }
        break
      case 'resolve':
        command = { type: 'resolve', appealId: appealId.value, amount: input.amount, reason: input.reason }
        break
      default:
        message.error('未识别的操作')
        return
    }
    if (run(command)) actionShow.value = false
  }
  /**
   * 将文本保存为本地下载文件，并释放临时资源。
   * @param text 文件正文
   * @param filename 下载文件名
   * @param type 文件MIME类型
   */
  function download(text: string, filename: string, type: string): void {
    const url = URL.createObjectURL(new Blob([text], { type }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.click()
    setTimeout(/** 释放临时下载资源。 */ () => URL.revokeObjectURL(url), 1000)
  }
  /** 导出全角色演示备份，只有HR在演示工具中看到入口。 */
  function exportBackup(): void {
    download(demo.exportBackup(), '绩效管理-Demo备份.json', 'application/json;charset=utf-8')
  }
  /** 导出当前授权员工的分类结果，防止CSV公式注入。 */
  function exportResults(): void {
    const rows = [['周期', '规则版本', '姓名', '部门', 'W工作量', 'K系数', '绩效调整', 'S百分制', 'I折算工作量', '计算依据']]
    for (const person of demo.state.people.filter((p) => p.active && p.role === 'employee' && demo.peopleIds.includes(p.id))) {
      const m = metricFor(demo.state, person.id)
      rows.push([
        demo.state.period.month,
        String(demo.state.rules.version),
        m.name,
        m.department,
        m.workload.toFixed(2),
        m.factor?.toFixed(2) || '',
        String(m.adjustment),
        m.score?.toFixed(2) || '待核定',
        (m.weightedWorkload ?? m.workload).toFixed(2),
        m.explanation || '旧规则',
      ])
    }
    const content = rows
      .map((row) =>
        row
          .map(
            /**
             * 转义单元格并阻止电子表格公式执行。
             * @param cell 单元格内容
             * @returns CSV字段
             */ (cell) => `"${(/^[=+\-@]/.test(cell) ? "'" + cell : cell).replaceAll('"', '""')}"`
          )
          .join(',')
      )
      .join('\r\n')
    download('\ufeff' + content, `绩效预览-${demo.state.period.month}.csv`, 'text/csv;charset=utf-8')
  }
  /**
   * 读取用户选择的备份文件，二次确认后原子导入并更新显示。
   * @param event 文件选择事件
   */
  async function importFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    if (file.size > 5_000_000) {
      message.error('备份文件须小于5MB')
      input.value = ''
      return
    }
    try {
      const json = await file.text()
      dialog.warning({
        title: '替换当前演示数据？',
        content: '此操作只替换绩效Demo命名空间。建议先导出当前备份。',
        positiveText: '确认导入',
        negativeText: '取消',
        onPositiveClick: /** 校验备份并替换演示状态，出错时保留原数据。 */ () => {
          try {
            demo.importBackup(json)
            drawer.value = false
            actionShow.value = false
            message.success('备份已恢复')
          } catch (error) {
            message.error(error instanceof Error ? error.message : '备份格式错误')
            return false
          }
        },
      })
    } catch {
      message.error('文件读取失败，请重新选择')
    } finally {
      input.value = ''
    }
  }
  /** 导出本轮首次清空前的工作备份，可通过已有导入入口恢复，文件仅保存在本机。 */
  function exportBeforeClean(): void {
    const backup = localStorage.getItem(CLEAN_BACKUP_KEY)
    if (!backup) {
      message.info('没有清空前备份')
      return
    }
    download(backup, '绩效清空前备份.json', 'application/json')
  }
  /** 确认后进入空白绩效测试环境，不恢复样例或影响活动系统。 */
  function resetDemo(): void {
    dialog.warning({
      title: '清空绩效工作记录？',
      content: '清空绩效工作及关联记录，保留部门、账号和配置，不重新生成样例。活动系统数据不受影响。',
      positiveText: '确认清空',
      negativeText: '取消',
      onPositiveClick: /** 恢复种子状态并关闭旧事项。 */ () => {
        demo.reset()
        drawer.value = false
        actionShow.value = false
        page.value = 'dashboard'
        message.success('已清空工作记录，可从头测试')
      },
    })
  }
  /**
   * 封账或重开前二次确认，保留旧版本快照。
   * @param command 周期动作
   */
  function settlementCommand(command: DemoCommand): void {
    if (command.type === 'seal' || command.type === 'reopen')
      dialog.warning({
        title: command.type === 'seal' ? '确认封账当前周期？' : '确认授权重开周期？',
        content: '操作会保留已有快照并记录当前模拟操作者，重开后需重新核对。',
        positiveText: '确认',
        negativeText: '取消',
        onPositiveClick:
          /**
           * 执行已确认的周期动作。
           * @returns 是否完成
           */ () => run(command),
      })
    else run(command)
  }
  /** 当前身份变化后关闭潜在的旧操作状态。 */
  function closeTransient(): void {
    mobileNav.value = false
  }
  watch(() => demo.actorId, closeTransient)
</script>
<template>
  <div class="pm-app">
    <aside :class="['pm-sidebar', { 'mobile-open': mobileNav }]">
      <a class="pm-brand" href="/performance-demo.html">
        <span class="pm-brand-mark">绩</span>
        <span>
          WorkFlow
          <small>绩效管理平台</small>
        </span>
      </a>
      <div class="pm-company">
        <span class="pm-company-icon">企</span>
        <div>
          <strong>公司工作空间</strong>
          <span>工作记录与绩效管理</span>
        </div>
      </div>
      <nav aria-label="绩效管理导航">
        <template v-for="group in navigationGroups" :key="group">
          <div v-if="navigation.some((m) => m.group === group)" class="pm-nav-group">{{ group }}</div>
          <button
            v-for="menu in navigation.filter((m) => m.group === group)"
            :key="menu.key"
            :class="['pm-nav-item', { active: page === menu.key }]"
            :aria-current="page === menu.key ? 'page' : undefined"
            @click="navigate(menu.key)"
          >
            <PerformanceIcon :name="menu.key" />
            <span>{{ menu.label }}</span>
            <NBadge v-if="menu.key === 'reviews' && reviewTasks.length + appeals.length" :value="reviewTasks.length + appeals.length" color="#eb8754" />
          </button>
        </template>
      </nav>
      <div class="pm-sidebar-bottom">
        <div class="pm-demo-badge">
          <span />
          纯前端演示
        </div>
        <p>
          虚构数据 · 浏览器本地保存
          <br />
          规则待 HR 最终审定
        </p>
        <NButton text class="pm-help-button" @click="guide = true">演示操作指南</NButton>
      </div>
    </aside>
    <button v-if="mobileNav" class="pm-mobile-mask" aria-label="关闭导航" @click="mobileNav = false" />
    <div class="pm-content">
      <header class="pm-topbar">
        <div class="gap">
          <NButton class="pm-mobile-toggle" quaternary aria-label="打开导航" @click="mobileNav = !mobileNav">☰</NButton>
          <span>
            绩效管理
            <span class="pm-breadcrumb">/ {{ current.label }}</span>
          </span>
        </div>
        <div class="pm-topbar-right">
          <span class="pm-clock">
            <PerformanceIcon name="clock" :size="16" />
            {{ dateKey(demo.state.clock) }}
          </span>
          <NButton quaternary circle aria-label="查看提醒" @click="page = 'dashboard'">
            <NBadge :value="personalNotices" :show-zero="false"><PerformanceIcon name="bell" /></NBadge>
          </NButton>
          <span class="pm-avatar">{{ demo.actor.name.slice(0, 1) }}</span>
          <NSelect filterable :value="demo.actorId" :options="actorOptions" style="width: 260px" aria-label="切换模拟身份" @update:value="switchActor" />
        </div>
      </header>
      <main class="pm-main">
        <NAlert v-if="demo.notice" type="info" :bordered="false" class="mb">{{ demo.notice }}</NAlert>
        <NAlert v-if="demo.warning" type="warning" :bordered="false" class="mb">{{ demo.warning }}</NAlert>
        <div class="pm-page-heading">
          <div>
            <div class="pm-eyebrow dark">PERFORMANCE MANAGEMENT</div>
            <h1>{{ current.label }}</h1>
            <p>{{ current.caption }}</p>
          </div>
          <div class="gap">
            <NTag :bordered="false" type="info">{{ roleLabels[demo.actor.role] }}</NTag>
            <NButton v-if="demo.actor.role === 'hr'" @click="tools = true">演示工具</NButton>
            <NButton v-if="workingPeriod.status === 'open'" type="primary" @click="editor = true">
              <template #icon><PerformanceIcon name="plus" /></template>
              发起工作
            </NButton>
          </div>
        </div>
        <PerformanceDashboard
          v-if="page === 'dashboard'"
          :state="demo.state"
          :actor="demo.actor"
          :tasks="demo.tasks"
          @open="openTask"
          @navigate="navigate"
          @create="editor = true"
        />
        <About v-else-if="page === 'about'" />
        <OrganizationPanel
          v-else-if="page === 'organization'"
          :key="demo.actorId"
          :state="demo.state"
          :actor="demo.actor"
          @switch="switchActor"
          @team="navigate('team')"
        />
        <ProjectGroupManager
          v-else-if="page === 'projects'"
          :state="demo.state"
          :actor="demo.actor"
          @run="runConfirmed"
          @open="openTask"
          @action="selectWorkAction"
        />
        <template v-else-if="page === 'work'">
          <div class="pm-work-list-toolbar">
            <NRadioGroup v-model:value="relationship" aria-label="工作关系筛选">
              <NRadioButton value="all">全部相关工作</NRadioButton>
              <NRadioButton value="assigned">我负责的</NRadioButton>
              <NRadioButton value="created">我发起的</NRadioButton>
              <NRadioButton value="participating">我参与的</NRadioButton>
            </NRadioGroup>
          </div>
          <WorkList
            :state="demo.state"
            :actor="demo.actor"
            :tasks="work"
            :title="
              relationship === 'created'
                ? '我发起的工作'
                : relationship === 'assigned'
                  ? '我负责的工作'
                  : relationship === 'participating'
                    ? '我参与的工作'
                    : '我负责和发起的工作'
            "
            @open="openTask"
            @action="selectWorkAction"
          />
        </template>
        <template v-else-if="page === 'recycle'">
          <NAlert type="info" :bordered="false" class="mb">
            这里只做可恢复删除，不清空历史。打开记录查看删除原因；有权限的发起人、验收人或HR可恢复。恢复后仍是已撤回或已取消，不自动重新发布。
          </NAlert>
          <WorkList :state="demo.state" :actor="demo.actor" :tasks="recycled" title="已移入回收站的工作" @open="openTask" @action="selectWorkAction" />
        </template>
        <WorkList
          v-else-if="page === 'hall'"
          :state="demo.state"
          :actor="demo.actor"
          :tasks="hall"
          hall
          title="可领取的工作"
          @open="openTask"
          @action="selectWorkAction"
        />
        <WorkList
          v-else-if="page === 'team'"
          :state="demo.state"
          :actor="demo.actor"
          :tasks="demo.tasks"
          title="团队工作与参与协同"
          @open="openTask"
          @action="selectWorkAction"
        />
        <WorkList
          v-else-if="page === 'collaboration'"
          :state="demo.state"
          :actor="demo.actor"
          :tasks="collaboration"
          title="跨部门协同事项"
          @open="openTask"
          @action="selectWorkAction"
        />
        <template v-else-if="page === 'reviews'">
          <WorkList :state="demo.state" :actor="demo.actor" :tasks="reviewTasks" title="待我审批与评价" @open="openTask" @action="selectWorkAction" />
          <section v-if="['hr', 'gm'].includes(demo.actor.role)" class="pm-panel">
            <div class="pm-panel-heading">
              <h2>待复核申诉</h2>
              <NTag :bordered="false">{{ appeals.length }} 项</NTag>
            </div>
            <article v-for="item in appeals" :key="item.id" class="pm-risk-row">
              <div>
                <strong>{{ personName(demo.state, item.userId) }} · {{ item.id }}</strong>
                <p>{{ item.reason }}</p>
              </div>
              <NButton secondary type="primary" @click="resolveAppeal(item.id)">查看并复核</NButton>
            </article>
            <NEmpty v-if="!appeals.length" description="当前暂无符合独立复核资格的申诉" />
          </section>
        </template>
        <LedgerPanel
          v-else-if="page === 'ledger'"
          :state="demo.state"
          :actor="demo.actor"
          @open="openTask"
          @appeal="appeal"
          @confirm="run({ type: 'confirm' })"
        />
        <InsightsPanel v-else-if="page === 'insights'" :state="demo.state" :actor="demo.actor" :tasks="demo.tasks" @open="openTask" />
        <SettlementPanel v-else-if="page === 'settlement' && demo.actor.role === 'hr'" :state="demo.state" @run="settlementCommand" @export="exportResults" />
        <SettingsPanel v-else-if="page === 'settings' && demo.actor.role === 'hr'" :state="demo.state" @run="runConfirmed" @navigate="navigate" />
        <footer class="pm-footer">
          <span>WorkFlow · 让工作有记录，让评价有依据</span>
          <span>本地演示 V0.5 · 数据修订 {{ demo.state.revision }}</span>
        </footer>
      </main>
    </div>
    <WorkDrawer v-model:show="drawer" :task="selected" :state="demo.state" :actor="demo.actor" @action="selectAction" @run="run" />
    <TaskEditor v-model:show="editor" :actor="demo.actor" :state="demo.state" @save="createWork" />
    <ActionDialog
      v-model:show="actionShow"
      :action="action"
      :label="label"
      :title="contextTitle"
      :default-amount="defaultAmount"
      :due="selected?.due"
      :research="research"
      :policy="selected ? taskPolicy(selected) : undefined"
      :min="action === 'resolve' && targetEntry?.type === 'workload' ? 0 : (selected?.policySnapshot?.adjustmentMin ?? catalog?.min)"
      :max="action === 'resolve' && targetEntry?.type === 'workload' ? 100 : (selected?.policySnapshot?.adjustmentMax ?? catalog?.max)"
      @submit="applyAction"
    />
    <NModal v-model:show="tools" preset="card" title="演示工具 · HR" class="pm-modal" :style="{ width: '620px' }">
      <template v-if="demo.actor.role === 'hr'">
        <NAlert type="info" :bordered="false" class="mb">仅影响绩效Demo本地数据。演示时钟可跨月推进；网页关闭后不运行后台提醒。</NAlert>
        <div class="pm-tool-actions">
          <NButton @click="run({ type: 'generate' })">生成当期待办 / 检查提醒</NButton>
          <NButton @click="run({ type: 'advance' })">推进演示时钟一天</NButton>
          <NButton @click="exportBackup">导出完整演示备份</NButton>
          <NButton @click="importInput?.click()">导入演示备份</NButton>
          <NButton @click="exportBeforeClean">导出清空前备份</NButton>
          <NButton type="error" secondary @click="resetDemo">清空工作记录</NButton>
        </div>
        <input ref="importInput" type="file" accept="application/json,.json" hidden @change="importFile" />
        <p class="pm-note">完整备份含所有虚构身份；普通成员仅有本人操作入口。CSV预览在结算中心导出。</p>
      </template>
    </NModal>
    <NModal v-model:show="guide" preset="card" title="建议这样体验 Demo" class="pm-modal" :style="{ width: '660px' }">
      <ol class="pm-guide">
        <li>
          <strong>从空白开始：</strong>
          当前没有预置工作、积分或回收站记录，部门、账号及配置保留。
        </li>
        <li>
          <strong>员工自发：</strong>
          切换技术研发部前端1或后端1，发起自发工作，测试撤回、上级确认、提交成果。
        </li>
        <li>
          <strong>主管派发：</strong>
          切换技术研发部主管发给前端1或后端1，再切接收人验证列表、进度、提交及主管验收。
        </li>
        <li>
          <strong>协同与结算：</strong>
          自行创建跨部门协同并完成双方评价；有积分后可测试申诉，最后六名员工确认并由HR封账。
        </li>
        <li>
          <strong>本地数据：</strong>
          刷新保留本次新建工作。HR演示工具可导出清空前备份或清空当前工作，清空不重新生成样例。
        </li>
      </ol>
      <p class="pm-note">所有分值与人员均为演示；未完成的协同评价、自发工作确认、延期与申诉会阻断封账。</p>
    </NModal>
  </div>
</template>
