import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { useLaagStore } from '../../stores/useLaagStore'
import { budgetSummary } from '../../domain/finance'
import { formatMoney, safeSum } from '../../domain/money'
import { Card } from '../../components/ui/card'
import { EmptyState, PageHeading, Progress } from '../../components/common'
import type { Currency } from '../../types/models'

export function InsightsPage() {
  const { trips, expenses } = useLaagStore(s => s.data)
  const groups = [...new Set(trips.map(t => t.currency))]
  const totals = (currency: Currency) => {
    const ids = new Set(trips.filter(t => t.currency === currency).map(t => t.id))
    return { spent: safeSum(expenses.filter(e => ids.has(e.tripId)).map(e => e.amount)), budget: safeSum(trips.filter(t => t.currency === currency).map(t => t.budget)) }
  }
  return <><PageHeading eyebrow="THE BIGGER PICTURE" title="Travel insights" description="A thoughtful look at your spending. Currencies are never mixed or converted." />
    {!trips.length ? <EmptyState title="Your insights are on the way" description="Create a trip and record expenses to see real spending trends." /> : <><div className="stats-grid">{groups.map(currency => { const t = totals(currency); return <Card className="metric" key={currency}><p className="eyebrow">{currency} · ALL TRIPS</p><strong>{formatMoney(t.spent, currency)}</strong><p className="muted">spent of {formatMoney(t.budget, currency)} planned</p><Progress label={`${currency} overall budget utilization`} value={t.budget ? t.spent / t.budget : 0} warning={t.spent > t.budget} /></Card> })}</div>
      <Card className="panel"><h2>Spending by adventure</h2>{trips.map(trip => { const budget = budgetSummary(trip.budget, expenses.filter(e => e.tripId === trip.id)); return <Link className="insight-row" key={trip.id} to={`/trips/${trip.id}`}><div><strong>{trip.name}</strong><p className="muted">{trip.destination} · {trip.status}</p></div><div><strong>{formatMoney(budget.spent, trip.currency)}</strong><p className={budget.remaining < 0 ? 'negative' : 'muted'}>{formatMoney(budget.remaining, trip.currency)} remaining</p></div><ArrowUpRight size={20} /></Link> })}</Card></>}
  </>
}
