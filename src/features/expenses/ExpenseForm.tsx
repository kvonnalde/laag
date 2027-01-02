import { useState } from 'react'
import { categories, splitMethods, tripBudgetPayerId, type Expense, type Participant, type Trip } from '../../types/models'
import { splitExpense } from '../../domain/finance'
import { formatMoney, moneyInput, parseDecimal, parseMoney, safeSum } from '../../domain/money'
import { laagService, newId, today } from '../../services/laagService'
import { errorMessage, useLaagStore } from '../../stores/useLaagStore'
import { Field, FormActions, FormError, Modal, MoneyField } from '../../components/common'
import { Receipt } from '../../components/Receipt'
import { Input } from '../../components/ui/input'
import { Textarea } from '../../components/ui/textarea'

export function ExpenseForm({ trip, participants, expenses, expense, onClose }: { trip: Trip; participants: Participant[]; expenses: Expense[]; expense?: Expense; onClose(): void }) {
  const eligible = participants.filter(p => p.active || expense?.payers.some(a => a.participantId === p.id) || expense?.shares.some(a => a.participantId === p.id))
  const [name, setName] = useState(expense?.name ?? '')
  const [amount, setAmount] = useState(expense ? moneyInput(expense.amount, trip.currency) : '')
  const [category, setCategory] = useState<Expense['category']>(expense?.category ?? 'Food & drinks')
  const [date, setDate] = useState(expense?.date ?? today())
  const [description, setDescription] = useState(expense?.description ?? '')
  const [method, setMethod] = useState<Expense['splitMethod']>(expense?.splitMethod ?? 'equal')
  const [payers, setPayers] = useState<Record<string, string>>(Object.fromEntries(expense?.payers.map(p => [p.participantId, moneyInput(p.amount, trip.currency)]) ?? []))
  const [sharing, setSharing] = useState<Record<string, string>>(Object.fromEntries(expense
    ? expense.splitInputs.map(s => [s.participantId, expense.splitMethod === 'custom' ? moneyInput(s.value, trip.currency) : expense.splitMethod === 'percentage' ? (s.value / 100).toFixed(2) : String(s.value)])
    : eligible.map(p => [p.id, '1'])))
  const budgetSpentOutsideExpense = safeSum(expenses.filter(e => e.id !== expense?.id).map(e => e.amount))
  const budgetAvailable = Math.max(0, trip.budget - budgetSpentOutsideExpense)
  const [error, setError] = useState<string | null>(null)
  const run = useLaagStore(s => s.run)
  function toggle(record: Record<string, string>, id: string, checked: boolean, set: (record: Record<string, string>) => void, fallback: string) {
    const next = { ...record }
    if (checked) next[id] = fallback
    else delete next[id]
    set(next)
  }
  const buildInputs = () => Object.entries(sharing).map(([participantId, value]) => ({ participantId,
    value: method === 'equal' ? 1 : method === 'custom' ? parseMoney(value || '0', trip.currency) : parseDecimal(value || '0', method === 'percentage' ? 2 : 0) }))
  let preview: ReturnType<typeof splitExpense> = []
  let previewError = ''
  try { if (amount) preview = splitExpense(parseMoney(amount, trip.currency), method, buildInputs()) }
  catch (err) { previewError = errorMessage(err) }
  return <Modal title={expense ? 'Edit expense' : 'Add expense'} description="Record who paid and who shared. All amounts are saved exactly in minor currency units." onClose={onClose}><form onSubmit={async e => {
    e.preventDefault(); setError(null)
    try {
      const total = parseMoney(amount, trip.currency)
      const contributions = Object.entries(payers).map(([participantId, value]) => ({ participantId, amount: parseMoney(value || (Object.keys(payers).length === 1 ? amount : '0'), trip.currency) }))
      const budgetContribution = contributions.find(p => p.participantId === tripBudgetPayerId)?.amount ?? 0
      if (budgetContribution > budgetAvailable) {
        setError(budgetAvailable === 0
          ? 'The trip budget is already used up. Select participant payer(s) to cover this expense from personal funds.'
          : `Only ${formatMoney(budgetAvailable, trip.currency)} remains in the trip budget. Reduce its amount and assign the rest to participant payer(s).`)
        return
      }
      if (await run(() => laagService.saveExpense({ id: expense?.id ?? newId(), tripId: trip.id, name, amount: total, category, date, description, payers: contributions, splitMethod: method, splitInputs: buildInputs() }))) onClose()
    } catch (err) { setError(errorMessage(err)) }
  }}>
    <Field label="Expense name"><Input required maxLength={120} value={name} onChange={e => setName(e.target.value)} placeholder="Dinner by the beach" /></Field>
    <div className="form-grid"><MoneyField label={`Amount (${trip.currency})`} value={amount} onChange={setAmount} /><Field label="Category"><select value={category} onChange={e => setCategory(e.target.value as Expense['category'])}>{categories.map(c => <option key={c}>{c}</option>)}</select></Field></div>
    <Field label="Expense date"><Input required type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
    <fieldset className="allocation-fieldset"><legend>Who paid?</legend><p className="muted small">Choose one or more payers. Their amounts must add up to the expense total. Trip-budget payments are covered by the fund, not owed by participants.</p><p className={budgetAvailable ? 'muted small' : 'notice warning small'}>{budgetAvailable ? `${formatMoney(budgetAvailable, trip.currency)} remains in the trip budget. Any excess must be assigned to participant payer(s).` : 'The trip budget is used up. Select participant payer(s) to pay from personal funds.'}</p>{eligible.map(p => <div className="allocation-row" key={p.id}><label className="checkbox-label"><input type="checkbox" checked={p.id in payers} onChange={e => toggle(payers, p.id, e.target.checked, setPayers, '')} />{p.name}</label>{p.id in payers && <Input aria-label={`${p.name} paid amount`} inputMode="decimal" placeholder={Object.keys(payers).length === 1 ? amount || 'Full amount' : '0.00'} value={payers[p.id]} onChange={e => setPayers({ ...payers, [p.id]: e.target.value })} />}</div>)}<div className="allocation-row" key={tripBudgetPayerId}><label className="checkbox-label"><input type="checkbox" checked={tripBudgetPayerId in payers} onChange={e => toggle(payers, tripBudgetPayerId, e.target.checked, setPayers, '')} />Trip budget</label>{tripBudgetPayerId in payers && <Input aria-label="Trip budget paid amount" inputMode="decimal" placeholder={Object.keys(payers).length === 1 ? amount || 'Full amount' : '0.00'} value={payers[tripBudgetPayerId]} onChange={e => setPayers({ ...payers, [tripBudgetPayerId]: e.target.value })} />}</div></fieldset>
    <Field label="Split method"><select value={method} onChange={e => {
      const next = e.target.value as Expense['splitMethod']
      setMethod(next); setSharing(Object.fromEntries(Object.keys(sharing).map(id => [id, next === 'equal' || next === 'shares' ? '1' : '0'])))
    }}>{splitMethods.map(m => <option key={m} value={m}>{m === 'custom' ? 'Custom amounts' : m === 'shares' ? 'Share-based' : m === 'percentage' ? 'Percentage' : 'Equal split'}</option>)}</select></Field>
    <fieldset className="allocation-fieldset"><legend>Who shares this expense?</legend><p className="muted small">{method === 'equal' ? 'Equal shares; leftover minor units go in participant order.' : method === 'percentage' ? 'Enter percentages totaling 100% (up to two decimal places).' : method === 'custom' ? 'Assigned amounts must equal the total.' : 'Enter whole-number weights, such as 1, 2, 3.'}</p>{eligible.map(p => <div className="allocation-row" key={p.id}><label className="checkbox-label"><input type="checkbox" checked={p.id in sharing} onChange={e => toggle(sharing, p.id, e.target.checked, setSharing, method === 'shares' || method === 'equal' ? '1' : '0')} />{p.name}</label>{p.id in sharing && method !== 'equal' && <Input aria-label={`${p.name} split value`} inputMode="decimal" value={sharing[p.id]} onChange={e => setSharing({ ...sharing, [p.id]: e.target.value })} />}{method === 'equal' && p.id in sharing && <span className="muted">{formatMoney(preview.find(s => s.participantId === p.id)?.amount ?? 0, trip.currency)}</span>}</div>)}</fieldset>
    {previewError && <p className="notice warning small">{previewError}</p>}
    {preview.length > 0 && <Receipt title="Share preview" subjectLabel="Item" subject={name || 'New expense'} label="Expense share preview">
      <p className="receipt-note">Assigned shares before any trip-budget cover.</p>
      <table className="receipt-table" aria-label="Preview of assigned shares"><thead><tr><th scope="col">Participant</th><th scope="col">Assigned share</th></tr></thead><tbody>
        {preview.map(s => <tr key={s.participantId}><th scope="row">{participants.find(p => p.id === s.participantId)?.name}</th><td>{formatMoney(s.amount, trip.currency)}</td></tr>)}
      </tbody></table>
      <dl className="receipt-totals"><div className="receipt-balance"><dt>Expense total</dt><dd>{formatMoney(safeSum(preview.map(s => s.amount)), trip.currency)}</dd></div></dl>
    </Receipt>}
    <Field label="Description"><Textarea maxLength={2000} value={description} onChange={e => setDescription(e.target.value)} /></Field><FormError error={error} /><FormActions onCancel={onClose} />
  </form></Modal>
}
