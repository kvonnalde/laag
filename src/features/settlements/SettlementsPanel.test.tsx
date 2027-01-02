import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { explainSettlement, splitExpense } from '../../domain/finance'
import { fixture, participants, trip } from '../../tests/fixtures'
import { useLaagStore } from '../../stores/useLaagStore'
import { SettlementsPanel } from './SettlementsPanel'

afterEach(() => {
  useLaagStore.setState({ data: { trips: [], participants: [], expenses: [], settlements: [] }, ready: false, error: null, busy: false })
  vi.restoreAllMocks()
})

it('shows itemized receipt shares and overall balances for either participant', async () => {
  const data = fixture()
  data.expenses[0].payers = [{ participantId: 'alice', amount: 7000 }, { participantId: 'cara', amount: 3000 }]
  const splitInputs = [{ participantId: 'alice', value: 2000 }, { participantId: 'bob', value: 4000 }]
  data.expenses.push({ ...data.expenses[0], id: 'gas', name: 'Gas', amount: 6000, category: 'Transport', payers: [{ participantId: 'alice', amount: 6000 }], splitMethod: 'custom', splitInputs, shares: splitExpense(6000, 'custom', splitInputs) })
  useLaagStore.setState({ data, ready: true, error: null, busy: false })
  const user = userEvent.setup()
  render(<SettlementsPanel tripId={trip.id} />)

  await user.click(screen.getByRole('button', { name: /See calculation: Bob owes Alice/ }))
  const dialog = screen.getByRole('dialog', { name: 'Expense share receipt' })
  const receipt = within(dialog).getByRole('region', { name: 'Bob expense receipt' })
  const dinner = within(receipt).getByRole('row', { name: /Dinner/ })
  const gas = within(receipt).getByRole('row', { name: /Gas/ })
  expect(dinner).toHaveTextContent('₱100.00₱33.33')
  expect(dinner).toHaveTextContent('Alice ₱70.00, Cara ₱30.00')
  expect(gas).toHaveTextContent('₱60.00₱40.00')
  expect(receipt).toHaveTextContent('Grand total · listed expenses₱160.00')
  expect(receipt).toHaveTextContent('Total personal share₱73.33')
  expect(receipt).toHaveTextContent('To pay₱73.33')
  await user.click(within(dialog).getByRole('button', { name: 'Alice', pressed: false }))
  const aliceReceipt = within(dialog).getByRole('region', { name: 'Alice expense receipt' })
  expect(within(aliceReceipt).getByRole('row', { name: /Gas/ })).toHaveTextContent('₱60.00₱20.00')
  expect(aliceReceipt).toHaveTextContent('Total personal share₱53.34')
  expect(aliceReceipt).toHaveTextContent('To receive₱76.66')
})

it('shows the saved calculation for a tracked settlement, not later expense edits', async () => {
  const data = fixture()
  const recommendation = { fromId: 'bob', toId: 'alice', amount: 3333 }
  const calculation = explainSettlement(participants, data.expenses, [], recommendation.fromId, recommendation.toId)
  data.settlements.push({ id: 'settlement-1', tripId: trip.id, ...recommendation, payments: [], createdAt: trip.createdAt, calculation })
  data.expenses[0].name = 'Dinner, edited later'
  data.expenses[0].amount = 12000
  data.expenses[0].payers[0].amount = 12000
  data.expenses[0].shares = data.expenses[0].shares.map(s => ({ ...s, amount: 4000 }))
  useLaagStore.setState({ data, ready: true, error: null, busy: false })
  const user = userEvent.setup()
  render(<SettlementsPanel tripId={trip.id} />)

  await user.click(screen.getByRole('button', { name: /See saved calculation/ }))
  const dialog = screen.getByRole('dialog', { name: 'Expense share receipt' })
  expect(within(dialog).getByText(/Saved when this settlement was created/)).toBeInTheDocument()
  expect(within(dialog).getByText('Dinner')).toBeInTheDocument()
  expect(within(dialog).queryByText('Dinner, edited later')).not.toBeInTheDocument()
  expect(within(dialog).getByRole('region', { name: 'Bob expense receipt' })).toHaveTextContent('Grand total · listed expenses₱100.00')
  await user.click(within(dialog).getByRole('button', { name: 'Bob · full breakdown' }))
  const statement = screen.getByRole('dialog', { name: 'Bob · breakdown' })
  expect(within(statement).getByRole('article', { name: 'Expense: Dinner, edited later' })).toBeInTheDocument()
  expect(screen.queryByRole('dialog', { name: 'Expense share receipt' })).not.toBeInTheDocument()
})

it('offers a participant statement even after all tracked payments have been completed', async () => {
  const data = fixture()
  data.settlements.push(
    { id: 's1', tripId: trip.id, fromId: 'bob', toId: 'alice', amount: 3333, createdAt: trip.createdAt, payments: [{ id: 'p1', amount: 3333, date: trip.startDate, method: 'Cash', notes: '' }] },
    { id: 's2', tripId: trip.id, fromId: 'cara', toId: 'alice', amount: 3333, createdAt: trip.createdAt, payments: [{ id: 'p2', amount: 3333, date: trip.startDate, method: 'Cash', notes: '' }] },
  )
  useLaagStore.setState({ data, ready: true })
  const user = userEvent.setup()
  render(<SettlementsPanel tripId={trip.id} />)
  await user.selectOptions(screen.getByLabelText('Choose participant'), 'alice')
  await user.click(screen.getByRole('button', { name: 'View participant breakdown' }))
  const dialog = screen.getByRole('dialog', { name: 'Alice · breakdown' })
  expect(within(dialog).getByRole('region', { name: 'Balance summary' })).toHaveTextContent('Fully balanced')
  expect(within(dialog).getByText('Received from Bob')).toBeInTheDocument()
  expect(within(dialog).getByText('Received from Cara')).toBeInTheDocument()
})
