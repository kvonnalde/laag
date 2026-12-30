import Dexie, { type Table } from 'dexie'
import type { Expense, Participant, Settlement, Snapshot, Trip } from '../types/models'
import type { StorageAdapter } from './adapter'

export class LaagDatabase extends Dexie {
  trips!: Table<Trip, string>
  participants!: Table<Participant, string>
  expenses!: Table<Expense, string>
  settlements!: Table<Settlement, string>
  constructor(name = 'laag') {
    super(name)
    this.version(1).stores({
      trips: 'id, status, startDate',
      participants: 'id, tripId',
      expenses: 'id, tripId, date, category',
      settlements: 'id, tripId, fromId, toId',
    })
  }
}

export class DexieStorageAdapter implements StorageAdapter {
  private readonly db: LaagDatabase
  constructor(db: LaagDatabase = new LaagDatabase()) { this.db = db }
  read(): Promise<Snapshot> {
    return this.db.transaction('r', this.db.tables, async () => ({
      trips: await this.db.trips.toArray(),
      participants: await this.db.participants.toArray(),
      expenses: await this.db.expenses.toArray(),
      settlements: await this.db.settlements.toArray(),
    }))
  }
  async update(change: (current: Snapshot) => Snapshot): Promise<Snapshot> {
    return this.db.transaction('rw', this.db.tables, async () => {
      const data = change({
        trips: await this.db.trips.toArray(), participants: await this.db.participants.toArray(),
        expenses: await this.db.expenses.toArray(), settlements: await this.db.settlements.toArray(),
      })
      await Promise.all(this.db.tables.map(table => table.clear()))
      await this.db.trips.bulkPut(data.trips)
      await this.db.participants.bulkPut(data.participants)
      await this.db.expenses.bulkPut(data.expenses)
      await this.db.settlements.bulkPut(data.settlements)
      return data
    })
  }
}
