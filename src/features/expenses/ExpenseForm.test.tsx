import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { ExpenseForm } from './ExpenseForm'
import { expense, participants, trip } from '../../tests/fixtures'
import { laagService } from '../../services/laagService'
import { emptySnapshot, tripBudgetPayerId } from '../../types/models'
import { useLaagStore } from '../../stores/useLaagStore'

it('records a real multi-payer percentage expense with only included participants', async () => {
  useLaagStore.setState({ busy: false, error: null })
  const save = vi.spyOn(laagService, 'saveExpense').mockResolvedValue(emptySnapshot())
  const close = vi.fn()
  const user = userEvent.setup()
  render(<ExpenseForm trip={trip} participants={participants} expenses={[]} onClose={close} />)
  await user.type(screen.getByLabelText('Expense name'), 'Dinner')
  await user.type(screen.getByLabelText('Amount (PHP)'), '100.00')
  const payers = screen.getByRole('group', { name: 'Who paid?' })
  await user.click(within(payers).getByRole('checkbox', { name: 'Alice' }))
  await user.click(within(payers).getByRole('checkbox', { name: 'Bob' }))
  await user.type(screen.getByRole('textbox', { name: 'Alice paid amount' }), '60')
  await user.type(screen.getByRole('textbox', { name: 'Bob paid amount' }), '40')
  await user.selectOptions(screen.getByLabelText('Split method'), 'percentage')
  const sharing = screen.getByRole('group', { name: 'Who shares this expense?' })
  await user.click(within(sharing).getByRole('checkbox', { name: 'Cara' }))
  await user.clear(screen.getByRole('textbox', { name: 'Alice split value' }))
  await user.type(screen.getByRole('textbox', { name: 'Alice split value' }), '25')
  await user.clear(screen.getByRole('textbox', { name: 'Bob split value' }))
  await user.type(screen.getByRole('textbox', { name: 'Bob split value' }), '75')
  const preview = screen.getByRole('region', { name: 'Expense share preview' })
  expect(within(preview).getByRole('row', { name: /Alice/ })).toHaveTextContent('₱25.00')
  expect(within(preview).getByRole('row', { name: /Bob/ })).toHaveTextContent('₱75.00')
  expect(preview).toHaveTextContent('Expense total₱100.00')
  await user.click(screen.getByRole('button', { name: /^Save$/ }))
  expect(save).toHaveBeenCalledWith(expect.objectContaining({
    amount: 10000, payers: [{ participantId: 'alice', amount: 6000 }, { participantId: 'bob', amount: 4000 }],
    splitMethod: 'percentage', splitInputs: [{ participantId: 'alice', value: 2500 }, { participantId: 'bob', value: 7500 }],
  }))
  expect(close).toHaveBeenCalled()
  save.mockRestore()
})

it('records a trip-budget payment without assigning it to a participant', async () => {
  useLaagStore.setState({ busy: false, error: null })
  const save = vi.spyOn(laagService, 'saveExpense').mockResolvedValue(emptySnapshot())
  const close = vi.fn()
  const user = userEvent.setup()
  render(<ExpenseForm trip={trip} participants={participants} expenses={[]} onClose={close} />)
  await user.type(screen.getByLabelText('Expense name'), 'Funded tickets')
  await user.type(screen.getByLabelText('Amount (PHP)'), '50.00')
  await user.click(screen.getByRole('checkbox', { name: 'Trip budget' }))
  await user.click(screen.getByRole('button', { name: /^Save$/ }))
  expect(save).toHaveBeenCalledWith(expect.objectContaining({
    amount: 5000,
    payers: [{ participantId: tripBudgetPayerId, amount: 5000 }],
  }))
  expect(close).toHaveBeenCalled()
  save.mockRestore()
})

it('blocks spending beyond the remaining trip budget and allows a personal payer instead', async () => {
  useLaagStore.setState({ busy: false, error: null })
  const save = vi.spyOn(laagService, 'saveExpense').mockResolvedValue(emptySnapshot())
  const close = vi.fn()
  const user = userEvent.setup()
  render(<ExpenseForm trip={{ ...trip, budget: expense.amount }} participants={participants} expenses={[expense]} onClose={close} />)
  await user.type(screen.getByLabelText('Expense name'), 'Additional tickets')
  await user.type(screen.getByLabelText('Amount (PHP)'), '50.00')
  await user.click(screen.getByRole('checkbox', { name: 'Trip budget' }))
  await user.click(screen.getByRole('button', { name: /^Save$/ }))
  expect(screen.getByRole('alert')).toHaveTextContent('already used up')
  expect(save).not.toHaveBeenCalled()

  const payers = screen.getByRole('group', { name: 'Who paid?' })
  await user.click(within(payers).getByRole('checkbox', { name: 'Trip budget' }))
  await user.click(within(payers).getByRole('checkbox', { name: 'Alice' }))
  await user.click(screen.getByRole('button', { name: /^Save$/ }))
  expect(save).toHaveBeenCalledWith(expect.objectContaining({
    amount: 5000,
    payers: [{ participantId: 'alice', amount: 5000 }],
  }))
  expect(close).toHaveBeenCalled()
  save.mockRestore()
})
