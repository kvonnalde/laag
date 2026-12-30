import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate, useParams } from 'react-router-dom'
import { Archive, ArrowLeft, ArrowLeftRight, CalendarDays, FileText, LayoutDashboard, MapPin, Pencil, ReceiptText, Scale, Trash2, UsersRound } from 'lucide-react'
import { useTrip } from '../../hooks/useTrip'
import { laagService } from '../../services/laagService'
import { useLaagStore } from '../../stores/useLaagStore'
import { Button } from '../../components/ui/button'
import { ConfirmDialog, PageHeading } from '../../components/common'
import { TripForm } from './TripForm'
import { BudgetPanel } from '../budgets/BudgetPanel'
import { ExpensesPanel } from '../expenses/ExpensesPanel'
import { ParticipantsPanel } from '../participants/ParticipantsPanel'
import { BalancesPanel } from '../balances/BalancesPanel'
import { SettlementsPanel } from '../settlements/SettlementsPanel'
import { ReportsPanel } from '../reports/ReportsPanel'

const workspaceTabs = [
  { label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
  { label: 'Expenses', shortLabel: 'Expenses', icon: ReceiptText },
  { label: 'Participants', shortLabel: 'Crew', icon: UsersRound },
  { label: 'Balances', shortLabel: 'Balances', icon: Scale },
  { label: 'Settlements', shortLabel: 'Settle', icon: ArrowLeftRight },
  { label: 'Reports', shortLabel: 'Reports', icon: FileText },
]

export function TripWorkspace() {
  const { tripId = '' } = useParams()
  const { trip } = useTrip(tripId)
  const [editing, setEditing] = useState(false)
  const [removing, setRemoving] = useState(false)
  const run = useLaagStore(s => s.run)
  const busy = useLaagStore(s => s.busy)
  const navigate = useNavigate()
  if (!trip) return <><PageHeading title="Trip not found" description="It may have been removed or restored from a different backup." /><Button asChild><Link to="/trips">Back to trips</Link></Button></>
  return <><Link to="/trips" className="back-link"><ArrowLeft size={16} />All trips</Link><PageHeading eyebrow={trip.status.toUpperCase()} title={trip.name} action={<div className="inline-actions"><Button variant="outline" onClick={() => setEditing(true)}><Pencil />Edit trip</Button>{trip.status !== 'archived' && <Button variant="ghost" disabled={busy} onClick={() => run(() => laagService.saveTrip({ ...trip, status: 'archived' }))}><Archive />Archive</Button>}<Button variant="ghost" size="icon" aria-label="Delete trip" disabled={busy} onClick={() => setRemoving(true)}><Trash2 /></Button></div>} />
    <div className="trip-meta"><span><MapPin size={17} />{trip.destination}</span><span><CalendarDays size={17} />{trip.startDate} — {trip.endDate}</span><span>{trip.currency}</span></div>
    <nav className="workspace-tabs" aria-label="Trip workspace">{workspaceTabs.map(({ label, shortLabel, icon: Icon }) => <NavLink key={label} aria-label={label} end={label === 'Overview'} to={label === 'Overview' ? `/trips/${trip.id}` : `/trips/${trip.id}/${label.toLowerCase()}`}><span className="workspace-icon"><Icon size={18} aria-hidden="true" /></span><span className="workspace-label">{label}</span><span className="workspace-short-label" aria-hidden="true">{shortLabel}</span></NavLink>)}</nav>
    <Outlet />
    {editing && <TripForm trip={trip} onClose={() => setEditing(false)} />}
    {removing && <ConfirmDialog title={`Delete ${trip.name}?`} description="This permanently removes the trip, participants, expenses and payment history from this device. Export a backup first if you need to keep them." onClose={() => setRemoving(false)} onConfirm={async () => { const success = await run(() => laagService.deleteTrip(trip.id)); if (success) navigate('/trips'); return success }} />}
  </>
}
export function TripPanel({ panel }: { panel: 'overview' | 'expenses' | 'participants' | 'balances' | 'settlements' | 'reports' }) {
  const { tripId = '' } = useParams()
  const panels = { overview: BudgetPanel, expenses: ExpensesPanel, participants: ParticipantsPanel, balances: BalancesPanel, settlements: SettlementsPanel, reports: ReportsPanel }
  const Panel = panels[panel]
  return <Panel tripId={tripId} />
}
