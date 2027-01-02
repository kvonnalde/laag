import { Modal } from '../../components/common'
import { Receipt } from '../../components/Receipt'
import { buildParticipantStatement } from '../../domain/participantStatement'
import { formatMoney, safeSum } from '../../domain/money'
import { useTrip } from '../../hooks/useTrip'
import { tripBudgetPayerId, type Expense } from '../../types/models'

export function ParticipantStatementDialog({ tripId, participantId, onClose }: {
  tripId: string
  participantId: string
  onClose(): void
}) {
  const { trip, participants, expenses, settlements, participantName } = useTrip(tripId)
  if (!trip) return null
  const { balance, expenseLines, counterparts, payments, totals } = buildParticipantStatement(participants, expenses, settlements, participantId)
  const name = participantName(participantId)
  const money = (amount: number) => formatMoney(amount, trip.currency)
  const direction = (amount: number) => amount > 0 ? `To receive: ${money(amount)}` : amount < 0 ? `To pay: ${money(Math.abs(amount))}` : 'Fully balanced'
  const splitLabel = (expense: Expense, value: number) => {
    switch (expense.splitMethod) {
      case 'equal': return `1 of ${expense.splitInputs.length} equal shares`
      case 'percentage': return `${value / 100}%`
      case 'shares': return `${value} of ${safeSum(expense.splitInputs.map(s => s.value))} shares`
      case 'custom': return money(value)
    }
  }
  return <Modal title={`${name} · breakdown`} description="Current trip records. Check each expense, payment, and remaining transfer below." onClose={onClose} focusTitle>
    <Receipt title="Participant receipt" subjectLabel="Participant" subject={name} label={`${name} participant receipt`}>
      <p className="receipt-note">Expenses this participant paid for or shared. Personal shares account for trip-budget cover.</p>
      {expenseLines.length ? <table className="receipt-table" aria-label={`${name} itemized shares`}>
        <thead><tr><th scope="col">Item</th><th scope="col">Expense total</th><th scope="col">Personal share</th></tr></thead>
        <tbody>{expenseLines.map(line => <tr key={line.expense.id}>
          <th scope="row"><strong>{line.expense.name}</strong><small>{line.expense.date} · {line.expense.category}</small></th>
          <td>{money(line.expense.amount)}</td><td>{money(line.personal)}</td>
        </tr>)}</tbody>
      </table> : <p className="receipt-note">No expense records yet.</p>}
      <dl className="receipt-totals">
        <div><dt>Grand total · listed expenses</dt><dd>{money(totals.expenseCost)}</dd></div>
        <div><dt>Total personal share</dt><dd>{money(balance.share)}</dd></div>
        <div className="receipt-balance"><dt>{balance.remaining > 0 ? 'To receive' : balance.remaining < 0 ? 'To pay' : 'Settled'}</dt><dd>{money(Math.abs(balance.remaining))}</dd></div>
      </dl>
      <p className="receipt-note">Remaining balance includes recorded repayments. Detailed splits and payment history follow below.</p>
    </Receipt>
    <Receipt title="Calculation details" subjectLabel="Participant" subject={name} label={`${name} calculation details`}>
    <div className="participant-statement">
      <section aria-label="Balance summary" className="statement-summary">
        <span>Remaining balance</span><strong>{direction(balance.remaining)}</strong>
        <p>Paid for expenses − personal share + repayments sent − repayments received.</p>
        <dl className="statement-amounts">
          <div><dt>Paid for expenses</dt><dd>{money(balance.paid)}</dd></div>
          <div><dt>Personal expense share</dt><dd>{money(balance.share)}</dd></div>
          <div><dt>Repayments sent</dt><dd>{money(balance.paymentsSent)}</dd></div>
          <div><dt>Repayments received</dt><dd>{money(balance.paymentsReceived)}</dd></div>
        </dl>
        <p className="statement-equation">{money(balance.paid)} − {money(balance.share)} + {money(balance.paymentsSent)} − {money(balance.paymentsReceived)} = {money(balance.remaining)}</p>
      </section>

      <section aria-labelledby="statement-transfers-title">
        <h3 id="statement-transfers-title">Who pays whom</h3>
        <p className="statement-help">Transfers settle the whole group’s net balances, not separate bills owed to each expense payer. Tracked amounts are still unpaid; suggestions are not payments.</p>
        {counterparts.length ? <div className="statement-list">{counterparts.map(person => <article className="statement-card" key={person.participantId} aria-label={`Transfers with ${participantName(person.participantId)}`}>
          <h4>{participantName(person.participantId)}</h4>
          <dl className="statement-amounts">
            {person.trackedToReceive > 0 && <div><dt>Owes {name} · tracked</dt><dd>{money(person.trackedToReceive)}</dd></div>}
            {person.trackedToPay > 0 && <div><dt>{name} owes them · tracked</dt><dd>{money(person.trackedToPay)}</dd></div>}
            {person.suggestedToReceive > 0 && <div><dt>Suggested payment to {name}</dt><dd>{money(person.suggestedToReceive)}</dd></div>}
            {person.suggestedToPay > 0 && <div><dt>Suggested payment from {name}</dt><dd>{money(person.suggestedToPay)}</dd></div>}
            {person.sent > 0 && <div><dt>Already sent to them</dt><dd>{money(person.sent)}</dd></div>}
            {person.received > 0 && <div><dt>Already received from them</dt><dd>{money(person.received)}</dd></div>}
          </dl>
          {!person.trackedToPay && !person.trackedToReceive && !person.suggestedToPay && !person.suggestedToReceive && <p className="statement-help">No remaining transfer with this person.</p>}
        </article>)}</div> : <p className="statement-help">No payments or remaining transfers for this participant.</p>}
        <dl className="statement-amounts statement-total" aria-label="Transfer totals">
          <div><dt>Total still to receive</dt><dd>{money(totals.toReceive)}</dd></div>
          <div><dt>Total still to pay</dt><dd>{money(totals.toPay)}</dd></div>
          <div><dt>Net remaining</dt><dd>{direction(balance.remaining)}</dd></div>
        </dl>
        {totals.toPay > 0 && totals.toReceive > 0 && <p className="statement-help">Both directions include existing tracked obligations. Review them if expenses have changed; the net above is the current overall balance.</p>}
      </section>

      <section aria-labelledby="statement-expenses-title">
        <h3 id="statement-expenses-title">Where the share goes</h3>
        <p className="statement-help">Only expenses this person paid for or shared. Open “How it was divided” to check everyone’s split.</p>
        {expenseLines.length ? <div className="statement-list">{expenseLines.map(line => {
          const funded = line.division.some(share => share.covered > 0)
          return <article className="statement-card" key={line.expense.id} aria-label={`Expense: ${line.expense.name}`}>
          <div className="statement-card-heading"><h4>{line.expense.name}</h4><strong>{money(line.expense.amount)}</strong></div>
          <p className="statement-help">{line.expense.date} · {line.expense.category}</p>
          {line.expense.description && <p className="statement-help preserve-lines">{line.expense.description}</p>}
          <div className="statement-payers"><span>Paid by</span>{line.expense.payers.map(payer => <p key={payer.participantId}><span>{payer.participantId === tripBudgetPayerId ? 'Trip budget' : participantName(payer.participantId)}</span><strong>{money(payer.amount)}</strong></p>)}</div>
          <dl className="statement-amounts statement-own-share">
            <div><dt>{name} paid</dt><dd>{money(line.paid)}</dd></div>
            <div><dt>{name}’s personal share</dt><dd>{money(line.personal)}</dd></div>
            {line.covered > 0 && <div><dt>Share covered by trip budget</dt><dd>{money(line.covered)}</dd></div>}
          </dl>
          {!line.division.some(p => p.participantId === participantId) && <p className="statement-help">Paid for this expense but excluded from its split.</p>}
          <details className="statement-division">
            <summary>How it was divided · {line.expense.splitMethod === 'custom' ? 'custom amounts' : line.expense.splitMethod === 'shares' ? 'share-based' : `${line.expense.splitMethod} split`}</summary>
            <p className="statement-help">Expense total: {money(line.expense.amount)}. {funded && 'Trip-budget cover reduces personal shares proportionally. '}Rounding is allocated in minor currency units so totals match exactly.</p>
            <div className="statement-split-table"><table aria-label={`Division of ${line.expense.name}`} data-funded={funded}>
              <thead><tr><th scope="col">Traveler / split</th>{funded && <><th scope="col">Assigned</th><th scope="col">Fund cover</th></>}<th scope="col">Personal share</th></tr></thead>
              <tbody>{line.division.map(share => <tr key={share.participantId} className={share.participantId === participantId ? 'statement-selected' : undefined}>
                <th scope="row">{participantName(share.participantId)} <small>{splitLabel(line.expense, share.splitValue)}</small></th>
                {funded && <><td data-label="Assigned">{money(share.assigned)}</td><td data-label="Fund cover">{money(share.covered)}</td></>}<td data-label="Personal share">{money(share.personal)}</td>
              </tr>)}</tbody>
              <tfoot><tr><th scope="row">Total</th>{funded && <><td data-label="Assigned">{money(line.expense.amount)}</td><td data-label="Fund cover">{money(safeSum(line.division.map(p => p.covered)))}</td></>}<td data-label="Personal share">{money(safeSum(line.division.map(p => p.personal)))}</td></tr></tfoot>
            </table></div>
          </details>
        </article>})}</div> : <p className="statement-help">No expense records yet.</p>}
        <dl className="statement-amounts statement-total" aria-label="Expense grand totals">
          <div><dt>Grand total · listed expenses</dt><dd>{money(totals.expenseCost)}</dd></div>
          <div><dt>Total paid by {name}</dt><dd>{money(balance.paid)}</dd></div>
          <div><dt>Total assigned share</dt><dd>{money(totals.assigned)}</dd></div>
          <div><dt>Less trip-budget cover</dt><dd>{money(totals.covered)}</dd></div>
          <div><dt>Total personal share</dt><dd>{money(balance.share)}</dd></div>
        </dl>
      </section>

      <section aria-labelledby="statement-payments-title">
        <h3 id="statement-payments-title">Actual payment history</h3>
        <p className="statement-help">Recorded repayments only. Expense purchases are listed above.</p>
        {payments.length ? <div className="statement-list">{payments.map(payment => <article className="statement-card" key={payment.id}>
          <div className="statement-card-heading"><h4>{payment.direction === 'sent' ? 'Sent to' : 'Received from'} {participantName(payment.participantId)}</h4><strong>{money(payment.amount)}</strong></div>
          <p className="statement-help">{payment.date} · {payment.method}</p>
          {payment.notes && <p className="statement-help preserve-lines">{payment.notes}</p>}
        </article>)}</div> : <p className="statement-help">No repayments have been recorded.</p>}
        <dl className="statement-amounts statement-total" aria-label="Payment totals">
          <div><dt>Total sent</dt><dd>{money(balance.paymentsSent)}</dd></div>
          <div><dt>Total received</dt><dd>{money(balance.paymentsReceived)}</dd></div>
        </dl>
      </section>
    </div>
    </Receipt>
  </Modal>
}
