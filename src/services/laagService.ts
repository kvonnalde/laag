import { DexieStorageAdapter } from '../database/dexie'
import { splitExpense, paidAmount, calculateBalances, untrackedRecommendations, type Recommendation } from '../domain/finance'
import { LaagRepository } from '../repositories/laagRepository'
import { backupSchema, type Trip, type Participant, type Expense, type Settlement, type Payment, type Snapshot } from '../types/models'
import { validateSnapshot } from '../domain/validation'

export const newId = () => crypto.randomUUID()
export const today = () => new Date().toLocaleDateString('en-CA')
const now = () => new Date().toISOString()

export class LaagService {
  private readonly repository: LaagRepository
  constructor(repository: LaagRepository) { this.repository = repository }
  read = () => this.repository.read()

  saveTrip(input: Omit<Trip, 'createdAt' | 'updatedAt'>) {
    return this.repository.mutate(data => {
      const existing = data.trips.find(t => t.id === input.id)
      if (existing && existing.currency !== input.currency && (data.expenses.some(e => e.tripId === input.id) || data.settlements.some(s => s.tripId === input.id))) {
        throw new Error('Currency cannot change after financial records exist.')
      }
      const trip: Trip = { ...input, createdAt: existing?.createdAt ?? now(), updatedAt: now() }
      data.trips = [...data.trips.filter(t => t.id !== trip.id), trip]
    })
  }
  deleteTrip(id: string) {
    return this.repository.mutate(data => {
      data.trips = data.trips.filter(t => t.id !== id)
      data.participants = data.participants.filter(p => p.tripId !== id)
      data.expenses = data.expenses.filter(e => e.tripId !== id)
      data.settlements = data.settlements.filter(s => s.tripId !== id)
    })
  }
  saveParticipant(participant: Participant) {
    return this.repository.mutate(data => {
      data.participants = [...data.participants.filter(p => p.id !== participant.id), participant]
    })
  }
  deleteParticipant(id: string) {
    return this.repository.mutate(data => {
      if (data.expenses.some(e => [...e.payers, ...e.shares].some(a => a.participantId === id)) ||
        data.settlements.some(s => s.fromId === id || s.toId === id)) {
        throw new Error('This participant has financial history. Deactivate them instead.')
      }
      data.participants = data.participants.filter(p => p.id !== id)
    })
  }
  saveExpense(input: Omit<Expense, 'shares' | 'createdAt' | 'updatedAt'>) {
    return this.repository.mutate(data => {
      const existing = data.expenses.find(e => e.id === input.id)
      const expense: Expense = { ...input, shares: splitExpense(input.amount, input.splitMethod, input.splitInputs),
        createdAt: existing?.createdAt ?? now(), updatedAt: now() }
      data.expenses = [...data.expenses.filter(e => e.id !== expense.id), expense]
    })
  }
  deleteExpense(id: string) {
    return this.repository.mutate(data => { data.expenses = data.expenses.filter(e => e.id !== id) })
  }
  trackSettlement(tripId: string, recommendation: Recommendation) {
    return this.repository.mutate(data => {
      const participants = data.participants.filter(p => p.tripId === tripId)
      const expenses = data.expenses.filter(e => e.tripId === tripId)
      const settlements = data.settlements.filter(s => s.tripId === tripId)
      const available = untrackedRecommendations(calculateBalances(participants, expenses, settlements), settlements)
      if (!available.some(r => r.fromId === recommendation.fromId && r.toId === recommendation.toId && r.amount === recommendation.amount)) {
        throw new Error('This recommendation has changed. Refresh and try again.')
      }
      data.settlements.push({ ...recommendation, id: newId(), tripId, payments: [], createdAt: now() })
    })
  }
  addPayment(settlementId: string, payment: Omit<Payment, 'id'>) {
    return this.repository.mutate(data => {
      const settlement = data.settlements.find(s => s.id === settlementId)
      if (!settlement) throw new Error('Settlement not found.')
      if (payment.amount > settlement.amount - paidAmount(settlement)) throw new Error('Payment exceeds the remaining settlement amount.')
      settlement.payments.push({ ...payment, id: newId() })
    })
  }
  deleteSettlement(id: Settlement['id']) {
    return this.repository.mutate(data => {
      if (data.settlements.find(s => s.id === id)?.payments.length) throw new Error('Settlements with payment history cannot be deleted.')
      data.settlements = data.settlements.filter(s => s.id !== id)
    })
  }
  exportBackup(data: Snapshot) {
    return JSON.stringify({ app: 'LAAG', version: 1, exportedAt: now(), data: validateSnapshot(data) }, null, 2)
  }
  parseBackup(text: string): Snapshot {
    if (text.length > 20_000_000) throw new Error('Backup exceeds the 20 MB import limit.')
    return validateSnapshot(backupSchema.parse(JSON.parse(text)).data)
  }
  importBackup(incoming: Snapshot, mode: 'merge' | 'replace') {
    const validated = validateSnapshot(incoming)
    return this.repository.mutate(data => {
      if (mode === 'replace') return validated
      for (const key of ['trips', 'participants', 'expenses', 'settlements'] as const) {
        const ids = new Set(data[key].map(row => row.id))
        if (validated[key].some(row => ids.has(row.id))) throw new Error('Backup contains existing IDs. Merge was cancelled; no data was changed. Use replace to restore this backup.')
      }
      return {
        trips: [...data.trips, ...validated.trips],
        participants: [...data.participants, ...validated.participants],
        expenses: [...data.expenses, ...validated.expenses],
        settlements: [...data.settlements, ...validated.settlements],
      }
    })
  }
}

export const laagService = new LaagService(new LaagRepository(new DexieStorageAdapter()))
