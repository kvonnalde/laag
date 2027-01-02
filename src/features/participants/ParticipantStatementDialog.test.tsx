import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it } from 'vitest'
import { fixture, trip } from '../../tests/fixtures'
import { useLaagStore } from '../../stores/useLaagStore'
import { emptySnapshot, tripBudgetPayerId } from '../../types/models'
import { ParticipantsPanel } from './ParticipantsPanel'
import { ParticipantStatementDialog } from './ParticipantStatementDialog'

afterEach(() => {
  useLaagStore.setState({ data: emptySnapshot(), ready: false, error: null, busy: false })
})

it('opens an itemized participant statement with each person’s split and recorded repayments', async () => {
  const data = fixture()
  data.settlements.push({
    id: 's1', tripId: trip.id, fromId: 'bob', toId: 'alice', amount: 3333, createdAt: trip.createdAt,
    payments: [{ id: 'p1', amount: 1000, date: trip.startDate, method: 'Cash', notes: 'Deposit received' }],
  })
  useLaagStore.setState({ data, ready: true })
  const user = userEvent.setup()
  render(<ParticipantsPanel tripId={trip.id} />)
  await user.click(screen.getByRole('button', { name: 'View finances for Alice' }))
  const dialog = screen.getByRole('dialog', { name: 'Alice · breakdown' })
  expect(within(dialog).getByRole('heading', { name: 'Alice · breakdown' })).toHaveFocus()
  const summary = within(dialog).getByRole('region', { name: 'Balance summary' })
  expect(summary).toHaveTextContent('To receive: ₱56.66')
  expect(summary).toHaveTextContent('₱100.00 − ₱33.34 + ₱0.00 − ₱10.00 = ₱56.66')
  const receipt = within(dialog).getByRole('region', { name: 'Alice participant receipt' })
  expect(within(receipt).getByRole('row', { name: /Dinner/ })).toHaveTextContent('₱100.00₱33.34')
  expect(receipt).toHaveTextContent('To receive₱56.66')
  const bob = within(dialog).getByRole('article', { name: 'Transfers with Bob' })
  expect(bob).toHaveTextContent('Owes Alice · tracked₱23.33')
  expect(bob).toHaveTextContent('Already received from them₱10.00')
  const cara = within(dialog).getByRole('article', { name: 'Transfers with Cara' })
  expect(cara).toHaveTextContent('Suggested payment to Alice₱33.33')
  const dinner = within(dialog).getByRole('article', { name: 'Expense: Dinner' })
  expect(dinner).toHaveTextContent('Alice’s personal share₱33.34')
  await user.click(within(dinner).getByText(/How it was divided/))
  const division = within(dinner).getByRole('table', { name: 'Division of Dinner' })
  expect(within(division).getByRole('row', { name: /Alice.*1 of 3 equal shares/ })).toHaveTextContent('₱33.34')
  expect(within(division).getByRole('row', { name: /Bob.*1 of 3 equal shares/ })).toHaveTextContent('₱33.33')
  expect(within(division).getByRole('row', { name: /Cara.*1 of 3 equal shares/ })).toHaveTextContent('₱33.33')
  const grandTotals = within(dialog).getByLabelText('Expense grand totals')
  expect(grandTotals).toHaveTextContent('Grand total · listed expenses₱100.00')
  expect(grandTotals).toHaveTextContent('Total personal share₱33.34')
  expect(within(dialog).getByText('Deposit received')).toBeInTheDocument()
  expect(within(dialog).getByText('Received from Bob')).toBeInTheDocument()
})

it('separates the original split from fund-covered and personal shares', async () => {
  const data = fixture()
  data.expenses[0].payers = [{ participantId: tripBudgetPayerId, amount: 4000 }, { participantId: 'alice', amount: 6000 }]
  useLaagStore.setState({ data, ready: true })
  const user = userEvent.setup()
  render(<ParticipantStatementDialog tripId={trip.id} participantId="alice" onClose={() => {}} />)
  const dinner = screen.getByRole('article', { name: 'Expense: Dinner' })
  expect(dinner).toHaveTextContent('Trip budget₱40.00')
  expect(dinner).toHaveTextContent('Alice’s personal share₱20.00')
  expect(dinner).toHaveTextContent('Share covered by trip budget₱13.34')
  expect(screen.getByRole('region', { name: 'Alice participant receipt' })).toHaveTextContent('Total personal share₱20.00')
  await user.click(within(dinner).getByText(/How it was divided/))
  const division = within(dinner).getByRole('table', { name: 'Division of Dinner' })
  const alice = within(division).getByRole('row', { name: /Alice.*1 of 3 equal shares/ })
  expect(within(alice).getAllByRole('cell').map(cell => cell.textContent)).toEqual(['₱33.34', '₱13.34', '₱20.00'])
  const totals = screen.getByLabelText('Expense grand totals')
  expect(totals).toHaveTextContent('Total assigned share₱33.34')
  expect(totals).toHaveTextContent('Less trip-budget cover₱13.34')
  expect(totals).toHaveTextContent('Total personal share₱20.00')
})
