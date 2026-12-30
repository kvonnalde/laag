import { describe, expect, it } from 'vitest'
import { buildParticipantStatement } from './participantStatement'
import { calculateBalances, splitExpense } from './finance'
import { safeSum } from './money'
import { expense, participants, trip } from '../tests/fixtures'
import { tripBudgetPayerId, type Expense, type Settlement } from '../types/models'

describe('participant statements', () => {
  it('reconciles itemized shares, budget cover, partial payments and untracked suggestions', () => {
    const splitInputs = [{ participantId: 'alice', value: 2500 }, { participantId: 'bob', value: 7500 }]
    const funded: Expense = {
      ...expense, amount: 101, splitMethod: 'percentage', splitInputs,
      payers: [{ participantId: 'alice', amount: 71 }, { participantId: tripBudgetPayerId, amount: 30 }],
      shares: splitExpense(101, 'percentage', splitInputs),
    }
    const settlement: Settlement = {
      id: 's1', tripId: trip.id, fromId: 'bob', toId: 'alice', amount: 30, createdAt: trip.createdAt,
      payments: [{ id: 'p1', date: trip.startDate, amount: 10, method: 'Cash', notes: 'First payment' }],
    }
    const statement = buildParticipantStatement(participants, [funded], [settlement], 'alice')
    expect(statement.balance).toMatchObject({ paid: 71, share: 18, net: 53, paymentsReceived: 10, remaining: 43 })
    expect(statement.expenseLines[0]).toMatchObject({ paid: 71, assigned: 25, covered: 7, personal: 18 })
    expect(statement.expenseLines[0].division).toEqual([
      { participantId: 'alice', assigned: 25, covered: 7, personal: 18, splitValue: 2500 },
      { participantId: 'bob', assigned: 76, covered: 23, personal: 53, splitValue: 7500 },
    ])
    expect(statement.counterparts).toEqual([{
      participantId: 'bob', sent: 0, received: 10, trackedToPay: 0, trackedToReceive: 20,
      suggestedToPay: 0, suggestedToReceive: 23,
    }])
    expect(statement.totals).toEqual({ expenseCost: 101, assigned: 25, covered: 7, toPay: 0, toReceive: 43 })
    expect(statement.payments).toEqual([expect.objectContaining({ direction: 'received', participantId: 'bob', amount: 10, method: 'Cash', notes: 'First payment' })])
  })

  it('includes payer-only expenses, excluded participants, multiple payers and fully paid history', () => {
    const splitInputs = [{ participantId: 'bob', value: 7500 }, { participantId: 'cara', value: 2500 }]
    const changed: Expense = {
      ...expense, splitMethod: 'custom', splitInputs,
      shares: splitExpense(10000, 'custom', splitInputs),
      payers: [{ participantId: 'alice', amount: 6000 }, { participantId: 'cara', amount: 4000 }],
    }
    const settlement: Settlement = {
      id: 's1', tripId: trip.id, fromId: 'bob', toId: 'alice', amount: 6000, createdAt: trip.createdAt,
      payments: [{ id: 'p1', date: trip.startDate, amount: 6000, method: 'Bank transfer', notes: '' }],
    }
    const statement = buildParticipantStatement(participants, [changed], [settlement], 'alice')
    expect(statement.expenseLines[0]).toMatchObject({ paid: 6000, assigned: 0, personal: 0 })
    expect(statement.expenseLines[0].division.map(s => s.participantId)).toEqual(['bob', 'cara'])
    expect(statement.balance.remaining).toBe(0)
    expect(statement.counterparts[0]).toMatchObject({ participantId: 'bob', received: 6000, trackedToReceive: 0, suggestedToReceive: 0 })
    expect(statement.totals.toReceive).toBe(0)
    expect(statement.payments).toHaveLength(1)
  })

  it('reconciles both directions without claiming that netted transfers are expense-level debts', () => {
    const settlements: Settlement[] = [{
      id: 's1', tripId: trip.id, fromId: 'alice', toId: 'bob', amount: 1000, createdAt: trip.createdAt,
      payments: [{ id: 'p1', date: trip.startDate, amount: 200, method: 'Cash', notes: '' }],
    }]
    for (const person of participants) {
      const statement = buildParticipantStatement(participants, [expense], settlements, person.id)
      expect(safeSum([statement.totals.toReceive, -statement.totals.toPay])).toBe(statement.balance.remaining)
      expect(safeSum(statement.expenseLines.map(line => line.personal))).toBe(statement.balance.share)
      expect(safeSum(statement.payments.filter(p => p.direction === 'sent').map(p => p.amount))).toBe(statement.balance.paymentsSent)
      expect(safeSum(statement.payments.filter(p => p.direction === 'received').map(p => p.amount))).toBe(statement.balance.paymentsReceived)
    }
    expect(buildParticipantStatement(participants, [expense], settlements, 'alice').totals.toPay).toBe(800)
    expect(buildParticipantStatement(participants, [expense], settlements, 'alice').balance).toEqual(calculateBalances(participants, [expense], settlements)[0])
  })

  it('handles empty histories and rejects an unknown participant', () => {
    const statement = buildParticipantStatement(participants, [], [], 'alice')
    expect(statement.expenseLines).toEqual([])
    expect(statement.counterparts).toEqual([])
    expect(statement.payments).toEqual([])
    expect(statement.balance.remaining).toBe(0)
    expect(() => buildParticipantStatement(participants, [], [], 'missing')).toThrow('Participant not found')
  })
})
