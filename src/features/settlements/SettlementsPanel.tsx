import { useState } from 'react'
import { ArrowRight, CheckCircle2, Plus, Trash2 } from 'lucide-react'
import type { Settlement } from '../../types/models'
import { useTrip } from '../../hooks/useTrip'
import { paidAmount, paymentStatus } from '../../domain/finance'
import { formatMoney, moneyInput, parseMoney } from '../../domain/money'
import { laagService, today } from '../../services/laagService'
import { errorMessage, useLaagStore } from '../../stores/useLaagStore'
import { Button } from '../../components/ui/button'
import { Card } from '../../components/ui/card'
import { Input } from '../../components/ui/input'
import { Textarea } from '../../components/ui/textarea'
import { ConfirmDialog, EmptyState, Field, FormActions, FormError, Modal, MoneyField, Progress } from '../../components/common'

export function SettlementsPanel({ tripId }: { tripId: string }) {
  const { trip, settlements, recommendations, participantName } = useTrip(tripId)
  const run = useLaagStore(s => s.run)
  const busy = useLaagStore(s => s.busy)
  const [paying, setPaying] = useState<Settlement | null>(null)
  const [removing, setRemoving] = useState<Settlement | null>(null)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [method, setMethod] = useState('Cash')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  if (!trip) return null
  return <><div className="section-heading"><div><h2>Settle up, stress less</h2><p className="muted">Simple transfers. Clear payment history.</p></div></div>
    <p className="notice info">Recommendations are unpaid suggestions. Track a suggestion, then record actual payments. Pending tracked obligations are reserved to avoid duplicate suggestions. If expenses change, review or cancel unpaid obligations before retracking.</p>
    <Card className="panel"><h3>New settlement recommendations</h3>{recommendations.length ? recommendations.map((r,i) => <div className="recommendation" key={`${r.fromId}-${r.toId}-${i}`}><div className="transfer-people"><strong>{participantName(r.fromId)}</strong><ArrowRight size={18} /><strong>{participantName(r.toId)}</strong></div><strong>{formatMoney(r.amount, trip.currency)}</strong><Button disabled={busy} variant="outline" onClick={() => run(() => laagService.trackSettlement(tripId, r))}><Plus />Track settlement</Button></div>) : <p className="muted">No new transfers to track. Check outstanding settlements below.</p>}</Card>
    <div className="section-heading"><h2>Tracked settlements</h2><span className="muted">{settlements.length} records</span></div>
    {!settlements.length ? <EmptyState title="No tracked settlements" description="Start tracking a recommendation above. Nothing is marked paid automatically." /> : <div className="settlement-grid">{settlements.map(s => {
      const paid = paidAmount(s), status = paymentStatus(s)
      return <Card key={s.id} className="panel"><div className="row-between"><div className="transfer-people"><strong>{participantName(s.fromId)}</strong><ArrowRight size={18} /><strong>{participantName(s.toId)}</strong></div><span className={`status ${status}`}>{status === 'paid' && <CheckCircle2 size={14} />}{status}</span></div>
        <div className="large-money">{formatMoney(s.amount, trip.currency)}</div><Progress value={paid / s.amount} label="Settlement payment progress" /><div className="row-between small"><span className="muted">{formatMoney(paid, trip.currency)} paid</span><strong>{formatMoney(s.amount - paid, trip.currency)} remaining</strong></div>
        <div className="row-between">{status !== 'paid' ? <Button onClick={() => { setPaying(s); setAmount(moneyInput(s.amount - paid, trip.currency)); setError(null); setDate(today()); setMethod('Cash'); setNotes('') }}><Plus />Record payment</Button> : <span className="positive">Fully paid</span>}{s.payments.length === 0 && <Button variant="ghost" size="icon" disabled={busy} aria-label={`Cancel settlement from ${participantName(s.fromId)}`} onClick={() => setRemoving(s)}><Trash2 /></Button>}</div>
        {s.payments.length > 0 && <details><summary>Payment history ({s.payments.length})</summary><div className="payment-history">{s.payments.map(p => <div key={p.id}><div className="row-between"><strong>{formatMoney(p.amount, trip.currency)}</strong><span className="muted">{p.date}</span></div><small>{p.method}</small>{p.notes && <p className="muted preserve-lines">{p.notes}</p>}</div>)}</div></details>}
      </Card>
    })}</div>}
    {paying && <Modal title="Record payment" description={`${participantName(paying.fromId)} pays ${participantName(paying.toId)}. This is a real payment, not a recommendation.`} onClose={() => setPaying(null)}><form onSubmit={async e => { e.preventDefault(); setError(null); try { if (await run(() => laagService.addPayment(paying.id, { amount: parseMoney(amount, trip.currency), date, method, notes }))) setPaying(null) } catch (err) { setError(errorMessage(err)) } }}><MoneyField label={`Payment amount (${trip.currency})`} value={amount} onChange={setAmount} /><Field label="Payment date"><Input type="date" required value={date} onChange={e => setDate(e.target.value)} /></Field><Field label="Payment method"><Input required maxLength={120} value={method} onChange={e => setMethod(e.target.value)} placeholder="Cash, bank transfer, wallet..." /></Field><Field label="Notes"><Textarea maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} /></Field><FormError error={error} /><FormActions onCancel={() => setPaying(null)} /></form></Modal>}
    {removing && <ConfirmDialog title="Cancel unpaid settlement?" description="No payment history will be deleted. Any balance still owed will return to the recommendations." onClose={() => setRemoving(null)} onConfirm={() => run(() => laagService.deleteSettlement(removing.id))} />}
  </>
}
