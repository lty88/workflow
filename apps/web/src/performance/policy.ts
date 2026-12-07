import type { DemoState, Person, WorkItem, Track } from './types'
import type { PerformancePolicy } from './policy-types'
const names = ['完成时效', '完成质量', '配合度', '工作态度', '工作难度']
/** 创建兼容旧Demo数值的预置方案，业务可复制编辑，不修改旧事项。@returns 三条线预置方案 */
export function defaultPolicies(): PerformancePolicy[] {
  return (['function', 'market', 'research'] as Track[]).map((track) => ({
    id: `policy-${track}`,
    name: `${{ function: '职能', market: '市场', research: '研发' }[track]}标准方案`,
    track,
    version: 0,
    active: true,
    effectiveMonth: '2026-01',
    base: 100,
    adjustmentMin: -5,
    adjustmentMax: 20,
    bonusMin: 5,
    scoreMin: null,
    scoreMax: null,
    multiplier: 100,
    average: 'equal',
    conversion: 'multiply',
    bands: [],
    includeAdjustment: track !== 'research',
    weightedWorkload: true,
    organizationWeight: 60,
    personalWeight: 40,
    requesterWeight: 50,
    providerWeight: 50,
    dimensions: names.map((name, i) => ({ id: `dimension-${i}`, name, min: 80, max: 120, weight: 20, divisor: 100 })),
    selfApproval: 'optional',
    acceptanceKinds: ['project', 'collaboration', 'self'],
    graceHours: 24,
    remedyResponseHours: 48,
    nodeHours: 24,
    overdueMode: 'remind',
  }))
}
/** 返回已发布方案或预置方案。@param state 演示状态 @returns 独立可编辑方案列表 */
export function availablePolicies(state: DemoState): PerformancePolicy[] {
  return structuredClone(state.policies || defaultPolicies())
}
/** 按条线与生效月份选择最新已发布版本，未匹配时使用兼容预置。@param state 状态 @param track 考核条线 @param month 生效月份 @returns 适用方案 */
export function policyFor(state: DemoState, track: Track, month = state.period.month): PerformancePolicy {
  const eligible = availablePolicies(state)
    .filter((p) => p.track === track && p.effectiveMonth <= month)
    .sort((a, b) => b.effectiveMonth.localeCompare(a.effectiveMonth) || b.version - a.version)
  const latest = [...new Map([...eligible].reverse().map((p) => [p.id, p])).values()].sort(
    (a, b) => b.effectiveMonth.localeCompare(a.effectiveMonth) || b.version - a.version
  )
  return latest.find((p) => p.active) || latest[0] || defaultPolicies().find((p) => p.track === track)!
}
/** 校验完整方案与安全数值，非法输入不允许发布。@param p 方案草案 */
export function validatePolicy(p: PerformancePolicy): void {
  if (
    !p ||
    typeof p.id !== 'string' ||
    !p.id ||
    typeof p.name !== 'string' ||
    !p.name.trim() ||
    p.name.length > 100 ||
    !['function', 'market', 'research'].includes(p.track) ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(p.effectiveMonth) ||
    typeof p.active !== 'boolean' ||
    !Number.isInteger(p.version) ||
    p.version < 0
  )
    throw new Error('请完善方案名称、条线、版本和生效月份')
  if ([p.graceHours, p.remedyResponseHours].some((v) => v !== undefined && (!Number.isFinite(v) || v < 0 || v > 8760)) || p.remedyResponseHours === 0)
    throw new Error('宽限期须为0—8760小时，补救处理时限须大于0')
  const values = [
    p.base,
    p.adjustmentMin,
    p.adjustmentMax,
    p.bonusMin,
    p.multiplier,
    p.organizationWeight,
    p.personalWeight,
    p.requesterWeight,
    p.providerWeight,
    p.nodeHours,
  ]
  if (
    values.some((v) => !Number.isFinite(v) || Math.abs(v) > 100000) ||
    p.adjustmentMin > 0 ||
    p.adjustmentMax < 0 ||
    p.bonusMin < 0 ||
    p.bonusMin > p.adjustmentMax ||
    p.multiplier <= 0 ||
    p.nodeHours <= 0
  )
    throw new Error('方案数值或上下限无效')
  if (
    [p.organizationWeight, p.personalWeight, p.requesterWeight, p.providerWeight].some((v) => v < 0) ||
    Math.abs(p.organizationWeight + p.personalWeight - 100) > 1e-8 ||
    Math.abs(p.requesterWeight + p.providerWeight - 100) > 1e-8
  )
    throw new Error('管理者权重与双方评价权重须各自合计100%')
  if (
    !['equal', 'workload'].includes(p.average) ||
    !['multiply', 'bands'].includes(p.conversion) ||
    !['optional', 'required'].includes(p.selfApproval) ||
    !['remind', 'auto'].includes(p.overdueMode) ||
    [p.weightedWorkload, p.includeAdjustment].some((v) => typeof v !== 'boolean') ||
    !Array.isArray(p.acceptanceKinds) ||
    p.acceptanceKinds.some((k) => !['routine', 'plan', 'project', 'self', 'collaboration'].includes(k)) ||
    !p.acceptanceKinds.includes('collaboration')
  )
    throw new Error('请选择有效的计算和流程策略；协同必须验收')
  if (
    [p.scoreMin, p.scoreMax].some((v) => v !== null && (!Number.isFinite(v) || Math.abs(v) > 100000)) ||
    (p.scoreMin !== null && p.scoreMax !== null && p.scoreMin > p.scoreMax)
  )
    throw new Error('分数封顶保底无效')
  if (
    !Array.isArray(p.dimensions) ||
    !p.dimensions.length ||
    p.dimensions.length > 20 ||
    new Set(p.dimensions.map((d) => d.id)).size !== p.dimensions.length ||
    p.dimensions.some(
      (d) =>
        !d.id || !d.name?.trim() || [d.min, d.max, d.weight, d.divisor].some((v) => !Number.isFinite(v)) || d.min >= d.max || d.weight < 0 || d.divisor <= 0
    ) ||
    Math.abs(p.dimensions.reduce((s, d) => s + d.weight, 0) - 100) > 1e-8
  )
    throw new Error('量表须有1—20个维度，范围有效、折算除数大于0、权重合计100%')
  if (!Array.isArray(p.bands) || p.bands.length > 100) throw new Error('映射区间数量无效')
  const sorted = [...p.bands].sort((a, b) => a.min - b.min)
  if (sorted.some((b, i) => [b.min, b.max, b.score].some((v) => !Number.isFinite(v)) || b.min >= b.max || (i > 0 && b.min !== sorted[i - 1]!.max)))
    throw new Error('映射区间须连续且无重叠，采用左闭右开')
  if (p.conversion === 'bands' && !sorted.length) throw new Error('请配置系数到分数的映射表')
}
/** 依据事项量表快照计算加权K，拒绝缺评与越界。@param values 原始维度分 @param policy 绑定方案 @returns 综合评价系数 */
export function policyFactor(values: number[], policy: PerformancePolicy): number {
  if (values.length !== policy.dimensions.length) throw new Error('评价维度与事项绑定方案不一致')
  return policy.dimensions.reduce((s, d, i) => {
    const v = values[i]!
    if (!Number.isFinite(v) || v < d.min || v > d.max) throw new Error(`${d.name}须在${d.min}至${d.max}之间`)
    return s + ((v / d.divisor) * d.weight) / 100
  }, 0)
}
/** 应用受控转换模板和封顶保底，不执行任意脚本。@param factor 周期系数 @param adjustment 有效调整 @param p 周期方案 @returns 百分制分或缺失映射时的空值 */
export function convertedScore(factor: number | null, adjustment: number, p: PerformancePolicy): number | null {
  let score: number | null =
    p.track === 'research'
      ? factor === null
        ? null
        : p.conversion === 'multiply'
          ? factor * p.multiplier
          : (p.bands.find((b) => factor >= b.min && factor < b.max)?.score ?? null)
      : p.base
  if (score === null) return null
  if (p.includeAdjustment) score += adjustment
  if (p.scoreMin !== null) score = Math.max(p.scoreMin, score)
  if (p.scoreMax !== null) score = Math.min(p.scoreMax, score)
  return Math.round((score + Number.EPSILON) * 100) / 100
}
/** 发布方案新版本，保留所有旧版，禁止改写已产生账本的当期基础口径。@param state 事务副本 @param actor 发布人 @param input 草案 @param expected 编辑基准版本 */
export function publishPolicy(state: DemoState, actor: Person, input: PerformancePolicy, expected: number): void {
  if (actor.role !== 'hr') throw new Error('仅HR可发布绩效方案')
  validatePolicy(input)
  const old = availablePolicies(state)
    .filter((p) => p.id === input.id)
    .sort((a, b) => b.version - a.version)[0]
  if ((old?.version || 0) !== expected) throw new Error('方案已更新，请重新载入')
  const clockMonth = new Date(new Date(state.clock).getTime() + 8 * 3600000).toISOString().slice(0, 7)
  if (input.effectiveMonth < clockMonth) throw new Error('不可追溯发布到已过去月份')
  if (input.effectiveMonth === state.period.month && (state.period.status !== 'open' || state.ledger.some((e) => e.period === state.period.month)))
    throw new Error('本期已有账本或正在核对，请选择下一周期生效，旧账不重算')
  if (
    availablePolicies(state).some((p) => p.id !== input.id && p.track === input.track && p.active && input.active && p.effectiveMonth === input.effectiveMonth)
  )
    throw new Error('同条线同月份已有生效方案，请编辑原方案或选择不同生效月份')
  const next = { ...structuredClone(input), version: (old?.version || 0) + 1 }
  state.policies = availablePolicies(state)
  state.policies.push(next)
  if (state.period.month === input.effectiveMonth)
    state.period.policies = (state.period.policies || defaultPolicies()).filter((p) => p.track !== next.track).concat(next)
  state.configChanges ||= []
  state.configChanges.push({
    id: `CFG-${state.revision}-policy`,
    section: 'rules',
    itemId: next.id,
    label: `绩效方案：${next.name}`,
    version: next.version,
    by: actor.id,
    at: state.clock,
    before: JSON.stringify(old || null),
    after: JSON.stringify(next),
  })
}
/** 读取事项的旧版兼容或已发布方案快照。@param task 事项 @returns 事项评价规则 */
export function taskPolicy(task: WorkItem): PerformancePolicy {
  return task.policySnapshot || defaultPolicies()[2]!
}
