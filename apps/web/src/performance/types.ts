import type { OverdueRemedy } from './remedy-types'
import type { PerformancePolicy, WorkLog, ResponsibilityNode } from './policy-types'
export type Role = 'employee' | 'manager' | 'leader' | 'gm' | 'hr'
export type Track = 'function' | 'market' | 'research'
export type WorkKind = 'routine' | 'plan' | 'project' | 'collaboration' | 'self'
export type WorkStatus = 'pending' | 'open' | 'active' | 'submitted' | 'evaluating' | 'scoring' | 'done' | 'cancelled' | 'withdrawn'
export type PageKey =
  | 'projects'
  | 'recycle'
  | 'organization'
  | 'dashboard'
  | 'work'
  | 'hall'
  | 'team'
  | 'collaboration'
  | 'reviews'
  | 'ledger'
  | 'insights'
  | 'settlement'
  | 'settings'
  | 'about'
export interface Department {
  id: string
  name: string
  parentId: string
  managerId: string
  leaderId: string
  track: Track | 'all'
}
export interface Person {
  id: string
  name: string
  account: string
  role: Role
  department: string
  track: Track
  manager: string
  scope: string[]
  active: boolean
}
export interface Submission {
  at: string
  by: string
  text: string
  files: string[]
}
export interface HistoryItem {
  revision?: number
  fromStatus?: WorkStatus
  toStatus?: WorkStatus
  at: string
  by: string
  action: string
  detail: string
}
export interface Evaluation {
  by: string
  side: 'requester' | 'provider'
  values: number[]
  reason: string
}
export interface Extension {
  closedAt?: string
  at?: string
  due: string
  original: string
  reason: string
  status: 'pending' | 'approved' | 'rejected' | 'cancelled'
}
export type WorkVisibility = 'participants' | 'department' | 'project'
export interface ProjectGroupDraft {
  id?: string
  name: string
  members: string[]
}
export interface ProjectGroup {
  id: string
  name: string
  managerId: string
  members: string[]
}
export interface WorkActivity extends HistoryItem {
  id: string
  taskId: string
  title: string
  department: string
  projectId: string
  kind: WorkKind
  actorName: string
  order: number
}
export type AssignmentMode = 'single' | 'team' | 'independent'
export interface TaskAssignmentSlot {
  ownerId: string
  role: string
  share: number
}
export interface TaskAssignmentDraft {
  mode: AssignmentMode
  leadId: string
  capacity: number
  slots: TaskAssignmentSlot[]
}
export interface WorkAssignment {
  mode: AssignmentMode
  leadId: string
  capacity: number
  budget: number
  role: string
  share: number
}
export interface PreparedAssignment {
  owners: string[]
  assignments?: WorkAssignment[]
}
export interface WorkItem {
  assignment?: WorkAssignment
  publishedToHall?: boolean
  remedies?: OverdueRemedy[]
  actualCompletedAt?: string
  penaltyPauses?: { nodeKey: string; from: string; to: string }[]

  scoringEnabled?: boolean
  policySnapshot?: PerformancePolicy
  logs?: WorkLog[]
  nodes?: ResponsibilityNode[]
  executionDue?: string
  executionDate?: string
  planSubmittedAt?: string
  resultSubmittedAt?: string

  approvalRequired?: boolean
  catalogSnapshot?: CatalogItem
  reminderHours?: number
  projectId?: string
  visibility?: WorkVisibility
  participants?: string[]
  id: string
  title: string
  kind: WorkKind
  status: WorkStatus
  creator: string
  owner: string
  department: string
  reviewer: string
  catalogId: string
  points: number
  ruleVersion: number
  penaltyDaily: number
  penaltyCap: number
  due: string
  originalDue: string
  createdAt: string
  description: string
  criteria: string
  progress: number
  priority: 'normal' | 'high'
  groupId: string
  generationKey: string
  submissions: Submission[]
  evaluations: Evaluation[]
  history: HistoryItem[]
  withdrawnFrom?: 'pending' | 'open' | 'active'
  deletion?: { at: string; by: string; reason: string }
  extension?: Extension
  reverse?: { by: string; values: number[]; reason: string; scored: boolean }
}
export interface LedgerEntry {
  id: string
  userId: string
  taskId: string
  type: 'workload' | 'adjustment'
  amount: number
  factor: number
  reason: string
  by: string
  at: string
  period: string
  ruleVersion: number
  key: string
  reverses?: string
}
export interface Appeal {
  id: string
  userId: string
  entryId: string
  reason: string
  status: 'open' | 'resolved'
  resolution?: string
  by?: string
}
export interface CatalogItem {
  active?: boolean
  version?: number
  id: string
  group: string
  category: string
  name: string
  track: Track | 'all'
  points: number
  min: number
  max: number
}
export interface WorkTemplate {
  ownerIds?: string[]
  weekdays?: number[]
  dueTime?: string
  description?: string
  criteria?: string
  id: string
  name: string
  kind: WorkKind
  department: string
  catalogId: string
  frequency: 'daily' | 'weekly' | 'monthly'
  active: boolean
  version: number
}
export interface PeriodSnapshot {
  policies?: PerformancePolicy[]

  version: number
  at: string
  by: string
  totals: PersonMetric[]
  ledger: LedgerEntry[]
  tasks: WorkItem[]
  rules: DemoRules
}
export interface DemoRules {
  version: number
  dailyPenalty: number
  penaltyCap: number
  reminderHours: number
}
export interface ConfigurationChange {
  id: string
  section: 'catalog' | 'template' | 'rules'
  itemId: string
  label: string
  version: number
  by: string
  at: string
  before: string
  after: string
}
export interface DemoState {
  policies?: PerformancePolicy[]
  periods?: Record<string, DemoState['period']>

  configChanges?: ConfigurationChange[]
  projects?: ProjectGroup[]
  testMode?: 'clean-v1'
  schema: 4
  revision: number
  clock: string
  departments: Department[]
  people: Person[]
  tasks: WorkItem[]
  ledger: LedgerEntry[]
  appeals: Appeal[]
  catalogs: CatalogItem[]
  templates: WorkTemplate[]
  rules: DemoRules
  period: { policies?: PerformancePolicy[]; month: string; status: 'open' | 'review' | 'sealed'; confirmations: string[]; snapshots: PeriodSnapshot[] }
  notices: { id: string; userId: string; title: string; taskId: string; at: string }[]
}
export interface PersonMetric {
  userId: string
  name: string
  department: string
  track: Track
  workload: number
  weightedWorkload?: number
  explanation?: string
  factor: number | null
  adjustment: number
  score: number | null
}
export interface TaskDraft {
  assignment?: TaskAssignmentDraft
  scoringEnabled?: boolean
  executionDate?: string

  approvalRequired?: boolean
  projectId?: string
  visibility?: WorkVisibility
  participants?: string[]
  title: string
  kind: WorkKind
  owners: string[]
  department: string
  due: string
  description: string
  criteria: string
  catalogId: string
  points: number
  priority: 'normal' | 'high'
  publish: boolean
}
export type DemoCommand =
  | { type: 'allocate-work'; id: string; shares: { id: string; share: number }[]; reason: string }
  | { type: 'request-remedy'; id: string; kind: OverdueRemedy['kind']; reason: string; due: string; occurredAt?: string }
  | { type: 'decide-remedy'; id: string; remedyId: string; approve: boolean; waive: boolean; reason: string }
  | { type: 'publish-policy'; policy: PerformancePolicy; expectedVersion: number }
  | { type: 'select-period'; month: string }
  | { type: 'set-clock'; at: string }
  | { type: 'dispatch'; id: string; ownerId: string; reason: string }
  | { type: 'create'; draft: TaskDraft }
  | { type: 'save-project'; project: ProjectGroupDraft }
  | { type: 'claim' | 'receive' | 'approve-self' | 'cancel' | 'accept'; id: string; reason?: string }
  | { type: 'submit'; id: string; text: string; files: string[] }
  | { type: 'progress'; id: string; progress: number; text: string }
  | { type: 'return' | 'withdraw' | 'reissue' | 'withdraw-submission' | 'delete' | 'restore' | 'comment'; id: string; reason: string }
  | { type: 'extend'; id: string; due: string; reason: string }
  | { type: 'decide-extension'; id: string; approve: boolean; reason: string }
  | { type: 'evaluate'; id: string; values: number[]; reason: string }
  | { type: 'score'; id: string; amount: number; values: number[]; reason: string }
  | { type: 'reverse'; id: string; values: number[]; reason: string }
  | { type: 'score-reverse'; id: string; amount: number; reason: string }
  | { type: 'appeal'; entryId: string; reason: string }
  | { type: 'resolve'; appealId: string; amount: number; reason: string }
  | { type: 'sync-routines' }
  | { type: 'advance' | 'generate' | 'begin-review' | 'confirm' | 'seal' | 'reopen' }
  | { type: 'catalog'; catalog: CatalogItem; expectedVersion?: number }
  | { type: 'rules'; dailyPenalty: number; penaltyCap: number; reminderHours?: number; expectedVersion?: number }
  | { type: 'template'; template: WorkTemplate; expectedVersion?: number }
export interface ActionOption {
  value: string
  label: string
}
export interface ActionPayload {
  type: string
  reason: string
  amount: number
  due: string
  values: number[]
  files: string[]
}

export type WorkRelationship = 'all' | 'assigned' | 'created' | 'participating'

export type ActivityScope = 'all' | 'mine' | 'project' | 'department' | 'collaboration'
export interface ActivityDayGroup {
  day: string
  label: string
  entries: WorkActivity[]
}
