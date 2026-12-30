import { afterEach, expect, it, vi } from 'vitest'
import { readFile } from 'node:fs/promises'
import { buildReport, generatePdf } from './reportService'
import { fixture, trip } from '../tests/fixtures'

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
it('provides an individual statement including shares, contribution and remaining balance', () => {
  const report = buildReport(fixture(), trip, 'bob')
  expect(report.title).toContain('Bob')
  const summary = report.sections.find(s => s.title === 'Individual financial summary')!
  expect(summary.lines.join(' ')).toContain('PHP 33.33')
  expect(summary.lines.join(' ')).toContain('Total contribution: PHP 0.00')
  expect(summary.lines.join(' ')).toContain('Remaining balance: PHP -33.33')
  expect(() => buildReport(fixture(), trip, 'missing')).toThrow('Participant')
})
