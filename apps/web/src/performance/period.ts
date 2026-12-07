import { policyFor } from './policy'
import type { DemoState, Track } from './types'
/** 解析演示时钟所在办理月份，不受报表筛选影响。@param state 演示状态 @returns 上海时区办理月份 */
export function operationalMonth(state: DemoState): string {
  return new Date(Date.parse(state.clock) + 8 * 3600000).toISOString().slice(0, 7)
}
/** 读取当前办理期，缺失时提供独立新周期；不修改原状态。@param state 演示状态 @returns 办理期状态及绑定方案 */
export function operationalPeriod(state: DemoState): DemoState['period'] {
  const month = operationalMonth(state)
  if (state.period.month === month) return state.period
  return (
    state.periods?.[month] || {
      month,
      status: 'open',
      confirmations: [],
      snapshots: [],
      policies: (['function', 'market', 'research'] as Track[]).map((track) => policyFor(state, track, month)),
    }
  )
}
