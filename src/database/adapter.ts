import type { Snapshot } from '../types/models'

export interface StorageAdapter {
  read(): Promise<Snapshot>
  update(change: (current: Snapshot) => Snapshot): Promise<Snapshot>
}
