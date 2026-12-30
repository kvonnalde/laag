import type { Currency } from '../types/models'

export function currencyDigits(currency: Currency): number {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
}

export function safeSum(values: number[]): number {
  const result = values.reduce((sum, n) => sum + BigInt(n), 0n)
  if (result > BigInt(Number.MAX_SAFE_INTEGER) || result < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new Error('Financial total exceeds the supported safe integer range.')
  }
  return Number(result)
}

export function parseDecimal(value: string, digits: number): number {
  const normalized = value.trim()
  const pattern = digits === 0 ? /^\d+$/ : new RegExp(`^\\d+(?:\\.\\d{1,${digits}})?$`)
  if (!pattern.test(normalized)) {
    throw new Error(`Enter a non-negative number with at most ${digits} decimal places.`)
  }
  const [whole, fraction = ''] = normalized.split('.')
  const result = BigInt(whole) * 10n ** BigInt(digits) + BigInt(fraction.padEnd(digits, '0') || '0')
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Amount is too large.')
  return Number(result)
}

export function parseMoney(value: string, currency: Currency): number {
  return parseDecimal(value, currencyDigits(currency))
}

export function moneyInput(amount: number, currency: Currency): string {
  const digits = currencyDigits(currency)
  const raw = String(amount).padStart(digits + 1, '0')
  return digits === 0 ? raw : `${raw.slice(0, -digits)}.${raw.slice(-digits)}`
}

export function formatMoney(amount: number, currency: Currency): string {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).format(amount / 10 ** currencyDigits(currency))
}
