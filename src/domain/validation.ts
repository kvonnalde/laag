import { snapshotSchema, type Snapshot } from '../types/models'
import { calculateBalances, paidAmount, splitExpense, untrackedRecommendations } from './finance'
import { safeSum } from './money'

function assertUnique(ids: string[], label: string) {
  if (new Set(ids).size !== ids.length) throw new Error(`Duplicate ${label} identifiers.`)
}

export function validateSnapshot(input: unknown): Snapshot {
  const data = snapshotSchema.parse(input)
  for (const key of ['trips', 'participants', 'expenses', 'settlements'] as const) assertUnique(data[key].map(row => row.id), key)
  const trips = new Set(data.trips.map(t => t.id))
  const participantMap = new Map(data.participants.map(p => [p.id, p]))
  const requireParticipant = (id: string, tripId: string) => {
    if (participantMap.get(id)?.tripId !== tripId) throw new Error('Financial record references an unknown participant or another trip.')
  }
  for (const row of [...data.participants, ...data.expenses, ...data.settlements]) {
    if (!trips.has(row.tripId)) throw new Error('Record references an unknown trip.')
  }
  for (const expense of data.expenses) {
    for (const group of [expense.payers, expense.shares, expense.splitInputs]) {
      assertUnique(group.map(a => a.participantId), 'expense participant')
      group.forEach(a => requireParticipant(a.participantId, expense.tripId))
    }
    if (safeSum(expense.payers.map(p => p.amount)) !== expense.amount) throw new Error('Payer contributions must equal the expense total.')
    const shares = splitExpense(expense.amount, expense.splitMethod, expense.splitInputs)
    if (shares.length !== expense.shares.length || shares.some((a, i) => a.participantId !== expense.shares[i].participantId || a.amount !== expense.shares[i].amount)) {
      throw new Error('Assigned expense shares do not match the split method.')
    }
  }
  assertUnique(data.settlements.flatMap(s => s.payments.map(p => p.id)), 'payment')
  for (const settlement of data.settlements) {
    requireParticipant(settlement.fromId, settlement.tripId)
    requireParticipant(settlement.toId, settlement.tripId)
    if (settlement.fromId === settlement.toId) throw new Error('Payment sender and receiver must be different.')
    if (paidAmount(settlement) > settlement.amount) throw new Error('Payments exceed the settlement amount.')
  }
  for (const trip of data.trips) {
    const expenses = data.expenses.filter(e => e.tripId === trip.id)
    safeSum(expenses.map(e => e.amount))
    const settlements = data.settlements.filter(s => s.tripId === trip.id)
    const balances = calculateBalances(data.participants.filter(p => p.tripId === trip.id), expenses, settlements)
    untrackedRecommendations(balances, settlements)
  }
  return data
}
