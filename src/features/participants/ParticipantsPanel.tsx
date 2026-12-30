import { useState } from 'react'
import { Pencil, Plus, Trash2, UserCheck, UserMinus } from 'lucide-react'
import type { Participant } from '../../types/models'
import { useTrip } from '../../hooks/useTrip'
import { laagService, newId } from '../../services/laagService'
import { useLaagStore } from '../../stores/useLaagStore'
import { formatMoney } from '../../domain/money'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { Card } from '../../components/ui/card'
import { ConfirmDialog, EmptyState, Field, FormActions, Modal } from '../../components/common'

export function ParticipantsPanel({ tripId }: { tripId: string }) {
  const { trip, participants, balances } = useTrip(tripId)
  const run = useLaagStore(s => s.run)
  const busy = useLaagStore(s => s.busy)
  const [editing, setEditing] = useState<Participant | 'new' | null>(null)
  const [name, setName] = useState('')
  const [removing, setRemoving] = useState<Participant | null>(null)
  const [detail, setDetail] = useState<Participant | null>(null)
  if (!trip) return null
  const edit = (p: Participant | 'new') => { setEditing(p); setName(p === 'new' ? '' : p.name) }
  const add = <Button onClick={() => edit('new')}><Plus />Add participant</Button>
  return <><div className="section-heading"><div><h2>Your travel crew</h2><p className="muted">One organizer, everyone included. No participant accounts needed.</p></div>{add}</div>
    {!participants.length ? <EmptyState title="Who’s coming along?" description="Add every participant, including yourself. There’s no participant limit." action={add} /> : <div className="participant-grid">{participants.map(p => {
      const balance = balances.find(b => b.participantId === p.id)!
      return <Card key={p.id} className={`participant-card ${!p.active ? 'inactive' : ''}`}><div className="row-between"><div className="person"><span className="avatar">{p.name.slice(0, 2).toUpperCase()}</span><div><h3>{p.name}</h3><small className="muted">{p.active ? 'Active participant' : 'Inactive · history preserved'}</small></div></div><Button variant="ghost" size="icon" aria-label={`Edit ${p.name}`} onClick={() => edit(p)}><Pencil /></Button></div>
        <div className="mini-stats"><div><span className="muted">Contributed</span><strong>{formatMoney(balance.paid, trip.currency)}</strong></div><div><span className="muted">Expense share</span><strong>{formatMoney(balance.share, trip.currency)}</strong></div></div>
        <div className="row-between"><Button variant="ghost" onClick={() => setDetail(p)}>View finances</Button><div className="inline-actions"><Button variant="ghost" size="icon" disabled={busy} aria-label={`${p.active ? 'Deactivate' : 'Reactivate'} ${p.name}`} onClick={() => run(() => laagService.saveParticipant({ ...p, active: !p.active }))}>{p.active ? <UserMinus /> : <UserCheck />}</Button><Button variant="ghost" size="icon" disabled={busy} aria-label={`Remove ${p.name}`} onClick={() => setRemoving(p)}><Trash2 /></Button></div></div>
      </Card>
    })}</div>}
    {editing && <Modal title={editing === 'new' ? 'Add participant' : 'Edit participant'} onClose={() => setEditing(null)}><form onSubmit={async e => { e.preventDefault(); if (await run(() => laagService.saveParticipant({ id: editing === 'new' ? newId() : editing.id, tripId, name, active: editing === 'new' ? true : editing.active }))) setEditing(null) }}><Field label="Participant name"><Input autoFocus required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></Field><FormActions onCancel={() => setEditing(null)} /></form></Modal>}
    {removing && <ConfirmDialog title={`Remove ${removing.name}?`} description="Only participants with no financial history can be removed. Otherwise, deactivate them to preserve their records." onClose={() => setRemoving(null)} onConfirm={() => run(() => laagService.deleteParticipant(removing.id))} />}
    {detail && <Modal title={`${detail.name} · finances`} description="Original balance and actual payments are shown separately." onClose={() => setDetail(null)}>{balances.filter(b => b.participantId === detail.id).map(b => <div className="detail-list" key={b.participantId}><p><span>Contribution</span><strong>{formatMoney(b.paid, trip.currency)}</strong></p><p><span>Assigned share</span><strong>{formatMoney(b.share, trip.currency)}</strong></p><p><span>Original net balance</span><strong>{formatMoney(b.net, trip.currency)}</strong></p><p><span>Payments sent</span><strong>{formatMoney(b.paymentsSent, trip.currency)}</strong></p><p><span>Payments received</span><strong>{formatMoney(b.paymentsReceived, trip.currency)}</strong></p><p><span>Remaining balance</span><strong>{formatMoney(b.remaining, trip.currency)}</strong></p></div>)}</Modal>}
  </>
}
