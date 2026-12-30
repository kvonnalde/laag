import type { StorageAdapter } from '../database/adapter'
import { validateSnapshot } from '../domain/validation'
import type { Snapshot } from '../types/models'

export class LaagRepository {
  private queue: Promise<unknown> = Promise.resolve()
  private readonly adapter: StorageAdapter
  constructor(adapter: StorageAdapter) { this.adapter = adapter }

  async read(): Promise<Snapshot> {
    await this.queue
    return validateSnapshot(await this.adapter.read())
  }

  mutate(change: (data: Snapshot) => Snapshot | void): Promise<Snapshot> {
    const action = this.queue.then(async () => {
      return this.adapter.update(current => {
        const validated = validateSnapshot(current)
        return validateSnapshot(change(validated) ?? validated)
      })
    })
    // The caller receives the failure; the queue must still accept subsequent work.
    this.queue = action.then(() => undefined, () => undefined)
    return action
  }
}
