import { tripBudgetPayerId, type Snapshot, type Trip } from '../types/models'
import { budgetSummary, calculateBalances, paidAmount, paymentStatus, personalExpenseShares, recommendSettlements } from '../domain/finance'
import { moneyInput } from '../domain/money'

export interface ReportSection { title: string; lines: string[] }
export interface FinancialReport { title: string; subtitle: string; sections: ReportSection[] }

export function buildReport(data: Snapshot, trip: Trip, participantId?: string): FinancialReport {
  const participants = data.participants.filter(p => p.tripId === trip.id)
  const expenses = data.expenses.filter(e => e.tripId === trip.id).sort((a,b) => a.date.localeCompare(b.date))
  const settlements = data.settlements.filter(s => s.tripId === trip.id)
  const balances = calculateBalances(participants, expenses, settlements)
  const budget = budgetSummary(trip.budget, expenses)
  const name = (id: string) => id === tripBudgetPayerId ? 'Trip budget' : participants.find(p => p.id === id)?.name ?? 'Unknown participant'
  const money = (n: number) => `${trip.currency} ${n < 0 ? '-' : ''}${moneyInput(Math.abs(n), trip.currency)}`
  if (participantId && !participants.some(p => p.id === participantId)) throw new Error('Participant not found in this trip.')
  const selected = participantId ? balances.filter(b => b.participantId === participantId) : balances
  const selectedExpenses = participantId ? expenses.filter(e => e.shares.some(s => s.participantId === participantId) || e.payers.some(p => p.participantId === participantId)) : expenses
  const selectedSettlements = participantId ? settlements.filter(s => s.fromId === participantId || s.toId === participantId) : settlements
  return {
    title: participantId ? `Individual statement: ${name(participantId)}` : 'Complete trip financial statement',
    subtitle: `${trip.name} | ${trip.destination}`,
    sections: [
      { title: 'Trip information', lines: [`Trip: ${trip.name}`, `Destination: ${trip.destination}`, `Dates: ${trip.startDate} to ${trip.endDate}`, `Currency: ${trip.currency} | Status: ${trip.status}`, `Description: ${trip.description || 'None'}`] },
      ...(!participantId ? [
        { title: 'Participants', lines: participants.map(p => `${p.name} (${p.active ? 'active' : 'inactive'})`) },
        { title: 'Budget summary', lines: [`Estimated budget: ${money(budget.budget)}`, `Total recorded expenses: ${money(budget.spent)}`, `Remaining budget: ${money(budget.remaining)}`, `Budget utilization: ${trip.budget ? `${Math.round(budget.utilization * 100)}%` : 'No budget set'}`, ...budget.categories.map(c => `${c.category}: ${money(c.amount)}`)] },
      ] : []),
      { title: participantId ? 'Expenses shared and contributions' : 'Expense breakdown, contributions and assigned shares',
        lines: selectedExpenses.flatMap(e => [`${e.date} | ${e.name} | ${e.category} | ${money(e.amount)} | ${e.splitMethod} split`,
          `Paid by: ${e.payers.map(p => `${name(p.participantId)} ${money(p.amount)}`).join('; ')}`,
          `Assigned shares: ${e.shares.map(s => `${name(s.participantId)} ${money(s.amount)}`).join('; ')}`,
          ...(e.payers.some(p => p.participantId === tripBudgetPayerId) ? [`Personal shares after trip-budget cover: ${personalExpenseShares(e).map(s => `${name(s.participantId)} ${money(s.amount)}`).join('; ')}`] : []),
          ...(e.description ? [`Notes: ${e.description}`] : []), '']) },
      { title: participantId ? 'Individual financial summary' : 'Participant financial summary and outstanding balances',
        lines: selected.flatMap(b => [`${name(b.participantId)}`, `Total contribution: ${money(b.paid)} | Total expense share: ${money(b.share)}`,
          `Original net balance: ${money(b.net)} (${b.net < 0 ? 'owed' : b.net > 0 ? 'receivable' : 'balanced'})`,
          `Payments sent: ${money(b.paymentsSent)} | Payments received: ${money(b.paymentsReceived)}`,
          `Remaining balance: ${money(b.remaining)} (${b.remaining < 0 ? 'owed' : b.remaining > 0 ? 'receivable' : 'settled'})`, '']) },
      { title: 'Tracked settlements and payment history', lines: selectedSettlements.flatMap(s => [
        `${name(s.fromId)} -> ${name(s.toId)} | Total owed: ${money(s.amount)} | Status: ${paymentStatus(s)}`,
        `Already paid: ${money(paidAmount(s))} | Remaining: ${money(s.amount - paidAmount(s))}`,
        ...s.payments.map(p => `${p.date} | ${money(p.amount)} | ${p.method}${p.notes ? ` | ${p.notes}` : ''}`), '',
      ]) },
      { title: 'Recommended remaining transfers (not payments)', lines: recommendSettlements(balances).filter(r => !participantId || r.fromId === participantId || r.toId === participantId).map(r => `${name(r.fromId)} -> ${name(r.toId)}: ${money(r.amount)}`) },
    ],
  }
}

export async function generatePdf(report: FinancialReport): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const response = await fetch('/fonts/NotoSans-Regular.ttf')
  if (!response.ok) throw new Error('Could not load the bundled report font. Reopen LAAG online once to finish offline installation.')
  const bytes = new Uint8Array(await response.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  const doc = new jsPDF({ compress: true })
  doc.addFileToVFS('NotoSans-Regular.ttf', btoa(binary))
  doc.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal')
  doc.setFont('NotoSans')
  let y = 24
  const pageHeight = doc.internal.pageSize.getHeight()
  const addLine = (line: string, size = 10, color = '#253832') => {
    doc.setFontSize(size); doc.setTextColor(color)
    const lines: string[] = doc.splitTextToSize(line || ' ', 174)
    for (const part of lines) {
      if (y > pageHeight - 22) { doc.addPage(); y = 24 }
      doc.text(part, 18, y); y += size * 0.48 + 2
    }
  }
  addLine('LAAG', 24, '#353535')
  addLine(report.title, 16)
  addLine(report.subtitle, 11)
  addLine(`Generated locally: ${new Date().toISOString()}`, 8, '#66756F')
  for (const section of report.sections) {
    y += 6
    if (y > pageHeight - 40) { doc.addPage(); y = 24 }
    addLine(section.title, 13, '#353535')
    for (const line of section.lines.length ? section.lines : ['No records.']) addLine(line)
  }
  const count = doc.getNumberOfPages()
  for (let page = 1; page <= count; page++) {
    doc.setPage(page); doc.setFontSize(8); doc.setTextColor('#66756F')
    doc.text(`LAAG | Private, local financial statement | ${page} / ${count}`, 18, pageHeight - 12)
  }
  return doc.output('blob')
}
