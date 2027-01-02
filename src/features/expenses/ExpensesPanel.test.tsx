import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it } from 'vitest'
import { fixture, trip } from '../../tests/fixtures'
import { useLaagStore } from '../../stores/useLaagStore'
import { emptySnapshot, tripBudgetPayerId } from '../../types/models'
import { ExpensesPanel } from './ExpensesPanel'

afterEach(() => {
  useLaagStore.setState({ data: emptySnapshot(), ready: false, error: null, busy: false })
})

it('shows assigned and personal shares in the expense receipt', async () => {
  const data = fixture()
  data.expenses[0].payers = [{ participantId: tripBudgetPayerId, amount: 4000 }, { participantId: 'alice', amount: 6000 }]
  useLaagStore.setState({ data, ready: true })
  render(<ExpensesPanel tripId={trip.id} />)
  await userEvent.setup().click(screen.getByRole('button', { name: /^Dinner Food/ }))
  const receipt = screen.getByRole('region', { name: 'Dinner expense receipt' })
  expect(within(receipt).getByRole('row', { name: /Alice/ })).toHaveTextContent('₱33.34₱20.00')
  expect(receipt).toHaveTextContent('Paid by Trip budget₱40.00')
  expect(receipt).toHaveTextContent('Expense total₱100.00')
})
