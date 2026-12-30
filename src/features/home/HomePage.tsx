import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Plus } from 'lucide-react'
import { useLaagStore } from '../../stores/useLaagStore'
import { Button } from '../../components/ui/button'
import { EmptyState, PageHeading } from '../../components/common'
import { TripCard } from '../trips/TripsPage'
import { TripForm } from '../trips/TripForm'

export function HomePage() {
  const data = useLaagStore(s => s.data)
  const [creating, setCreating] = useState(false)
  const navigate = useNavigate()
  const trips = [...data.trips].filter(t => t.status !== 'archived').sort((a,b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3)
  return <><PageHeading className="home-page-heading" eyebrow="YOUR TRAVEL DASHBOARD" title="Your trips" description="Plan the trip. Keep the details simple." action={<Button onClick={() => setCreating(true)}><Plus />New trip</Button>} />
    <div className="home-stats" aria-label="Travel overview"><span><strong>{data.trips.length}</strong> trips</span><i /><span><strong>{data.participants.filter(p => p.active).length}</strong> travelers</span><i /><span><strong>{data.expenses.length}</strong> expenses</span></div>
    <div className="section-heading"><div><h2>Recent trips</h2><p className="muted">Pick up where you left off.</p></div><Button asChild variant="ghost"><Link to="/trips">All trips<ArrowRight /></Link></Button></div>
    {trips.length ? <div className="trip-grid">{trips.map(t => <TripCard key={t.id} trip={t} />)}</div> : <EmptyState title="A fresh start for your next trip" description="No sample data. Just a clean slate for real adventures." action={<Button variant="outline" onClick={() => setCreating(true)}><Plus />Create your first trip</Button>} />}
    {creating && <TripForm onClose={() => setCreating(false)} onSaved={id => navigate(`/trips/${id}`)} />}
  </>
}
