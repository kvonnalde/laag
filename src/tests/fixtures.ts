import type { Expense, Participant, Snapshot, Trip } from '../types/models'
import { emptySnapshot } from '../types/models'
import { splitExpense } from '../domain/finance'

export const trip: Trip = {
  id: 'trip-1', name: 'Island escape', destination: 'Cebu', startDate: '2026-12-01', endDate: '2026-12-03',
  currency: 'PHP', budget: 20000, description: 'A beach adventure', status: 'active',
  createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
}
export const participants: Participant[] = [
  { id: 'alice', tripId: trip.id, name: 'Alice', active: true },
  { id: 'bob', tripId: trip.id, name: 'Bob', active: true },
  { id: 'cara', tripId: trip.id, name: 'Cara', active: true },
]
export const expense: Expense = {
  id: 'expense-1', tripId: trip.id, name: 'Dinner', amount: 10000, category: 'Food & drinks', date: '2026-12-01',
  description: '', payers: [{ participantId: 'alice', amount: 10000 }], splitMethod: 'equal',
  splitInputs: participants.map(p => ({ participantId: p.id, value: 1 })),
  shares: splitExpense(10000, 'equal', participants.map(p => ({ participantId: p.id, value: 1 }))),
  createdAt: trip.createdAt, updatedAt: trip.updatedAt,
}
export function fixture(): Snapshot { return structuredClone({ ...emptySnapshot(), trips: [trip], participants, expenses: [expense] }) }
