import type { Expense, Participant, Settlement } from '../types/models'
import { calculateBalances, paidAmount, personalExpenseShares, untrackedRecommendations } from './finance'
import { safeSum } from './money'

export function buildParticipantStatement(
  participants: Participant[],
  expenses: Expense[],
  settlements: Settlement[],
  participantId: string,
) {
  const balances = calculateBalances(participants, expenses, settlements)
  const balance = balances.find(b => b.participantId === participantId)
  if (!balance) throw new Error('Participant not found in this trip.')
  const recommendations = untrackedRecommendations(balances, settlements)
  const expenseLines = expenses.filter(e => [...e.payers, ...e.shares].some(a => a.participantId === participantId)).map(expense => {
    const personalShares = personalExpenseShares(expense)
    const division = expense.shares.map(assigned => {
      const personal = personalShares.find(s => s.participantId === assigned.participantId)!.amount
      return {
        participantId: assigned.participantId,
        assigned: assigned.amount,
        covered: assigned.amount - personal,
        personal,
        splitValue: expense.splitInputs.find(s => s.participantId === assigned.participantId)!.value,
      }
    })
    const ownShare = division.find(s => s.participantId === participantId)
    return {
      expense, division,
      paid: safeSum(expense.payers.filter(p => p.participantId === participantId).map(p => p.amount)),
      assigned: ownShare?.assigned ?? 0,
      covered: ownShare?.covered ?? 0,
      personal: ownShare?.personal ?? 0,
    }
  })
  const counterparts = participants.filter(p => p.id !== participantId).map(person => {
    const outgoing = settlements.filter(s => s.fromId === participantId && s.toId === person.id)
    const incoming = settlements.filter(s => s.toId === participantId && s.fromId === person.id)
    const suggestedToPay = safeSum(recommendations.filter(r => r.fromId === participantId && r.toId === person.id).map(r => r.amount))
    const suggestedToReceive = safeSum(recommendations.filter(r => r.toId === participantId && r.fromId === person.id).map(r => r.amount))
    return {
      participantId: person.id,
      sent: safeSum(outgoing.map(paidAmount)),
      received: safeSum(incoming.map(paidAmount)),
      trackedToPay: safeSum(outgoing.map(s => s.amount - paidAmount(s))),
      trackedToReceive: safeSum(incoming.map(s => s.amount - paidAmount(s))),
      suggestedToPay, suggestedToReceive,
    }
  }).filter(p => p.sent || p.received || p.trackedToPay || p.trackedToReceive || p.suggestedToPay || p.suggestedToReceive)
  const payments = settlements.filter(s => s.fromId === participantId || s.toId === participantId).flatMap(s =>
    s.payments.map(payment => ({
      ...payment, settlementId: s.id,
      direction: s.fromId === participantId ? 'sent' as const : 'received' as const,
      participantId: s.fromId === participantId ? s.toId : s.fromId,
    })),
  ).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
  return {
    balance, expenseLines, counterparts, payments,
    totals: {
      expenseCost: safeSum(expenseLines.map(line => line.expense.amount)),
      assigned: safeSum(expenseLines.map(line => line.assigned)),
      covered: safeSum(expenseLines.map(line => line.covered)),
      toPay: safeSum(counterparts.map(p => safeSum([p.trackedToPay, p.suggestedToPay]))),
      toReceive: safeSum(counterparts.map(p => safeSum([p.trackedToReceive, p.suggestedToReceive]))),
    },
  }
}
