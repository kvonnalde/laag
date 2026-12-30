import { create } from 'zustand'
import { emptySnapshot, type Snapshot } from '../types/models'
import { laagService } from '../services/laagService'

interface LaagState {
  data: Snapshot
  ready: boolean
  busy: boolean
  error: string | null
  initialize(): Promise<void>
  run(action: () => Promise<Snapshot>): Promise<boolean>
  clearError(): void
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected error occurred. Please try again.'
}
export const useLaagStore = create<LaagState>((set, get) => ({
  data: emptySnapshot(), ready: false, busy: false, error: null,
  async initialize() {
    try { set({ data: await laagService.read(), ready: true, error: null }) }
    catch (error) { set({ error: `Could not open local storage: ${errorMessage(error)}`, ready: false }) }
  },
  async run(action) {
    if (get().busy) return false
    set({ busy: true, error: null })
    try { set({ data: await action() }); return true }
    catch (error) { set({ error: errorMessage(error) }); return false }
    finally { set({ busy: false }) }
  },
  clearError() { set({ error: null }) },
}))
