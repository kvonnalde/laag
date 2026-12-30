import { afterEach, describe, expect, it } from 'vitest'
import { DexieStorageAdapter, LaagDatabase } from '../database/dexie'
import { LaagRepository } from '../repositories/laagRepository'
import { LaagService } from './laagService'
import { fixture, participants, trip } from '../tests/fixtures'
import { calculateBalances, untrackedRecommendations } from '../domain/finance'
import { validateSnapshot } from '../domain/validation'
import { emptySnapshot, tripBudgetPayerId } from '../types/models'

const databases: LaagDatabase[] = []
function setup() {
  const db = new LaagDatabase(`test-${crypto.randomUUID()}`)
  databases.push(db)
  const repository = new LaagRepository(new DexieStorageAdapter(db))
  return { db, repository, service: new LaagService(repository) }
}
afterEach(async () => { await Promise.all(databases.splice(0).map(db => db.delete())) })

describe('storage, services and backup', () => {
  it('persists and restores data across database instances', async () => {
    const { db, service } = setup()
    await service.importBackup(fixture(), 'replace')
    const second = new LaagDatabase(db.name)
    databases.push(second)
    expect(await new LaagService(new LaagRepository(new DexieStorageAdapter(second))).read()).toEqual(fixture())
  })
  it('serializes concurrent writes without losing participants, including separate connections', async () => {
    const { db, service } = setup()
    await service.saveTrip(trip)
    const second = new LaagDatabase(db.name)
    databases.push(second)
    const other = new LaagService(new LaagRepository(new DexieStorageAdapter(second)))
    await Promise.all(participants.map((p, i) => (i % 2 ? other : service).saveParticipant(p)))
    expect((await service.read()).participants).toHaveLength(3)
  })
  it('rejects referenced participant removal and allows deactivation without losing balances', async () => {
    const { service } = setup()
    await service.importBackup(fixture(), 'replace')
    await expect(service.deleteParticipant('alice')).rejects.toThrow('history')
    await service.saveParticipant({ ...participants[0], active: false })
    expect((await service.read()).participants[0].active).toBe(false)
    expect((await service.read()).expenses).toHaveLength(1)
  })
  it('locks currency once records exist and deletes trips with dependent records', async () => {
    const { service } = setup()
    await service.importBackup(fixture(), 'replace')
    await expect(service.saveTrip({ ...trip, currency: 'USD' })).rejects.toThrow('Currency')
    await service.deleteTrip(trip.id)
    expect(await service.read()).toEqual(emptySnapshot())
  })
  it('tracks recommendations as pending, rejects duplicate obligations and validates payments', async () => {
    const { service } = setup()
    const data = fixture()
    data.expenses[0].payers = [{ participantId: 'alice', amount: 7000 }, { participantId: 'cara', amount: 3000 }]
    await service.importBackup(data, 'replace')
    const recommendation = untrackedRecommendations(calculateBalances(data.participants, data.expenses, []), [])[0]
    await service.trackSettlement(trip.id, recommendation)
    await expect(service.trackSettlement(trip.id, recommendation)).rejects.toThrow('changed')
    const settlement = (await service.read()).settlements[0]
    expect(settlement.payments).toHaveLength(0)
    expect(settlement.calculation?.participants.find(p => p.participantId === 'bob')).toMatchObject({
      participantName: 'Bob', contribution: 0, expenseShare: 3333, availableBalance: -3333,
    })
    expect(settlement.calculation?.relatedExpenses[0]).toMatchObject({ name: 'Dinner', fromPaid: 0, fromShare: 3333, toPaid: 7000, toShare: 3334 })
    expect(settlement.calculation?.relatedExpenses[0].payers).toEqual([
      { participantId: 'alice', participantName: 'Alice', amount: 7000 },
      { participantId: 'cara', participantName: 'Cara', amount: 3000 },
    ])
    const revised = { ...data.expenses[0], amount: 12000, payers: [{ participantId: 'alice', amount: 12000 }] }
    await service.saveExpense({ ...revised, splitMethod: 'equal', splitInputs: data.participants.map(p => ({ participantId: p.id, value: 1 })) })
    const afterEdit = (await service.read()).settlements[0]
    expect(afterEdit.calculation?.relatedExpenses[0].total).toBe(10000)
    expect(afterEdit.calculation?.participants.find(p => p.participantId === 'bob')?.expenseShare).toBe(3333)
    await service.addPayment(settlement.id, { amount: 1000, date: '2026-12-02', method: 'Cash', notes: 'Partial' })
    await expect(service.addPayment(settlement.id, { amount: 999999, date: '2026-12-02', method: 'Cash', notes: '' })).rejects.toThrow('exceeds')
    await expect(service.deleteSettlement(settlement.id)).rejects.toThrow('history')
    expect((await service.read()).settlements[0].payments).toHaveLength(1)
  })
  it('rejects trip-budget payments beyond the remaining amount but accepts personal payments', async () => {
    const { service } = setup()
    const data = fixture()
    data.trips[0].budget = data.expenses[0].amount
    await service.importBackup(data, 'replace')
    const input = {
      id: 'expense-2', tripId: trip.id, name: 'Extra tickets', amount: 5000,
      category: 'Activities' as const, date: '2026-12-02', description: '',
      payers: [{ participantId: tripBudgetPayerId, amount: 5000 }],
      splitMethod: 'equal' as const, splitInputs: participants.map(p => ({ participantId: p.id, value: 1 })),
    }
    await expect(service.saveExpense(input)).rejects.toThrow('already used up')
    expect((await service.read()).expenses).toHaveLength(1)
    await service.saveExpense({ ...input, payers: [{ participantId: 'alice', amount: 5000 }] })
    expect((await service.read()).expenses).toHaveLength(2)
  })
  it('round trips JSON; rejects invalid dates, totals, duplicates and foreign references', () => {
    const { service } = setup()
    expect(service.parseBackup(service.exportBackup(fixture()))).toEqual(fixture())
    const funded = fixture()
    funded.expenses[0].payers = [{ participantId: tripBudgetPayerId, amount: 2000 }, { participantId: 'alice', amount: 8000 }]
    expect(service.parseBackup(service.exportBackup(funded))).toEqual(funded)
    const invalid = fixture()
    invalid.expenses[0].payers[0].amount--
    expect(() => validateSnapshot(invalid)).toThrow('contributions')
    const foreign = fixture(); foreign.participants[0].tripId = 'missing'
    expect(() => validateSnapshot(foreign)).toThrow('unknown trip')
    const duplicates = fixture(); duplicates.participants.push(duplicates.participants[0])
    expect(() => validateSnapshot(duplicates)).toThrow('Duplicate')
    const dates = fixture(); dates.trips[0].startDate = '2026-02-30'
    expect(() => validateSnapshot(dates)).toThrow('calendar')
    expect(() => service.parseBackup('{"app":"LAAG","version":2}')).toThrow()
  })
  it('preserves existing data on rejected imports and failed mutations; accepts later work', async () => {
    const { service, repository } = setup()
    await service.importBackup(fixture(), 'replace')
    await expect(service.importBackup(fixture(), 'merge')).rejects.toThrow('no data was changed')
    await expect(repository.mutate(data => { data.expenses[0].amount = 1 })).rejects.toThrow()
    expect(await service.read()).toEqual(fixture())
    const distinct = { ...trip, id: 'trip-2' }
    await service.saveTrip(distinct)
    expect((await service.read()).trips).toHaveLength(2)
  })
  it('merges distinct backups without touching existing records', async () => {
    const { service } = setup()
    await service.importBackup(fixture(), 'replace')
    await service.importBackup({ ...emptySnapshot(), trips: [{ ...trip, id: 'trip-2' }] }, 'merge')
    expect((await service.read()).trips).toHaveLength(2)
    expect((await service.read()).expenses).toEqual(fixture().expenses)
  })
})
