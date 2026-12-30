import { describe, expect, it } from 'vitest'
import { budgetSummary, calculateBalances, explainSettlement, paidAmount, paymentStatus, personalExpenseShares, recommendSettlements, splitExpense, untrackedRecommendations } from './finance'
import { currencyDigits, formatMoney, parseMoney, parseDecimal, safeSum } from './money'
import { expense, fixture, participants, trip } from '../tests/fixtures'
import { tripBudgetPayerId, type Settlement } from '../types/models'

describe('integer financial engine', () => {
  it('conserves every minor unit with deterministic equal rounding', () => {
    const shares = splitExpense(100, 'equal', participants.map(p => ({ participantId: p.id, value: 1 })))
    expect(shares.map(s => s.amount)).toEqual([34, 33, 33])
    expect(safeSum(shares.map(s => s.amount))).toBe(100)
  })
  it('supports custom amounts and excluded participants', () => {
    expect(splitExpense(100, 'custom', [{ participantId: 'alice', value: 80 }, { participantId: 'bob', value: 20 }])).toEqual([{ participantId: 'alice', amount: 80 }, { participantId: 'bob', amount: 20 }])
    expect(() => splitExpense(100, 'custom', [{ participantId: 'alice', value: 99 }])).toThrow('equal')
  })
  it('uses largest remainders for percentage and weighted splits', () => {
    expect(splitExpense(101, 'percentage', [{ participantId: 'alice', value: 2500 }, { participantId: 'bob', value: 7500 }]).map(s => s.amount)).toEqual([25, 76])
    expect(splitExpense(100, 'shares', [{ participantId: 'alice', value: 1 }, { participantId: 'bob', value: 2 }]).map(s => s.amount)).toEqual([33, 67])
    expect(() => splitExpense(100, 'percentage', [{ participantId: 'alice', value: 9999 }])).toThrow('100%')
  })
  it('rejects invalid, duplicate and empty splits', () => {
    expect(() => splitExpense(0, 'equal', [])).toThrow()
    expect(() => splitExpense(100, 'equal', [])).toThrow()
    expect(() => splitExpense(100, 'equal', [{ participantId: 'a', value: 1 }, { participantId: 'a', value: 1 }])).toThrow('unique')
    expect(() => splitExpense(100, 'shares', [{ participantId: 'a', value: 0 }])).toThrow('positive')
    expect(() => splitExpense(100, 'shares', [{ participantId: 'a', value: -1 }])).toThrow('non-negative')
  })
  it('conserves large values without floating point multiplication', () => {
    const amount = Number.MAX_SAFE_INTEGER - 100
    const result = splitExpense(amount, 'shares', [{ participantId: 'a', value: 1000000 }, { participantId: 'b', value: 3000000 }, { participantId: 'c', value: 7000000 }])
    expect(safeSum(result.map(s => s.amount))).toBe(amount)
    expect(() => safeSum([Number.MAX_SAFE_INTEGER, 1])).toThrow('safe integer')
  })
  it('calculates multiple payers, unequal shares and inactive histories', () => {
    const changed = { ...expense, amount: 10000, payers: [{ participantId: 'alice', amount: 6000 }, { participantId: 'bob', amount: 4000 }], shares: [{ participantId: 'bob', amount: 7500 }, { participantId: 'cara', amount: 2500 }] }
    const balances = calculateBalances(participants.map(p => ({ ...p, active: false })), [changed], [])
    expect(balances.map(b => b.net)).toEqual([6000, -3500, -2500])
    expect(recommendSettlements(balances)).toEqual([{ fromId: 'bob', toId: 'alice', amount: 3500 }, { fromId: 'cara', toId: 'alice', amount: 2500 }])
  })
  it('covers budget-paid expense shares proportionally without assigning the fund to a person', () => {
    const funded = {
      ...expense,
      payers: [{ participantId: 'alice', amount: 8000 }, { participantId: tripBudgetPayerId, amount: 2000 }],
      shares: [{ participantId: 'alice', amount: 5000 }, { participantId: 'bob', amount: 3000 }, { participantId: 'cara', amount: 2000 }],
    }
    expect(personalExpenseShares(funded)).toEqual([
      { participantId: 'alice', amount: 4000 },
      { participantId: 'bob', amount: 2400 },
      { participantId: 'cara', amount: 1600 },
    ])
    const balances = calculateBalances(participants, [funded], [])
    expect(balances.map(b => b.paid)).toEqual([8000, 0, 0])
    expect(balances.map(b => b.share)).toEqual([4000, 2400, 1600])
    expect(safeSum(balances.map(b => b.net))).toBe(0)
    const fullyFunded = { ...funded, payers: [{ participantId: tripBudgetPayerId, amount: 10000 }] }
    expect(calculateBalances(participants, [fullyFunded], []).every(b => b.net === 0)).toBe(true)
  })
  it('does not mark pending recommendations paid; accounts for partial and full payments', () => {
    const pending: Settlement = { id: 's', tripId: trip.id, fromId: 'bob', toId: 'alice', amount: 3333, payments: [], createdAt: trip.createdAt }
    expect(paymentStatus(pending)).toBe('pending')
    const original = calculateBalances(participants, [expense], [pending])
    expect(original.map(b => b.remaining)).toEqual([6666, -3333, -3333])
    expect(untrackedRecommendations(original, [pending])).toEqual([{ fromId: 'cara', toId: 'alice', amount: 3333 }])
    const partial = { ...pending, payments: [{ id: 'p', amount: 1000, date: '2026-12-02', method: 'Cash', notes: '' }] }
    expect(paidAmount(partial)).toBe(1000)
    expect(paymentStatus(partial)).toBe('partial')
    const balances = calculateBalances(participants, [expense], [partial])
    expect(balances.map(b => b.remaining)).toEqual([5666, -2333, -3333])
    expect(untrackedRecommendations(balances, [partial])).toEqual([{ fromId: 'cara', toId: 'alice', amount: 3333 }])
    expect(paymentStatus({ ...partial, payments: [{ ...partial.payments[0], amount: 3333 }] })).toBe('paid')
  })
  it('explains why a person owes another with expense lines and prior obligation offsets', () => {
    const pending: Settlement = { id: 's1', tripId: trip.id, fromId: 'bob', toId: 'cara', amount: 1000, payments: [], createdAt: trip.createdAt }
    const explanation = explainSettlement(participants, [expense], [pending], 'bob', 'alice')
    const bob = explanation.participants.find(p => p.participantId === 'bob')!
    const alice = explanation.participants.find(p => p.participantId === 'alice')!
    expect(bob).toMatchObject({
      contribution: 0, expenseShare: 3333, paymentsSent: 0, paymentsReceived: 0,
      balanceAfterPayments: -3333, openSent: 1000, openReceived: 0, availableBalance: -2333,
    })
    expect(alice).toMatchObject({ contribution: 10000, expenseShare: 3334, balanceAfterPayments: 6666, availableBalance: 6666 })
    expect(explanation.relatedExpenses).toEqual([expect.objectContaining({
      name: 'Dinner', fromPaid: 0, fromShare: 3333, toPaid: 10000, toShare: 3334,
      payers: [{ participantId: 'alice', participantName: 'Alice', amount: 10000 }],
    })])
    expect(explanation.openSettlements).toEqual([expect.objectContaining({ fromName: 'Bob', toName: 'Cara', amount: 1000, paid: 0, remaining: 1000 })])
  })
  it('settles random balanced ledgers to zero using actual transfers', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const entries = [seed * 101, -seed * 23, -seed * 78].map((remaining, i) => ({ participantId: String(i), remaining }))
      const transfers = recommendSettlements(entries)
      for (const transfer of transfers) {
        entries.find(b => b.participantId === transfer.fromId)!.remaining += transfer.amount
        entries.find(b => b.participantId === transfer.toId)!.remaining -= transfer.amount
      }
      expect(entries.every(b => b.remaining === 0)).toBe(true)
    }
    expect(() => recommendSettlements([{ participantId: 'a', remaining: 1 }])).toThrow('zero')
  })
  it('warns at exactly 80%, at exceeded budget, and for spending without a budget', () => {
    expect(budgetSummary(12500, [expense]).warning).toBe('approaching')
    expect(budgetSummary(9999, [expense]).warning).toBe('exceeded')
    expect(budgetSummary(0, [expense]).warning).toBe('exceeded')
    expect(budgetSummary(10000, []).warning).toBe('healthy')
    expect(budgetSummary(20000, fixture().expenses).categories).toEqual([{ category: 'Food & drinks', amount: 10000 }])
  })
})
describe('currency parsing', () => {
  it('supports 0, 2 and 3 decimal currencies exactly', () => {
    expect(parseMoney('1.01', 'PHP')).toBe(101)
    expect(parseMoney('123', 'JPY')).toBe(123)
    expect(parseMoney('1.001', 'KWD')).toBe(1001)
    expect(currencyDigits('JPY')).toBe(0)
    expect(parseDecimal('33.33', 2)).toBe(3333)
    expect(parseDecimal('2', 0)).toBe(2)
    expect(formatMoney(101, 'PHP')).toContain('1.01')
  })
  it('rejects excess precision, exponents, negative amounts and unsafe integers', () => {
    for (const value of ['1.001', '-1', '1e2', 'NaN', '', '1,000', '9007199254740992']) expect(() => parseMoney(value, 'PHP')).toThrow()
    expect(() => parseMoney('1.5', 'JPY')).toThrow()
  })
})
