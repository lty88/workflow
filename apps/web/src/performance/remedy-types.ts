export interface OverdueRemedy {
  id: string
  kind: 'extension' | 'blocker' | 'completed'
  status: 'pending' | 'approved' | 'rejected'
  by: string
  approver: string
  at: string
  responseDue: string
  nodeKey: string
  originalDue: string
  reason: string
  proposedDue: string
  occurredAt?: string
  decision?: { by: string; at: string; reason: string; waive: boolean }
}
