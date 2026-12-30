import { z } from 'zod'

export const currencies = ['PHP', 'USD', 'EUR', 'GBP', 'JPY', 'KRW', 'AUD', 'CAD', 'SGD', 'THB', 'IDR', 'INR', 'KWD'] as const
export const categories = ['Transport', 'Accommodation', 'Food & drinks', 'Activities', 'Shopping', 'Other'] as const
export const splitMethods = ['equal', 'custom', 'percentage', 'shares'] as const
const id = z.string().min(1).max(100)
export const moneySchema = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
const text = z.string().trim().min(1).max(120)
const description = z.string().max(2000)
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}, 'Enter a valid calendar date')
const timestamp = z.string().datetime()

export const tripSchema = z.object({
  id, name: text, destination: text, startDate: dateSchema, endDate: dateSchema,
  currency: z.enum(currencies), budget: moneySchema, description,
  status: z.enum(['planned', 'active', 'completed', 'archived']), createdAt: timestamp, updatedAt: timestamp,
}).strict().refine(t => t.endDate >= t.startDate, 'End date must be on or after start date')

export const participantSchema = z.object({ id, tripId: id, name: text, active: z.boolean() }).strict()
export const allocationSchema = z.object({ participantId: id, amount: moneySchema }).strict()
export const expenseSchema = z.object({
  id, tripId: id, name: text, amount: moneySchema.refine(n => n > 0, 'Amount must be positive'),
  category: z.enum(categories), date: dateSchema, description,
  payers: z.array(allocationSchema).min(1),
  splitMethod: z.enum(splitMethods),
  splitInputs: z.array(z.object({ participantId: id, value: moneySchema }).strict()).min(1),
  shares: z.array(allocationSchema).min(1), createdAt: timestamp, updatedAt: timestamp,
}).strict()
export const paymentSchema = z.object({
  id, amount: moneySchema.refine(n => n > 0, 'Payment must be positive'),
  date: dateSchema, method: text, notes: description,
}).strict()
export const settlementSchema = z.object({
  id, tripId: id, fromId: id, toId: id, amount: moneySchema.refine(n => n > 0),
  payments: z.array(paymentSchema), createdAt: timestamp,
}).strict()
export const snapshotSchema = z.object({
  trips: z.array(tripSchema), participants: z.array(participantSchema),
  expenses: z.array(expenseSchema), settlements: z.array(settlementSchema),
}).strict()
export const backupSchema = z.object({
  app: z.literal('LAAG'), version: z.literal(1), exportedAt: timestamp, data: snapshotSchema,
}).strict()

export type Trip = z.infer<typeof tripSchema>
export type Participant = z.infer<typeof participantSchema>
export type Expense = z.infer<typeof expenseSchema>
export type Settlement = z.infer<typeof settlementSchema>
export type Payment = z.infer<typeof paymentSchema>
export type Allocation = z.infer<typeof allocationSchema>
export type SplitInput = Expense['splitInputs'][number]
export type SplitMethod = Expense['splitMethod']
export type Snapshot = z.infer<typeof snapshotSchema>
export type Currency = Trip['currency']
export const emptySnapshot = (): Snapshot => ({ trips: [], participants: [], expenses: [], settlements: [] })
