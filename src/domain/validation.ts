import { snapshotSchema, tripBudgetPayerId, type Snapshot } from '../types/models'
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
    }
    expense.payers.filter(p => p.participantId !== tripBudgetPayerId).forEach(p => requireParticipant(p.participantId, expense.tripId))
    for (const allocation of [...expense.shares, ...expense.splitInputs]) requireParticipant(allocation.participantId, expense.tripId)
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
    if (settlement.calculation) {
      const calculation = settlement.calculation
      assertUnique(calculation.participants.map(p => p.participantId), 'calculation participant')
      assertUnique(calculation.relatedExpenses.map(e => e.expenseId), 'calculation expense')
      assertUnique(calculation.openSettlements.map(s => s.settlementId), 'calculation settlement')
      const from = calculation.participants.find(p => p.participantId === settlement.fromId)
      const to = calculation.participants.find(p => p.participantId === settlement.toId)
      if (!from || !to) throw new Error('Settlement calculation must include both people involved.')
      for (const person of calculation.participants) {
        const sent = safeSum(calculation.openSettlements.filter(s => s.fromId === person.participantId).map(s => s.remaining))
        const received = safeSum(calculation.openSettlements.filter(s => s.toId === person.participantId).map(s => s.remaining))
        const expectedBalance = safeSum([person.contribution, -person.expenseShare, person.paymentsSent, -person.paymentsReceived])
        if (person.openSent !== sent || person.openReceived !== received || person.balanceAfterPayments !== expectedBalance ||
          person.availableBalance !== safeSum([expectedBalance, sent, -received])) {
          throw new Error('Settlement calculation totals do not reconcile.')
        }
      }
      for (const person of [from, to]) {
        const prefix = person.participantId === from.participantId ? 'from' : 'to'
        if (safeSum(calculation.relatedExpenses.map(e => e[`${prefix}Paid`])) !== person.contribution ||
          safeSum(calculation.relatedExpenses.map(e => e[`${prefix}Share`])) !== person.expenseShare) {
          throw new Error('Settlement expense details do not match the saved calculation.')
        }
      }
      for (const expense of calculation.relatedExpenses) {
        if (expense.payers) {
          assertUnique(expense.payers.map(payer => payer.participantId), 'calculation payer')
          if (safeSum(expense.payers.map(payer => payer.amount)) !== expense.total ||
            expense.payers.some(payer => payer.participantId === tripBudgetPayerId
              ? payer.participantName !== 'Trip budget'
              : calculation.participants.find(p => p.participantId === payer.participantId)?.participantName !== payer.participantName) ||
            expense.fromPaid !== (expense.payers.find(p => p.participantId === settlement.fromId)?.amount ?? 0) ||
            expense.toPaid !== (expense.payers.find(p => p.participantId === settlement.toId)?.amount ?? 0)) {
            throw new Error('Saved expense payer details do not match the calculation.')
          }
        }
      }
      for (const obligation of calculation.openSettlements) {
        if (obligation.fromId === obligation.toId || obligation.remaining !== obligation.amount - obligation.paid || obligation.paid > obligation.amount) {
          throw new Error('Saved outstanding settlements do not reconcile.')
        }
      }
    }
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
