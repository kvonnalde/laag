import { tripBudgetPayerId, type Allocation, type Expense, type Participant, type Settlement, type SettlementCalculation, type SplitInput, type SplitMethod } from '../types/models'
import { safeSum } from './money'

export function splitExpense(amount: number, method: SplitMethod, inputs: SplitInput[]): Allocation[] {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Expense amount must be a positive integer.')
  if (!inputs.length || new Set(inputs.map(i => i.participantId)).size !== inputs.length) {
    throw new Error('Choose unique participants to share this expense.')
  }
  if (inputs.some(i => !Number.isSafeInteger(i.value) || i.value < 0)) throw new Error('Split values must be non-negative integers.')
  if (method === 'custom') {
    if (safeSum(inputs.map(i => i.value)) !== amount) throw new Error('Custom amounts must equal the expense total.')
    return inputs.map(i => ({ participantId: i.participantId, amount: i.value }))
  }
  const weights = inputs.map(i => BigInt(method === 'equal' ? 1 : i.value))
  const total = weights.reduce((a, b) => a + b, 0n)
  if (total === 0n) throw new Error('At least one split weight must be positive.')
  if (method === 'percentage' && total !== 10000n) throw new Error('Percentages must total exactly 100%.')
  const rows = inputs.map((i, index) => ({
    participantId: i.participantId, index,
    amount: Number(BigInt(amount) * weights[index] / total),
    remainder: BigInt(amount) * weights[index] % total,
  }))
  const left = amount - safeSum(rows.map(r => r.amount))
  const order = [...rows].sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1)
  for (let i = 0; i < left; i++) order[i].amount++
  return rows.map(({ participantId, amount: assigned }) => ({ participantId, amount: assigned }))
}

export const paidAmount = (settlement: Settlement): number => safeSum(settlement.payments.map(p => p.amount))
export function paymentStatus(settlement: Settlement): 'pending' | 'partial' | 'paid' {
  const paid = paidAmount(settlement)
  return paid === 0 ? 'pending' : paid < settlement.amount ? 'partial' : 'paid'
}

export function personalExpenseShares(expense: Expense): Allocation[] {
  const budgetPaid = safeSum(expense.payers.filter(p => p.participantId === tripBudgetPayerId).map(p => p.amount))
  const personalAmount = expense.amount - budgetPaid
  if (personalAmount < 0) throw new Error('Trip budget payments cannot exceed the expense amount.')
  if (personalAmount === expense.amount) return expense.shares
  if (personalAmount === 0) return expense.shares.map(share => ({ participantId: share.participantId, amount: 0 }))
  return splitExpense(personalAmount, 'shares', expense.shares.map(share => ({ participantId: share.participantId, value: share.amount })))
}

export interface Balance {
  participantId: string
  paid: number
  share: number
  net: number
  paymentsSent: number
  paymentsReceived: number
  remaining: number
}
export interface Recommendation { fromId: string; toId: string; amount: number }

export function calculateBalances(participants: Participant[], expenses: Expense[], settlements: Settlement[]): Balance[] {
  return participants.map(p => {
    const paid = safeSum(expenses.flatMap(e => e.payers.filter(a => a.participantId === p.id).map(a => a.amount)))
    const share = safeSum(expenses.flatMap(e => personalExpenseShares(e).filter(a => a.participantId === p.id).map(a => a.amount)))
    const sent = safeSum(settlements.filter(s => s.fromId === p.id).map(paidAmount))
    const received = safeSum(settlements.filter(s => s.toId === p.id).map(paidAmount))
    return { participantId: p.id, paid, share, net: paid - share, paymentsSent: sent, paymentsReceived: received,
      remaining: safeSum([paid, -share, sent, -received]) }
  })
}

export function recommendSettlements(balances: Pick<Balance, 'participantId' | 'remaining'>[]): Recommendation[] {
  if (safeSum(balances.map(b => b.remaining)) !== 0) throw new Error('Balances must sum to zero.')
  const debtors = balances.filter(b => b.remaining < 0).map(b => ({ id: b.participantId, amount: -b.remaining })).sort((a,b) => b.amount-a.amount || a.id.localeCompare(b.id))
  const creditors = balances.filter(b => b.remaining > 0).map(b => ({ id: b.participantId, amount: b.remaining })).sort((a,b) => b.amount-a.amount || a.id.localeCompare(b.id))
  const recommendations: Recommendation[] = []
  let d = 0, c = 0
  while (d < debtors.length && c < creditors.length) {
    const amount = Math.min(debtors[d].amount, creditors[c].amount)
    recommendations.push({ fromId: debtors[d].id, toId: creditors[c].id, amount })
    debtors[d].amount -= amount
    creditors[c].amount -= amount
    if (debtors[d].amount === 0) d++
    if (creditors[c].amount === 0) c++
  }
  return recommendations
}

// Reserve unpaid tracked obligations so recommendations do not duplicate them.
export function untrackedRecommendations(balances: Balance[], settlements: Settlement[]): Recommendation[] {
  return recommendSettlements(balances.map(b => ({
    participantId: b.participantId,
    remaining: safeSum([b.remaining,
      ...settlements.filter(s => s.fromId === b.participantId).map(s => s.amount - paidAmount(s)),
      ...settlements.filter(s => s.toId === b.participantId).map(s => -(s.amount - paidAmount(s)))]),
  })))
}

export function explainSettlement(
  participants: Participant[],
  expenses: Expense[],
  settlements: Settlement[],
  fromId: string,
  toId: string,
): SettlementCalculation {
  const balances = calculateBalances(participants, expenses, settlements)
  const breakdown = balances.map(balance => {
    const person = participants.find(p => p.id === balance.participantId)!
    const outgoing = settlements.filter(s => s.fromId === person.id)
    const incoming = settlements.filter(s => s.toId === person.id)
    const openSent = safeSum(outgoing.map(s => s.amount - paidAmount(s)))
    const openReceived = safeSum(incoming.map(s => s.amount - paidAmount(s)))
    return {
      participantId: person.id, participantName: person.name,
      contribution: balance.paid, expenseShare: balance.share,
      paymentsSent: balance.paymentsSent, paymentsReceived: balance.paymentsReceived,
      balanceAfterPayments: balance.remaining, openSent, openReceived,
      availableBalance: safeSum([balance.remaining, openSent, -openReceived]),
    }
  })
  const from = participants.find(p => p.id === fromId)
  const to = participants.find(p => p.id === toId)
  if (!from || !to || fromId === toId) throw new Error('Both settlement participants must belong to this trip.')
  return {
    calculatedAt: new Date().toISOString(),
    participants: breakdown,
    relatedExpenses: expenses.filter(e =>
      [...e.payers, ...e.shares].some(a => a.participantId === fromId || a.participantId === toId),
    ).map(e => ({
      expenseId: e.id, name: e.name, date: e.date, category: e.category, total: e.amount,
      fromPaid: e.payers.find(a => a.participantId === fromId)?.amount ?? 0,
      fromShare: personalExpenseShares(e).find(a => a.participantId === fromId)?.amount ?? 0,
      toPaid: e.payers.find(a => a.participantId === toId)?.amount ?? 0,
      toShare: personalExpenseShares(e).find(a => a.participantId === toId)?.amount ?? 0,
      payers: e.payers.map(payer => ({
        participantId: payer.participantId,
        participantName: payer.participantId === tripBudgetPayerId ? 'Trip budget' : participants.find(p => p.id === payer.participantId)?.name ?? payer.participantId,
        amount: payer.amount,
      })),
    })),
    openSettlements: settlements.flatMap(s => {
      const remaining = s.amount - paidAmount(s)
      if (!remaining) return []
      return [{
        settlementId: s.id, fromId: s.fromId,
        fromName: participants.find(p => p.id === s.fromId)?.name ?? s.fromId,
        toId: s.toId, toName: participants.find(p => p.id === s.toId)?.name ?? s.toId,
        amount: s.amount, paid: paidAmount(s), remaining,
      }]
    }),
  }
}

export function budgetSummary(budget: number, expenses: Expense[]) {
  const spent = safeSum(expenses.map(e => e.amount))
  return { budget, spent, remaining: budget - spent, utilization: budget > 0 ? spent / budget : 0,
    warning: spent > budget ? 'exceeded' : budget > 0 && BigInt(spent) * 100n >= BigInt(budget) * 80n ? 'approaching' : 'healthy',
    categories: [...new Set(expenses.map(e => e.category))].map(category => ({
      category, amount: safeSum(expenses.filter(e => e.category === category).map(e => e.amount)),
    })).sort((a,b) => b.amount-a.amount) }
}
