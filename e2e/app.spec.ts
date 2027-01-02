import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function createTrip(page: Page) {
  await page.goto('/')
  await expect(page.getByText('Developed by Kurt Vonn Alde')).toBeVisible()
  await page.getByRole('button', { name: 'New trip', exact: true }).click()
  await page.getByLabel('Trip name', { exact: true }).fill('Cebu adventure')
  await page.getByLabel('Destination', { exact: true }).fill('Cebu')
  await page.getByLabel('Estimated budget', { exact: true }).fill('1000')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Cebu adventure' })).toBeVisible()
}
async function addParticipant(page: Page, name: string) {
  await page.getByRole('button', { name: 'Add participant' }).first().click()
  await page.getByLabel('Participant name', { exact: true }).fill(name)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
}

test('full local workflow: expenses, partial settlements, PDF and persistent offline reopening', async ({ page, context }) => {
  await createTrip(page)
  await page.getByRole('navigation', { name: 'Trip workspace' }).getByRole('link', { name: 'Participants' }).click()
  await addParticipant(page, 'Alice')
  await addParticipant(page, 'Bob')
  await page.getByRole('navigation', { name: 'Trip workspace' }).getByRole('link', { name: 'Expenses' }).click()
  await page.getByRole('button', { name: 'Add expense' }).click()
  await page.getByLabel('Expense name', { exact: true }).fill('Beach dinner')
  await page.getByLabel('Amount (PHP)', { exact: true }).fill('100')
  await page.getByRole('group', { name: 'Who paid?' }).getByRole('checkbox', { name: 'Alice' }).check()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Beach dinner', exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: 'Trip workspace' }).getByRole('link', { name: 'Participants' }).click()
  await page.getByRole('button', { name: 'View finances for Alice' }).click()
  const participantStatement = page.getByRole('dialog', { name: 'Alice · breakdown' })
  await expect(participantStatement.getByRole('region', { name: 'Balance summary' })).toContainText('To receive: ₱50.00')
  const expenseLine = participantStatement.getByRole('article', { name: 'Expense: Beach dinner' })
  await expenseLine.getByText(/How it was divided/).click()
  await expect(expenseLine.getByRole('table', { name: 'Division of Beach dinner' })).toContainText('1 of 2 equal shares')
  expect(await participantStatement.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await participantStatement.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('navigation', { name: 'Trip workspace' }).getByRole('link', { name: 'Balances' }).click()
  if (page.viewportSize()!.width <= 900) {
    await expect(page.locator('.balance-item').filter({ hasText: 'Bob' })).toContainText('owes')
  } else {
    await expect(page.getByRole('row').filter({ hasText: 'Bob' })).toContainText('owes')
  }
  await page.getByRole('navigation', { name: 'Trip workspace' }).getByRole('link', { name: 'Settlements' }).click()
  await page.getByRole('button', { name: 'Track settlement' }).click()
  await expect(page.getByText('pending', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /See saved calculation/ }).click()
  const calculation = page.getByRole('dialog', { name: 'Expense share receipt' })
  await expect(calculation.getByText('Beach dinner')).toBeVisible()
  await expect(calculation.getByText('Expense breakdown')).toBeVisible()
  await expect(calculation.getByRole('region', { name: 'Bob expense receipt' })).toContainText('Total personal share₱50.00')
  await calculation.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Record payment' }).click()
  await page.getByLabel('Payment amount (PHP)', { exact: true }).fill('20')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('partial', { exact: true })).toBeVisible()
  await page.getByLabel('Choose participant', { exact: true }).selectOption({ label: 'Alice' })
  await page.getByRole('button', { name: 'View participant breakdown' }).click()
  const settlementStatement = page.getByRole('dialog', { name: 'Alice · breakdown' })
  await expect(settlementStatement.getByRole('region', { name: 'Balance summary' })).toContainText('To receive: ₱30.00')
  await expect(settlementStatement.getByRole('article', { name: 'Transfers with Bob' })).toContainText('₱30.00')
  await expect(settlementStatement.getByText('Received from Bob')).toBeVisible()
  await settlementStatement.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('navigation', { name: 'Trip workspace' }).getByRole('link', { name: 'Reports' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click()
  const pdf = await download
  expect(pdf.suggestedFilename()).toMatch(/complete-statement\.pdf$/)
  expect((await readFile((await pdf.path())!)).subarray(0, 5).toString()).toBe('%PDF-')
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) await new Promise<void>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }))
    return Boolean(registration.active)
  })
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Cebu adventure', exact: true })).toBeVisible()
  await expect(page.getByText('Offline · saved locally')).toBeVisible()
  const offlineDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click()
  expect((await offlineDownload).suggestedFilename()).toMatch(/\.pdf$/)
  await page.getByLabel('Participant', { exact: true }).selectOption({ label: 'Bob' })
  const individualDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download individual PDF' }).click()
  expect((await individualDownload).suggestedFilename()).toContain('Bob.pdf')
  await page.getByRole('navigation', { name: 'Trip workspace' }).getByRole('link', { name: 'Settlements' }).click()
  await expect(page.getByText('partial', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Record payment' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('paid', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('balances adapt to narrow screens and retain payment details', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await createTrip(page)
  await page.getByRole('navigation', { name: 'Trip workspace' }).getByRole('link', { name: 'Participants' }).click()
  await addParticipant(page, 'Alexanderthetravelerwithalongname')
  await addParticipant(page, 'Bob')
  await page.getByRole('navigation', { name: 'Trip workspace' }).getByRole('link', { name: 'Expenses' }).click()
  await page.getByRole('button', { name: 'Add expense' }).click()
  await page.getByLabel('Expense name', { exact: true }).fill('Dinner')
  await page.getByLabel('Amount (PHP)', { exact: true }).fill('1234567.89')
  await page.getByRole('group', { name: 'Who paid?' }).getByRole('checkbox', { name: 'Alexanderthetravelerwithalongname' }).check()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('navigation', { name: 'Trip workspace' }).getByRole('link', { name: 'Balances' }).click()

  for (const width of [320, 390, 440, 441, 600, 768, 900]) {
    await page.setViewportSize({ width, height: 900 })
    const navigation = page.getByRole('navigation', { name: 'Trip workspace' })
    const navLayout = await navigation.evaluate(nav => {
      const bounds = nav.getBoundingClientRect()
      const elements = [...nav.querySelectorAll('a')]
      const links = elements.map(link => link.getBoundingClientRect())
      return {
        fits: nav.scrollWidth <= nav.clientWidth && links.every(link => link.left >= bounds.left - 1 && link.right <= bounds.right + 1),
        overlaps: links.some((link, index) => links.slice(index + 1).some(other => link.left < other.right && link.right > other.left && link.top < other.bottom && link.bottom > other.top)),
        singleRow: links.every(link => Math.abs(link.top - links[0].top) < 1),
        contentsFit: elements.every((link, index) => [...link.children].filter(child => getComputedStyle(child).display !== 'none').every(child => {
          const box = child.getBoundingClientRect()
          return box.left >= links[index].left - 1 && box.right <= links[index].right + 1
        })),
      }
    })
    expect(navLayout).toEqual({ fits: true, overlaps: false, singleRow: true, contentsFit: true })
    await expect(navigation.getByRole('link')).toHaveCount(6)
    await expect(navigation.getByRole('link', { name: 'Balances' })).toHaveAttribute('aria-current', 'page')
    const item = page.locator('.balance-item').filter({ hasText: 'Alexanderthetravelerwithalongname' })
    await expect(item).toBeVisible()
    await expect(item.locator('summary')).toContainText('Contribution')
    await expect(item.locator('summary')).toContainText('Expense share')
    await expect(item.locator('summary')).toContainText('+₱617,283.94')
    if (width <= 600) {
      const alignment = await page.locator('.balance-item').evaluateAll(items => items.map(row => ({
        name: row.querySelector('.balance-person strong')!.getBoundingClientRect().left,
        contribution: row.querySelectorAll('.balance-stat')[0].getBoundingClientRect().left,
        share: row.querySelectorAll('.balance-stat')[1].getBoundingClientRect().left,
        badge: row.querySelector('.balance-badge')!.getBoundingClientRect().right,
        chevron: row.querySelector('.balance-chevron')!.getBoundingClientRect().right,
      })))
      for (const row of alignment) {
        expect(Math.abs(row.name - row.contribution)).toBeLessThanOrEqual(1)
        expect(Math.abs(row.share - alignment[0].share)).toBeLessThanOrEqual(1)
        expect(Math.abs(row.badge - alignment[0].badge)).toBeLessThanOrEqual(1)
        expect(Math.abs(row.chevron - alignment[0].chevron)).toBeLessThanOrEqual(1)
      }
    }
    await item.locator('summary').click()
    await expect(item.locator('dl')).toContainText('Original net')
    await expect(item.locator('dl')).toContainText('Sent / received')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await expect.poll(() => item.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    await item.locator('summary').click()
  }
  await page.setViewportSize({ width: 320, height: 900 })
  for (const name of ['Overview', 'Expenses', 'Participants', 'Balances', 'Settlements', 'Reports', 'Balances']) {
    const link = page.getByRole('navigation', { name: 'Trip workspace' }).getByRole('link', { name, exact: true })
    await link.click()
    await expect(link).toHaveAttribute('aria-current', 'page')
  }
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect(page.getByRole('row').filter({ hasText: 'Alexanderthetravelerwithalongname' })).toContainText('to receive')
  await page.setViewportSize({ width: 320, height: 900 })
  await page.getByRole('navigation', { name: 'Trip workspace' }).getByRole('link', { name: 'Settlements' }).click()
  await page.getByRole('button', { name: /See calculation: Bob owes/ }).click()
  const calculation = page.getByRole('dialog', { name: 'Expense share receipt' })
  const receipt = calculation.getByRole('region', { name: 'Bob expense receipt' })
  expect(await receipt.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  expect((await calculation.boundingBox())!.width).toBeLessThanOrEqual(293)
  for (const table of await calculation.locator('.calculation-table').all()) {
    expect(await table.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  }
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect.poll(async () => (await calculation.boundingBox())!.width).toBeGreaterThanOrEqual(900)
})

test('invalid imports preserve data; replace requires verified recovery backup', async ({ page }) => {
  await createTrip(page)
  await page.goto('/#/settings')
  await page.getByLabel('Import a JSON backup').setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"LAAG","version":999}') })
  await expect(page.getByRole('alert')).toBeVisible()
  await page.goto('/#/trips')
  await expect(page.getByRole('heading', { name: 'Cebu adventure' })).toBeVisible()
  await page.goto('/#/settings')
  const incoming = { app: 'LAAG', version: 1, exportedAt: '2026-12-30T00:00:00.000Z', data: { trips: [], participants: [], expenses: [], settlements: [] } }
  await page.getByLabel('Import a JSON backup').setInputFiles({ name: 'valid.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(incoming)) })
  await page.getByLabel('Restoration mode').selectOption('replace')
  await expect(page.getByRole('button', { name: 'Restore backup', exact: true })).toBeDisabled()
  const recovery = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save recovery backup' }).click()
  const file = await recovery
  expect(file.suggestedFilename()).toContain('recovery')
  const recovered = JSON.parse(await readFile((await file.path())!, 'utf8'))
  expect(recovered.data.trips[0].name).toBe('Cebu adventure')
  await page.getByRole('checkbox', { name: 'I have verified my recovery backup', exact: false }).check()
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click()
  await expect(page.getByText('Backup restored successfully.', { exact: false })).toBeVisible()
  await page.goto('/#/trips')
  await expect(page.getByRole('heading', { name: 'The next adventure starts here' })).toBeVisible()
})

test('backup export, destructive deletion and validated restoration', async ({ page }) => {
  await createTrip(page)
  await page.goto('/#/settings')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JSON backup' }).click()
  const backup = await download
  const path = await backup.path()
  expect(path).toBeTruthy()
  await page.goto('/#/trips')
  await page.getByRole('heading', { name: 'Cebu adventure' }).click()
  await page.getByRole('button', { name: 'Delete trip', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'The next adventure starts here' })).toBeVisible()
  await page.goto('/#/settings')
  await page.getByLabel('Import a JSON backup').setInputFiles(path!)
  await expect(page.getByRole('heading', { name: 'Restore validated backup' })).toBeVisible()
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click()
  await expect(page.getByText('Backup restored successfully.', { exact: false })).toBeVisible()
  await page.goto('/#/trips')
  await expect(page.getByRole('heading', { name: 'Cebu adventure' })).toBeVisible()
})
