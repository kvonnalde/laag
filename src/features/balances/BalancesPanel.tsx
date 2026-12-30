import { useTrip } from '../../hooks/useTrip'
import { formatMoney } from '../../domain/money'
import { Card } from '../../components/ui/card'
import { EmptyState } from '../../components/common'

export function BalancesPanel({ tripId }: { tripId: string }) {
  const { trip, participants, balances } = useTrip(tripId)
  if (!trip) return null
  return <><div className="section-heading"><div><h2>A fair share for everyone</h2><p className="muted">Net balance = contribution − assigned expense share.</p></div></div><p className="notice info">Positive balances mean money to receive. Negative balances mean money owed. Remaining balances include actual settlement payments; recommendations are never counted as payments.</p>
    {!participants.length ? <EmptyState title="No balances yet" description="Add participants and expenses to start calculating." /> : <Card className="table-card"><div className="table-scroll"><table><thead><tr><th>Participant</th><th>Contribution</th><th>Expense share</th><th>Original net</th><th>Sent / received</th><th>Remaining</th></tr></thead><tbody>{balances.map(b => <tr key={b.participantId}><td><strong>{participants.find(p => p.id === b.participantId)!.name}</strong></td><td>{formatMoney(b.paid, trip.currency)}</td><td>{formatMoney(b.share, trip.currency)}</td><td className={b.net < 0 ? 'negative' : 'positive'}>{formatMoney(b.net, trip.currency)}</td><td>{formatMoney(b.paymentsSent, trip.currency)} / {formatMoney(b.paymentsReceived, trip.currency)}</td><td className={b.remaining < 0 ? 'negative' : 'positive'}><strong>{formatMoney(Math.abs(b.remaining), trip.currency)}</strong><small className="balance-direction">{b.remaining < 0 ? 'owes' : b.remaining > 0 ? 'to receive' : 'settled'}</small></td></tr>)}</tbody></table></div></Card>}
  </>
}
