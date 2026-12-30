import { useState } from 'react'
import { ArrowRight, CheckCircle2, ClipboardList, Plus, Trash2 } from 'lucide-react'
import type { Settlement, SettlementCalculation } from '../../types/models'
import { useTrip } from '../../hooks/useTrip'
import { explainSettlement, paidAmount, paymentStatus } from '../../domain/finance'
import { formatMoney, moneyInput, parseMoney, safeSum } from '../../domain/money'
import { laagService, today } from '../../services/laagService'
import { errorMessage, useLaagStore } from '../../stores/useLaagStore'
import { Button } from '../../components/ui/button'
import { Card } from '../../components/ui/card'
import { Input } from '../../components/ui/input'
import { Textarea } from '../../components/ui/textarea'
import { ConfirmDialog, EmptyState, Field, FormActions, FormError, Modal, MoneyField, Progress } from '../../components/common'
import { ParticipantStatementDialog } from '../participants/ParticipantStatementDialog'

export function SettlementsPanel({ tripId }: { tripId: string }) {
  const { trip, participants, expenses, settlements, recommendations, participantName } = useTrip(tripId)
  const run = useLaagStore(s => s.run)
  const busy = useLaagStore(s => s.busy)
  const [paying, setPaying] = useState<Settlement | null>(null)
  const [removing, setRemoving] = useState<Settlement | null>(null)
  const [selectedParticipantId, setSelectedParticipantId] = useState('')
  const [statementId, setStatementId] = useState<string | null>(null)
  const [explaining, setExplaining] = useState<{ fromId: string; toId: string; amount: number; calculation: SettlementCalculation; saved: boolean } | null>(null)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [method, setMethod] = useState('Cash')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  if (!trip) return null
  const showCurrentCalculation = (fromId: string, toId: string, amount: number) => setExplaining({
    fromId, toId, amount,
    calculation: explainSettlement(participants, expenses, settlements, fromId, toId),
    saved: false,
  })
  return <><div className="section-heading"><div><h2>Settle up, stress less</h2><p className="muted">Simple transfers. Clear payment history.</p></div></div>
    <p className="notice info">Each suggestion is based on everyone’s trip contributions, shared expense amounts, recorded payments, and other unpaid settlements. Tap “See calculation” before tracking. Recommendations are not payments.</p>
    {participants.length > 0 && <Card className="panel statement-picker"><h3>Check a participant’s breakdown</h3><p className="muted">Every expense share, who pays whom, and actual repayments in one statement.</p><Field label="Choose participant"><select value={selectedParticipantId} onChange={e => setSelectedParticipantId(e.target.value)}><option value="">Select a participant</option>{participants.map(person => <option key={person.id} value={person.id}>{person.name}{!person.active ? ' (inactive)' : ''}</option>)}</select></Field><Button variant="outline" disabled={!selectedParticipantId} onClick={() => setStatementId(selectedParticipantId)}><ClipboardList />View participant breakdown</Button></Card>}
    <Card className="panel"><h3>New settlement recommendations</h3>{recommendations.length ? recommendations.map((r,i) => <div className="recommendation" key={`${r.fromId}-${r.toId}-${i}`}><button className="recommendation-explanation" onClick={() => showCurrentCalculation(r.fromId, r.toId, r.amount)} aria-label={`See calculation: ${participantName(r.fromId)} owes ${participantName(r.toId)} ${formatMoney(r.amount, trip.currency)}`}><span className="transfer-people"><strong>{participantName(r.fromId)}</strong><ArrowRight size={18} /><strong>{participantName(r.toId)}</strong></span><strong>{formatMoney(r.amount, trip.currency)}</strong><span>See calculation</span></button><Button disabled={busy} variant="outline" onClick={() => run(() => laagService.trackSettlement(tripId, r))}><Plus />Track settlement</Button></div>) : <p className="muted">No new transfers to track. Check outstanding settlements below.</p>}</Card>
    <div className="section-heading"><h2>Tracked settlements</h2><span className="muted">{settlements.length} records</span></div>
    {!settlements.length ? <EmptyState title="No tracked settlements" description="Start tracking a recommendation above. Nothing is marked paid automatically." /> : <div className="settlement-grid">{settlements.map(s => {
      const paid = paidAmount(s), status = paymentStatus(s)
      return <Card key={s.id} className="panel"><div className="row-between"><div className="transfer-people"><strong>{participantName(s.fromId)}</strong><ArrowRight size={18} /><strong>{participantName(s.toId)}</strong></div><span className={`status ${status}`}>{status === 'paid' && <CheckCircle2 size={14} />}{status}</span></div>
        <button className="settlement-detail-button" onClick={() => setExplaining({ fromId: s.fromId, toId: s.toId, amount: s.amount, calculation: s.calculation ?? explainSettlement(participants, expenses, settlements, s.fromId, s.toId), saved: Boolean(s.calculation) })}><span className="large-money">{formatMoney(s.amount, trip.currency)}</span><span><ClipboardList size={15} />{s.calculation ? 'See saved calculation' : 'See calculation'}</span></button><Progress value={paid / s.amount} label="Settlement payment progress" /><div className="row-between small"><span className="muted">{formatMoney(paid, trip.currency)} paid</span><strong>{formatMoney(s.amount - paid, trip.currency)} remaining</strong></div>
        <div className="row-between">{status !== 'paid' ? <Button onClick={() => { setPaying(s); setAmount(moneyInput(s.amount - paid, trip.currency)); setError(null); setDate(today()); setMethod('Cash'); setNotes('') }}><Plus />Record payment</Button> : <span className="positive">Fully paid</span>}{s.payments.length === 0 && <Button variant="ghost" size="icon" disabled={busy} aria-label={`Cancel settlement from ${participantName(s.fromId)}`} onClick={() => setRemoving(s)}><Trash2 /></Button>}</div>
        {s.payments.length > 0 && <details><summary>Payment history ({s.payments.length})</summary><div className="payment-history">{s.payments.map(p => <div key={p.id}><div className="row-between"><strong>{formatMoney(p.amount, trip.currency)}</strong><span className="muted">{p.date}</span></div><small>{p.method}</small>{p.notes && <p className="muted preserve-lines">{p.notes}</p>}</div>)}</div></details>}
      </Card>
    })}</div>}
    {explaining && <SettlementCalculationDialog
      calculation={explaining.calculation} amount={explaining.amount} currency={trip.currency}
      fromId={explaining.fromId} toId={explaining.toId} saved={explaining.saved}
      currentNames={participantName}
      onClose={() => setExplaining(null)}
      onViewParticipant={id => { setExplaining(null); setStatementId(id) }}
    />}
    {statementId && <ParticipantStatementDialog tripId={tripId} participantId={statementId} onClose={() => setStatementId(null)} />}
    {paying && <Modal title="Record payment" description={`${participantName(paying.fromId)} pays ${participantName(paying.toId)}. This is a real payment, not a recommendation.`} onClose={() => setPaying(null)}><form onSubmit={async e => { e.preventDefault(); setError(null); try { if (await run(() => laagService.addPayment(paying.id, { amount: parseMoney(amount, trip.currency), date, method, notes }))) setPaying(null) } catch (err) { setError(errorMessage(err)) } }}><MoneyField label={`Payment amount (${trip.currency})`} value={amount} onChange={setAmount} /><Field label="Payment date"><Input type="date" required value={date} onChange={e => setDate(e.target.value)} /></Field><Field label="Payment method"><Input required maxLength={120} value={method} onChange={e => setMethod(e.target.value)} placeholder="Cash, bank transfer, wallet..." /></Field><Field label="Notes"><Textarea maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} /></Field><FormError error={error} /><FormActions onCancel={() => setPaying(null)} /></form></Modal>}
    {removing && <ConfirmDialog title="Cancel unpaid settlement?" description="No payment history will be deleted. Any balance still owed will return to the recommendations." onClose={() => setRemoving(null)} onConfirm={() => run(() => laagService.deleteSettlement(removing.id))} />}
  </>
}

function SettlementCalculationDialog({ calculation, amount, currency, fromId, toId, saved, currentNames, onClose, onViewParticipant }: {
  calculation: SettlementCalculation
  amount: number
  currency: NonNullable<ReturnType<typeof useTrip>['trip']>['currency']
  fromId: string
  toId: string
  saved: boolean
  currentNames(id: string): string
  onClose(): void
  onViewParticipant(id: string): void
}) {
  const name = (id: string) => calculation.participants.find(p => p.participantId === id)?.participantName ?? currentNames(id)
  const money = (value: number) => formatMoney(value, currency)
  const payerTotals = new Map<string, { participantName: string; amount: number }>()
  for (const expense of calculation.relatedExpenses) {
    const payers = expense.payers ?? [
      ...(expense.fromPaid ? [{ participantId: fromId, participantName: name(fromId), amount: expense.fromPaid }] : []),
      ...(expense.toPaid ? [{ participantId: toId, participantName: name(toId), amount: expense.toPaid }] : []),
    ]
    for (const payer of payers) {
      const current = payerTotals.get(payer.participantId)
      payerTotals.set(payer.participantId, {
        participantName: payer.participantName,
        amount: safeSum([current?.amount ?? 0, payer.amount]),
      })
    }
  }
  const totalSpent = safeSum(calculation.relatedExpenses.map(expense => expense.total))
  const fromShare = safeSum(calculation.relatedExpenses.map(expense => expense.fromShare))
  const toShare = safeSum(calculation.relatedExpenses.map(expense => expense.toShare))
  const balanceLabel = (balance: number) => balance < 0 ? `Owes ${money(Math.abs(balance))}` : balance > 0 ? `Receives ${money(balance)}` : 'Settled'
  return <Modal title={`Why ${name(fromId)} owes ${name(toId)}`} description={`${money(amount)} is a suggested transfer, not a recorded payment.`} onClose={onClose}>
    {!saved && <p className="notice warning">This is based on the current trip records. The original calculation was not saved for this recommendation.</p>}
    {saved && <p className="notice info">Saved when this settlement was created ({new Date(calculation.calculatedAt).toLocaleString()}). These figures preserve the calculation even if trip expenses change later.</p>}
    <div className="statement-current-links"><p className="statement-help">For all expense splits and actual payments up to now, open a current participant statement:</p><div className="inline-actions"><Button variant="outline" onClick={() => onViewParticipant(fromId)}>{currentNames(fromId)} · full breakdown</Button><Button variant="outline" onClick={() => onViewParticipant(toId)}>{currentNames(toId)} · full breakdown</Button></div></div>
    <h3 className="calculation-heading">Expense breakdown</h3>
    <p className="muted calculation-intro">These expenses involve at least one person in this transfer. The grand total sums only the expenses listed here.</p>
    {calculation.relatedExpenses.length ? <div className="table-scroll calculation-table expense-breakdown-table"><table>
      <thead><tr><th>Date</th><th>Expense</th><th>Total spent</th><th>Paid by</th><th>{name(fromId)} share</th><th>{name(toId)} share</th></tr></thead>
      <tbody>{calculation.relatedExpenses.map(expense => {
        const payers = expense.payers ?? [
          ...(expense.fromPaid ? [{ participantId: fromId, participantName: name(fromId), amount: expense.fromPaid }] : []),
          ...(expense.toPaid ? [{ participantId: toId, participantName: name(toId), amount: expense.toPaid }] : []),
        ]
        return <tr key={expense.expenseId}>
          <td data-label="Date">{expense.date}</td>
          <td data-label="Expense"><strong>{expense.name}</strong><small>{expense.category}</small></td>
          <td data-label="Total spent" className="money-cell">{money(expense.total)}</td>
          <td data-label="Paid by"><div className="payer-list">{payers.map(payer => <span key={payer.participantId}>{payer.participantName}<strong>{money(payer.amount)}</strong></span>)}</div></td>
          <td data-label={`${name(fromId)} share`} className="money-cell">{money(expense.fromShare)}</td>
          <td data-label={`${name(toId)} share`} className="money-cell">{money(expense.toShare)}</td>
        </tr>
      })}</tbody>
      <tfoot><tr>
        <th colSpan={2}>Grand total</th>
        <td data-label="Total spent" className="money-cell">{money(totalSpent)}</td>
        <td data-label="Paid by"><div className="payer-list">{[...payerTotals.entries()].map(([id, payer]) => <span key={id}>{payer.participantName}<strong>{money(payer.amount)}</strong></span>)}</div></td>
        <td data-label={`${name(fromId)} total share`} className="money-cell">{money(fromShare)}</td>
        <td data-label={`${name(toId)} total share`} className="money-cell">{money(toShare)}</td>
      </tr></tfoot>
    </table></div> : <p className="muted">No expense records are linked to these travelers.</p>}
    <h3 className="calculation-heading">How the balances lead to this transfer</h3>
    <p className="muted calculation-intro">For each traveler, what they paid minus their share is adjusted by payments already recorded and tracked amounts still owed.</p>
    <div className="table-scroll calculation-table balance-calculation-table"><table>
      <thead><tr><th>Traveler</th><th>Paid toward expenses</th><th>Expense share</th><th>Payments already made</th><th>Unpaid tracked amounts</th><th>Balance used</th></tr></thead>
      <tbody>{calculation.participants.map(person => <tr key={person.participantId}>
        <td data-label="Traveler"><strong>{person.participantName}</strong></td>
        <td data-label="Paid toward expenses" className="money-cell">{money(person.contribution)}</td>
        <td data-label="Expense share" className="money-cell">{money(person.expenseShare)}</td>
        <td data-label="Payments already made"><small>Sent {money(person.paymentsSent)}<br />Received {money(person.paymentsReceived)}</small></td>
        <td data-label="Unpaid tracked amounts"><small>Owes {money(person.openSent)}<br />Owed {money(person.openReceived)}</small></td>
        <td data-label="Balance used"><strong className={person.availableBalance < 0 ? 'negative' : 'positive'}>{balanceLabel(person.availableBalance)}</strong></td>
      </tr>)}</tbody>
    </table></div>
    <h3 className="calculation-heading">Other unpaid tracked settlements</h3>
    {calculation.openSettlements.length ? <div className="calculation-ledger">{calculation.openSettlements.map(s => <article key={s.settlementId}><div className="row-between"><span>{s.fromName} <ArrowRight size={14} /> {s.toName}</span><strong>{money(s.remaining)} remaining</strong></div><small className="muted">{money(s.paid)} of {money(s.amount)} paid</small></article>)}</div> : <p className="muted">No other unpaid settlements affected this calculation.</p>}
  </Modal>
}
