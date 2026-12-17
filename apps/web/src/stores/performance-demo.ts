import { computed, ref, shallowRef, onScopeDispose } from 'vue'
import { defineStore } from 'pinia'
import { createCleanDemoSeed } from '@/performance/seed'
import { execute, refreshDailyRoutines, personById, visiblePeople, canViewWork } from '@/performance/engine'
import { loadDemo, saveDemo, validateBackup, STORAGE_KEY } from '@/performance/storage'
import type { DemoCommand } from '@/performance/types'
/**
 * 提供本地演示状态、角色切换、原子命令及跨标签页同步；不读取真实会话或调用业务接口。
 * @returns 独立数据、可见事项、身份、持久化提示与数据管理能力
 */
export const usePerformanceDemo = defineStore('performance-demo', () => {
  const loaded = loadDemo()
  const state = shallowRef(loaded.state)
  const warning = ref(loaded.warning)
  const notice = ref(loaded.notice || '')
  const actorId = ref('lin')
  const actor = computed(() => personById(state.value, actorId.value))
  const peopleIds = computed(() => visiblePeople(state.value, actor.value))
  const tasks = computed(() => state.value.tasks.filter((t) => !t.deletion && canViewWork(state.value, actor.value, t)))
  const localRevision = ref(state.value.revision)
  let savedText: string | null = null
  try {
    savedText = localStorage.getItem('workflow:performance-demo:v1')
  } catch {
    /* 存储不可用时继续会话演示。 */
  }
  /**
   * 同步同一来源其他标签页的已验证状态，只更新数据而不抢占身份或未提交表单。
   * @param event 浏览器存储变更事件，仅处理绩效命名空间
   */
  function syncFromTab(event: StorageEvent): void {
    if (event.key !== STORAGE_KEY || !event.newValue) return
    try {
      const checked = validateBackup(JSON.parse(event.newValue))
      if (checked.revision < localRevision.value) return
      state.value = checked
      savedText = event.newValue
      localRevision.value = checked.revision
      warning.value = ''
    } catch {
      warning.value = '其他标签页数据校验失败，当前数据保留，请先导出后刷新。'
    }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', syncFromTab)
    onScopeDispose(/** 释放当前Store的跨标签页监听，不影响其他页面。 */ () => window.removeEventListener('storage', syncFromTab))
  }
  /** 将当前变更保存到本地；失败保留会话数据并提示，不静默丢失。 */
  function persist(): void {
    if (warning.value.startsWith('本地备份无法读取')) return
    try {
      saveDemo(state.value)
      savedText = JSON.stringify(state.value)
      warning.value = ''
      localRevision.value = state.value.revision
    } catch {
      warning.value = '浏览器存储不可用或空间不足，当前修改仅保存在本次会话，请及时导出演示备份。'
    }
  }
  /**
   * 执行业务命令，失败不替换当前状态。
   * @param command 操作和输入
   */
  function run(command: DemoCommand): void {
    if (!warning.value) {
      let currentText: string | null = savedText
      try {
        currentText = localStorage.getItem('workflow:performance-demo:v1')
      } catch {
        /* 交给保存阶段提示会话降级。 */
      }
      if (currentText !== savedText) throw new Error('其他标签页已修改演示数据，请刷新本页后再操作，避免覆盖。')
    }
    state.value = execute(state.value, actorId.value, command)
    persist()
    if (typeof document !== 'undefined') syncRoutineTasks()
  }
  /** 自动补齐固定工作并持久化，版本冲突时保留当前数据等待刷新，不覆盖其他标签页。 */
  function syncRoutineTasks(): void {
    if (warning.value) return
    try {
      const next = refreshDailyRoutines(state.value, actorId.value)
      if (next === state.value) return
      if (localStorage.getItem(STORAGE_KEY) !== savedText) {
        warning.value = '其他标签页已更新数据，请刷新后生成固定待办。'
        return
      }
      state.value = next
      persist()
    } catch {
      warning.value = '固定工作自动检查未完成，请刷新或联系HR检查部门人员与模板配置。'
    }
  }
  /** 页面重新可见时检查当期固定待办；隐藏页面不反复刷新。 */
  function onPageVisible(): void {
    if (!document.hidden) syncRoutineTasks()
  }
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onPageVisible)
    const timer = window.setInterval(onPageVisible, 60_000)
    queueMicrotask(syncRoutineTasks)
    onScopeDispose(
      /** 释放固定待办定时检查及页面监听。 */ () => {
        window.clearInterval(timer)
        document.removeEventListener('visibilitychange', onPageVisible)
      }
    )
  }
  /**
   * 切换虚构身份，不读取或修改真实账号。
   * @param id 有效演示人员标识
   */
  function switchActor(id: string): void {
    personById(state.value, id)
    actorId.value = id
  }
  /**
   * 校验后替换演示数据并标记用户主动导入，避免下次刷新再次触发首次清理。
   * @param json 已选择文件的JSON内容
   */
  function importBackup(json: string): void {
    if (json.length > 5_000_000) throw new Error('备份文件须小于5MB')
    const checked = validateBackup(JSON.parse(json))
    checked.testMode = 'clean-v1'
    state.value = checked
    warning.value = ''
    persist()
  }
  /** 清空绩效业务记录并保留测试组织及配置，不恢复样例任务，也不影响活动系统数据。 */
  function reset(): void {
    state.value = createCleanDemoSeed(state.value)
    warning.value = ''
    try {
      for (const person of state.value.people) localStorage.removeItem(`workflow:performance-draft:${person.id}`)
    } catch {
      /* 业务状态仍可在会话中重置。 */
    }
    persist()
  }
  /**
   * 导出当前完整演示备份，含所有模拟角色数据。
   * @returns 可保存为JSON的备份文本
   */
  function exportBackup(): string {
    return JSON.stringify(state.value, null, 2)
  }
  return { state, warning, notice, actorId, actor, tasks, peopleIds, localRevision, run, switchActor, importBackup, reset, exportBackup }
})
