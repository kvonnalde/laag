import { afterEach, expect, it, vi } from 'vitest'
import { readFile } from 'node:fs/promises'
import { buildReport, generatePdf } from './reportService'
import { fixture, trip } from '../tests/fixtures'
import { tripBudgetPayerId } from '../types/models'

afterEach(() => vi.unstubAllGlobals())

it('includes complete financial and payment sections using exact currency amounts', () => {
  const report = buildReport(fixture(), trip)
  const text = JSON.stringify(report)
  for (const required of ['Budget summary', 'Participants', 'Alice', 'Bob', 'Cara', 'Dinner', 'PHP 100.00', 'Payment', 'outstanding', 'Recommended']) {
    expect(text.toLowerCase()).toContain(required.toLowerCase())
  }
})
it('generates a real multipage PDF locally with the bundled font and long content', async () => {
  const bytes = await readFile('public\\fonts\\NotoSans-Regular.ttf')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => Uint8Array.from(bytes).buffer }))
  const report = buildReport(fixture(), trip)
  report.receipt.items = Array.from({ length: 60 }, (_, i) => ({
    name: `Expense ${i}`, details: 'Long item detail '.repeat(40), total: 'PHP 100.00', shares: ['Alice: PHP 33.34', 'Bob: PHP 33.33', 'Cara: PHP 33.33'],
  }))
  report.sections.push({ title: 'Long trip history', lines: Array.from({ length: 160 }, (_, i) => `Record ${i}: ${'A meaningful trip detail. '.repeat(12)}`) })
  const blob = await generatePdf(report)
  // jsPDF's Blob uses the jsdom window, whose Blob is read through FileReader.
  const text = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })
  expect(text.startsWith('%PDF-')).toBe(true)
  const pageCount = /\/Type \/Pages[\s\S]*?\/Count (\d+)/.exec(text)
  expect(Number(pageCount?.[1])).toBeGreaterThan(1)
})
it('builds itemized receipts with personal shares, budget cover and recorded payments', () => {
  const data = fixture()
  data.expenses[0].payers = [{ participantId: tripBudgetPayerId, amount: 4000 }, { participantId: 'alice', amount: 6000 }]
  data.settlements.push({ id: 's1', tripId: trip.id, fromId: 'bob', toId: 'alice', amount: 2000, createdAt: trip.createdAt,
    payments: [{ id: 'p1', amount: 1000, date: trip.startDate, method: 'Cash', notes: '' }] })
  const complete = buildReport(data, trip).receipt
  expect(complete.total).toBe('PHP 100.00')
  expect(complete.items[0]).toMatchObject({
    name: 'Dinner', total: 'PHP 100.00', shares: ['Alice: PHP 20.00', 'Bob: PHP 20.00', 'Cara: PHP 20.00'],
  })
  expect(complete.items[0].details).toContain('Trip budget PHP 40.00')
  expect(complete.balances.find(b => b.name === 'Alice')).toMatchObject({ share: 'PHP 20.00', paid: 'PHP 60.00', remaining: 'To receive: PHP 30.00' })
  const individual = buildReport(data, trip, 'bob').receipt
  expect(individual.items[0].shares).toEqual(['PHP 20.00'])
  expect(individual.balances).toEqual([{ name: 'Bob', share: 'PHP 20.00', paid: 'PHP 0.00', remaining: 'To pay: PHP 10.00' }])
})
it('provides an individual statement including shares, contribution and remaining balance', () => {
  const report = buildReport(fixture(), trip, 'bob')
  expect(report.title).toContain('Bob')
  const summary = report.sections.find(s => s.title === 'Individual financial summary')!
  expect(summary.lines.join(' ')).toContain('PHP 33.33')
  expect(summary.lines.join(' ')).toContain('Total contribution: PHP 0.00')
  expect(summary.lines.join(' ')).toContain('Remaining balance: PHP -33.33')
  expect(() => buildReport(fixture(), trip, 'missing')).toThrow('Participant')
})
