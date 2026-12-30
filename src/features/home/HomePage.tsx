import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Compass, Plus, ShieldCheck, Users, Wallet } from 'lucide-react'
import { useLaagStore } from '../../stores/useLaagStore'
import { Button } from '../../components/ui/button'
import { Card } from '../../components/ui/card'
import { EmptyState, PageHeading } from '../../components/common'
import { TripCard } from '../trips/TripsPage'
import { TripForm } from '../trips/TripForm'

export function HomePage() {
  const data = useLaagStore(s => s.data)
  const [creating, setCreating] = useState(false)
  const navigate = useNavigate()
  const trips = [...data.trips].filter(t => t.status !== 'archived').sort((a,b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3)
  return <><PageHeading eyebrow="LESS MATH. MORE MEMORIES." title="Good trips start with peace of mind." description="Your adventures, your people, your money. Beautifully organized." />
    <section className="hero"><div><span className="hero-pill"><ShieldCheck size={15} />Offline. Private. Always yours.</span><h2>Travel together.<br /><span>Settle simply.</span></h2><p>From the first coffee to the last ride home,<br className="desktop-only" /> keep your group’s expenses in one happy place.</p><Button className="hero-button" onClick={() => setCreating(true)}><Plus />Plan a new trip<ArrowRight size={16} /></Button></div><div className="hero-visual"><img src="/logo.png" alt="LAAG travel wallet logo" /><span className="floating-note"><Wallet size={18} />Small details. Great adventures.</span></div></section>
    <div className="stats-grid"><Card className="stat-card"><span className="stat-icon"><Compass /></span><div><p className="muted">Your adventures</p><strong>{data.trips.length}</strong></div></Card><Card className="stat-card"><span className="stat-icon mint"><Users /></span><div><p className="muted">Travel companions</p><strong>{data.participants.filter(p => p.active).length}</strong><small className="muted"> across trips</small></div></Card><Card className="stat-card"><span className="stat-icon amber"><Wallet /></span><div><p className="muted">Expenses recorded</p><strong>{data.expenses.length}</strong></div></Card></div>
    <div className="section-heading"><div><h2>Recent adventures</h2><p className="muted">Pick up where you left off.</p></div><Button asChild variant="ghost"><Link to="/trips">All trips<ArrowRight /></Link></Button></div>
    {trips.length ? <div className="trip-grid">{trips.map(t => <TripCard key={t.id} trip={t} />)}</div> : <EmptyState title="A fresh start for your next trip" description="No sample data. Just a clean slate for real adventures." action={<Button variant="outline" onClick={() => setCreating(true)}><Plus />Create your first trip</Button>} />}
    <div className="privacy-footer"><ShieldCheck size={18} /><span>No sign-ups. No servers. Your data stays on this device.</span></div>
    {creating && <TripForm onClose={() => setCreating(false)} onSaved={id => navigate(`/trips/${id}`)} />}
  </>
}
