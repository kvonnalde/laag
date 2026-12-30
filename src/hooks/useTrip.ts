import { useLaagStore } from '../stores/useLaagStore'
import { budgetSummary, calculateBalances, untrackedRecommendations } from '../domain/finance'

export function useTrip(tripId: string) {
  const data = useLaagStore(s => s.data)
  const trip = data.trips.find(t => t.id === tripId)
  const participants = data.participants.filter(p => p.tripId === tripId)
  const expenses = data.expenses.filter(e => e.tripId === tripId).sort((a,b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const settlements = data.settlements.filter(s => s.tripId === tripId)
  const balances = calculateBalances(participants, expenses, settlements)
  return { trip, participants, expenses, settlements, balances,
    recommendations: untrackedRecommendations(balances, settlements), budget: budgetSummary(trip?.budget ?? 0, expenses),
    participantName: (id: string) => participants.find(p => p.id === id)?.name ?? 'Unknown participant' }
}
