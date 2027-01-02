import { useState } from 'react'
import { Pencil, Plus, Receipt, Search, Trash2 } from 'lucide-react'
import { categories, tripBudgetPayerId, type Expense } from '../../types/models'
import { useTrip } from '../../hooks/useTrip'
import { formatMoney } from '../../domain/money'
import { personalExpenseShares } from '../../domain/finance'
import { laagService } from '../../services/laagService'
import { useLaagStore } from '../../stores/useLaagStore'
import { Button } from '../../components/ui/button'
import { Card } from '../../components/ui/card'
import { Input } from '../../components/ui/input'
import { ConfirmDialog, EmptyState, Field, Modal } from '../../components/common'
import { Receipt as ReceiptLayout } from '../../components/Receipt'
import { ExpenseForm } from './ExpenseForm'

export function ExpensesPanel({ tripId }: { tripId: string }) {
  const { trip, participants, expenses, participantName } = useTrip(tripId)
  const run = useLaagStore(s => s.run)
  const [editing, setEditing] = useState<Expense | 'new' | null>(null)
  const [removing, setRemoving] = useState<Expense | null>(null)
  const [detail, setDetail] = useState<Expense | null>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [person, setPerson] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  if (!trip) return null
  const filtered = expenses.filter(e => e.name.toLowerCase().includes(search.toLowerCase()) && (category === 'all' || e.category === category) && (person === 'all' || [...e.shares, ...e.payers].some(a => a.participantId === person)) && (!from || e.date >= from) && (!to || e.date <= to))
  const payerName = (id: string) => id === tripBudgetPayerId ? 'Trip budget' : participantName(id)
  const detailPersonalShares = detail ? personalExpenseShares(detail) : []
  const add = <Button disabled={!participants.some(p => p.active)} onClick={() => setEditing('new')}><Plus />Add expense</Button>
  return <><div className="section-heading"><div><h2>Every little expense</h2><p className="muted">The full story of your trip’s spending.</p></div>{add}</div>{!participants.some(p => p.active) && <p className="notice warning">Add or reactivate participants before recording a new expense.</p>}
    <div className="expense-filters"><div className="search-input"><Search size={18} /><Input aria-label="Search expenses" placeholder="Search expenses..." value={search} onChange={e => setSearch(e.target.value)} /></div><select aria-label="Filter category" value={category} onChange={e => setCategory(e.target.value)}><option value="all">All categories</option>{categories.map(c => <option key={c}>{c}</option>)}</select><select aria-label="Filter participant" value={person} onChange={e => setPerson(e.target.value)}><option value="all">All participants</option>{participants.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select><Field label="From date"><Input type="date" value={from} onChange={e => setFrom(e.target.value)} /></Field><Field label="To date"><Input type="date" value={to} onChange={e => setTo(e.target.value)} /></Field></div>
    {!filtered.length ? <EmptyState title={expenses.length ? 'No matching expenses' : 'Nothing spent yet'} description={expenses.length ? 'Try a different search or filter.' : 'Add your first expense when your adventure begins.'} /> : <div className="expense-list">{filtered.map(e => <Card key={e.id} className="expense-row"><span className="expense-icon"><Receipt /></span><button className="expense-description" onClick={() => setDetail(e)}><h3>{e.name}</h3><p className="muted">{e.category} · {e.date}</p><small className="muted">Paid by {e.payers.map(p => payerName(p.participantId)).join(', ')} · {e.shares.length} sharing</small></button><strong className="expense-amount">{formatMoney(e.amount, trip.currency)}</strong><div className="inline-actions"><Button variant="ghost" size="icon" aria-label={`Edit ${e.name}`} onClick={() => setEditing(e)}><Pencil /></Button><Button variant="ghost" size="icon" aria-label={`Delete ${e.name}`} onClick={() => setRemoving(e)}><Trash2 /></Button></div></Card>)}</div>}
    {editing && <ExpenseForm trip={trip} participants={participants} expenses={expenses} expense={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    {removing && <ConfirmDialog title={`Delete ${removing.name}?`} description="This removes the expense and recalculates balances. Recorded settlement payments are preserved; review tracked obligations after changing expenses." onClose={() => setRemoving(null)} onConfirm={() => run(() => laagService.deleteExpense(removing.id))} />}
    {detail && <Modal title={detail.name} description={`${detail.category} · ${detail.date} · ${detail.splitMethod} split`} onClose={() => setDetail(null)}>
      <ReceiptLayout title="Expense receipt" subjectLabel="Item" subject={detail.name} label={`${detail.name} expense receipt`}>
        <p className="receipt-note">{detail.category} · {detail.date} · {detail.splitMethod} split</p>
        {detail.description && <p className="receipt-note preserve-lines">{detail.description}</p>}
        <table className="receipt-table" aria-label="Expense share breakdown">
          <thead><tr><th scope="col">Participant</th><th scope="col">Assigned share</th><th scope="col">Personal share</th></tr></thead>
          <tbody>{detail.shares.map(p => <tr key={p.participantId}><th scope="row">{participantName(p.participantId)}</th><td>{formatMoney(p.amount, trip.currency)}</td><td>{formatMoney(detailPersonalShares.find(s => s.participantId === p.participantId)!.amount, trip.currency)}</td></tr>)}</tbody>
        </table>
        <p className="receipt-note">Personal shares reflect any trip-budget cover.</p>
        <dl className="receipt-totals">
          {detail.payers.map(p => <div key={p.participantId}><dt>Paid by {payerName(p.participantId)}</dt><dd>{formatMoney(p.amount, trip.currency)}</dd></div>)}
          <div className="receipt-balance"><dt>Expense total</dt><dd>{formatMoney(detail.amount, trip.currency)}</dd></div>
        </dl>
      </ReceiptLayout>
    </Modal>}
  </>
}
