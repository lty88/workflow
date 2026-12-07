import type { Track, WorkKind } from './types'
export interface RatingDimension {
  id: string
  name: string
  min: number
  max: number
  weight: number
  divisor: number
}
export interface PerformancePolicy {
  id: string
  name: string
  track: Track
  version: number
  active: boolean
  effectiveMonth: string
  base: number
  adjustmentMin: number
  adjustmentMax: number
  bonusMin: number
  scoreMin: number | null
  scoreMax: number | null
  multiplier: number
  average: 'equal' | 'workload'
  conversion: 'multiply' | 'bands'
  bands: { min: number; max: number; score: number }[]
  includeAdjustment: boolean
  weightedWorkload: boolean
  organizationWeight: number
  personalWeight: number
  requesterWeight: number
  providerWeight: number
  dimensions: RatingDimension[]
  selfApproval: 'optional' | 'required'
  acceptanceKinds: WorkKind[]
  graceHours?: number
  remedyResponseHours?: number
  nodeHours: number
  overdueMode: 'remind' | 'auto'
}
export interface WorkLog {
  at: string
  occurredAt: string
  by: string
  text: string
  progress: number
}
export interface ResponsibilityNode {
  status: string
  owner: string
  enteredAt: string
  due: string
  leftAt?: string
}
