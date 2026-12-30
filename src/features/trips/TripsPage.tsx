import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight, CalendarDays, MapPin, Plus, Users } from 'lucide-react'
import { useLaagStore } from '../../stores/useLaagStore'
import { budgetSummary } from '../../domain/finance'
import { formatMoney } from '../../domain/money'
import { Button } from '../../components/ui/button'
import { Card } from '../../components/ui/card'
import { EmptyState, PageHeading, Progress } from '../../components/common'
import { TripForm } from './TripForm'
import type { Trip } from '../../types/models'

export function TripCard({ trip }: { trip: Trip }) {
  const data = useLaagStore(s => s.data)
  const budget = budgetSummary(trip.budget, data.expenses.filter(e => e.tripId === trip.id))
  return <Link to={`/trips/${trip.id}`} className="trip-card-link"><Card className="trip-card">
    <div className="trip-card-top"><span className="destination-art"><MapPin size={30} /></span><span className={`status ${trip.status}`}>{trip.status}</span></div>
    <div className="trip-card-body"><p className="eyebrow">{trip.destination}</p><div className="row-between"><h3>{trip.name}</h3><ArrowUpRight size={20} /></div>
      <p className="meta"><CalendarDays size={15} />{trip.startDate} — {trip.endDate}</p><p className="meta"><Users size={15} />{data.participants.filter(p => p.tripId === trip.id).length} participants</p>
      <div className="row-between budget-label"><span className="muted">Spent / budget</span><strong>{formatMoney(budget.spent, trip.currency)}</strong></div>
      <Progress value={budget.utilization} warning={budget.warning !== 'healthy'} label={`${trip.name} budget utilization`} />
      <div className="row-between"><small className="muted">{formatMoney(trip.budget, trip.currency)} budget</small><small className={budget.remaining < 0 ? 'negative' : 'positive'}>{budget.remaining < 0 ? 'Over budget' : `${Math.round(budget.utilization * 100)}% used`}</small></div>
    </div></Card></Link>
}

export function TripsPage() {
  const trips = useLaagStore(s => s.data.trips)
  const [creating, setCreating] = useState(false)
  const [filter, setFilter] = useState('all')
  const navigate = useNavigate()
  const visible = [...trips].filter(t => filter === 'all' || t.status === filter).sort((a,b) => b.startDate.localeCompare(a.startDate))
  const create = <Button onClick={() => setCreating(true)}><Plus />New trip</Button>
  return <><PageHeading eyebrow="MAKE ROOM FOR ADVENTURE" title="Your trips" description="Every adventure, all in one place." action={create} />
    <div className="filter-row" aria-label="Filter trips">{['all', 'planned', 'active', 'completed', 'archived'].map(s => <Button key={s} variant={filter === s ? 'default' : 'ghost'} onClick={() => setFilter(s)}>{s === 'all' ? 'All trips' : s}</Button>)}</div>
    {visible.length ? <div className="trip-grid">{visible.map(t => <TripCard key={t.id} trip={t} />)}</div> : <EmptyState title="The next adventure starts here" description="Create a trip, invite your people (no accounts needed), and keep every expense in sync." action={create} />}
    {creating && <TripForm onClose={() => setCreating(false)} onSaved={id => navigate(`/trips/${id}`)} />}
  </>
}
