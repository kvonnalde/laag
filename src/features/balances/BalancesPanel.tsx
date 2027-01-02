import { ChevronRight, Info, UserRound } from 'lucide-react'
import { useTrip } from '../../hooks/useTrip'
import { formatMoney } from '../../domain/money'
import { Card } from '../../components/ui/card'
import { EmptyState } from '../../components/common'
import { Receipt } from '../../components/Receipt'

export function BalancesPanel({ tripId }: { tripId: string }) {
  const { trip, participants, balances } = useTrip(tripId)
  if (!trip) return null
  return <><div className="section-heading"><div><h2>A fair share for everyone</h2><p className="muted">Net balance = contribution − assigned expense share.</p></div></div><p className="notice info balance-notice"><Info aria-hidden="true" size={19} /><span>Positive balances mean money to receive. Negative balances mean money owed. Remaining balances include actual settlement payments; recommendations are never counted as payments.</span></p>
    {!participants.length ? <EmptyState title="No balances yet" description="Add participants and expenses to start calculating." /> : <Receipt title="Balance receipt" subjectLabel="Trip" subject={trip.name} label="Trip balance receipt">
      <Card className="table-card balance-desktop"><div className="table-scroll"><table><thead><tr><th>Participant</th><th>Contribution</th><th>Expense share</th><th>Original net</th><th>Sent / received</th><th>Remaining</th></tr></thead><tbody>{balances.map(b => <tr key={b.participantId}><td><strong>{participants.find(p => p.id === b.participantId)!.name}</strong></td><td>{formatMoney(b.paid, trip.currency)}</td><td>{formatMoney(b.share, trip.currency)}</td><td className={b.net < 0 ? 'negative' : 'positive'}>{formatMoney(b.net, trip.currency)}</td><td>{formatMoney(b.paymentsSent, trip.currency)} / {formatMoney(b.paymentsReceived, trip.currency)}</td><td className={b.remaining < 0 ? 'negative' : 'positive'}><strong>{formatMoney(Math.abs(b.remaining), trip.currency)}</strong><small className="balance-direction">{b.remaining < 0 ? 'owes' : b.remaining > 0 ? 'to receive' : 'settled'}</small></td></tr>)}</tbody></table></div></Card>
      <Card className="table-card balance-mobile">
        <h3>Trip balances</h3>
        <div className="balance-list">{balances.map(b => {
          const name = participants.find(p => p.id === b.participantId)!.name
          const direction = b.remaining < 0 ? 'owes' : b.remaining > 0 ? 'to receive' : 'settled'
          return <details className="balance-item" key={b.participantId}>
            <summary>
              <span className="balance-person"><span className="balance-avatar"><UserRound aria-hidden="true" size={19} /></span><strong>{name}</strong></span>
              <span className="balance-metrics">
                <span className="balance-stat"><span>Contribution</span><strong>{formatMoney(b.paid, trip.currency)}</strong></span>
                <span className="balance-stat"><span>Expense share</span><strong>{formatMoney(b.share, trip.currency)}</strong></span>
              </span>
              <span className={`balance-badge ${b.remaining < 0 ? 'owing' : b.remaining > 0 ? 'receiving' : 'settled'}`}><span className="sr-only">Remaining {direction}: </span>{b.remaining > 0 ? '+' : ''}{formatMoney(b.remaining, trip.currency)}</span>
              <ChevronRight className="balance-chevron" aria-hidden="true" size={19} />
            </summary>
            <dl className="balance-details">
              <div><dt>Original net</dt><dd>{formatMoney(b.net, trip.currency)}</dd></div>
              <div><dt>Sent / received</dt><dd>{formatMoney(b.paymentsSent, trip.currency)} / {formatMoney(b.paymentsReceived, trip.currency)}</dd></div>
              <div><dt>Remaining</dt><dd>{formatMoney(Math.abs(b.remaining), trip.currency)} {direction}</dd></div>
            </dl>
          </details>
        })}</div>
      </Card>
    </Receipt>}
  </>
}
