import { useState } from 'react'
import { currencies, type Trip } from '../../types/models'
import { laagService, newId, today } from '../../services/laagService'
import { errorMessage, useLaagStore } from '../../stores/useLaagStore'
import { moneyInput, parseMoney } from '../../domain/money'
import { Field, FormActions, FormError, Modal, MoneyField } from '../../components/common'
import { Input } from '../../components/ui/input'
import { Textarea } from '../../components/ui/textarea'

export function TripForm({ trip, onClose, onSaved }: { trip?: Trip; onClose(): void; onSaved?(id: string): void }) {
  const [form, setForm] = useState({ name: trip?.name ?? '', destination: trip?.destination ?? '',
    startDate: trip?.startDate ?? today(), endDate: trip?.endDate ?? today(),
    currency: trip?.currency ?? 'PHP', status: trip?.status ?? 'planned', description: trip?.description ?? '' })
  const [budget, setBudget] = useState(trip ? moneyInput(trip.budget, trip.currency) : '')
  const [error, setError] = useState<string | null>(null)
  const run = useLaagStore(s => s.run)
  const update = <K extends keyof typeof form>(key: K, value: typeof form[K]) => setForm({ ...form, [key]: value })
  return <Modal title={trip ? 'Edit trip' : 'Create a trip'} onClose={onClose}><form onSubmit={async e => {
    e.preventDefault(); setError(null)
    try {
      const id = trip?.id ?? newId()
      if (await run(() => laagService.saveTrip({ ...form, id, budget: parseMoney(budget || '0', form.currency) }))) { onClose(); onSaved?.(id) }
    } catch (err) { setError(errorMessage(err)) }
  }}>
    <Field label="Trip name"><Input required maxLength={120} value={form.name} onChange={e => update('name', e.target.value)} placeholder="A little adventure..." /></Field>
    <Field label="Destination"><Input required maxLength={120} value={form.destination} onChange={e => update('destination', e.target.value)} placeholder="Where are you heading?" /></Field>
    <div className="form-grid"><Field label="Start date"><Input type="date" required value={form.startDate} onChange={e => update('startDate', e.target.value)} /></Field><Field label="End date"><Input type="date" required min={form.startDate} value={form.endDate} onChange={e => update('endDate', e.target.value)} /></Field></div>
    <div className="form-grid"><Field label="Currency"><select value={form.currency} onChange={e => update('currency', e.target.value as Trip['currency'])}>{currencies.map(c => <option key={c}>{c}</option>)}</select></Field><MoneyField label="Estimated budget" value={budget} onChange={setBudget} /></div>
    <Field label="Status"><select value={form.status} onChange={e => update('status', e.target.value as Trip['status'])}>{['planned', 'active', 'completed', 'archived'].map(s => <option key={s}>{s}</option>)}</select></Field>
    <Field label="Description"><Textarea maxLength={2000} value={form.description} onChange={e => update('description', e.target.value)} /></Field>
    <FormError error={error} /><FormActions onCancel={onClose} />
  </form></Modal>
}
