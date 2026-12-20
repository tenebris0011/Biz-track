'use server'
import { db } from '@/db'
import { recurrenceRules } from '@/db/schema'
import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { eq, and } from 'drizzle-orm'
import { randomUUID } from 'crypto'
import { revalidatePath } from 'next/cache'
import { resolveCategoryId } from '@/lib/category-access'
import { recordOccurrence } from '@/lib/recurrence'

export type RecurrenceInput = {
  type: 'income' | 'expense'
  amount: number
  description: string
  categoryId?: string
  notes?: string
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly'
  isSubscription: boolean
  startDate: Date
  endDate?: Date
}

export async function listRecurrenceRules() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) throw new Error('Unauthorized')
  return db.select().from(recurrenceRules).where(eq(recurrenceRules.userId, session.user.id))
}

export async function getRecurrenceRule(id: string) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) throw new Error('Unauthorized')
  const [rule] = await db
    .select()
    .from(recurrenceRules)
    .where(and(eq(recurrenceRules.id, id), eq(recurrenceRules.userId, session.user.id)))
  return rule ?? null
}

export async function createRecurrenceRule(data: RecurrenceInput) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) throw new Error('Unauthorized')
  const desc = data.description.trim()
  if (!desc) throw new Error('Description is required')
  const amount = Math.round(data.amount * 100) / 100
  if (!isFinite(amount) || amount <= 0) throw new Error('Amount must be a positive number')
  const categoryId = await resolveCategoryId(data.categoryId, session.user.id)
  await db.insert(recurrenceRules).values({
    id: randomUUID(),
    userId: session.user.id,
    type: data.type,
    amount,
    description: desc,
    categoryId,
    notes: data.notes ?? null,
    frequency: data.frequency,
    isSubscription: data.isSubscription,
    nextRunAt: data.startDate,
    endDate: data.endDate ?? null,
    isActive: true,
    createdAt: new Date(),
  })
  revalidatePath('/recurring')
}

export async function updateRecurrenceRule(id: string, data: RecurrenceInput) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) throw new Error('Unauthorized')
  const desc = data.description.trim()
  if (!desc) throw new Error('Description is required')
  const amount = Math.round(data.amount * 100) / 100
  if (!isFinite(amount) || amount <= 0) throw new Error('Amount must be a positive number')
  const categoryId = await resolveCategoryId(data.categoryId, session.user.id)

  await db
    .update(recurrenceRules)
    .set({
      type: data.type,
      amount,
      description: desc,
      categoryId,
      notes: data.notes ?? null,
      frequency: data.frequency,
      isSubscription: data.isSubscription,
      nextRunAt: data.startDate,
      endDate: data.endDate ?? null,
    })
    .where(and(eq(recurrenceRules.id, id), eq(recurrenceRules.userId, session.user.id)))

  revalidatePath('/recurring')
}

export async function toggleRecurrenceRule(id: string, isActive: boolean) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) throw new Error('Unauthorized')
  await db.update(recurrenceRules)
    .set({ isActive })
    .where(and(eq(recurrenceRules.id, id), eq(recurrenceRules.userId, session.user.id)))
  revalidatePath('/recurring')
}

export async function deleteRecurrenceRule(id: string) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) throw new Error('Unauthorized')
  await db.delete(recurrenceRules)
    .where(and(eq(recurrenceRules.id, id), eq(recurrenceRules.userId, session.user.id)))
  revalidatePath('/recurring')
}

export async function logManualOccurrence(ruleId: string) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) throw new Error('Unauthorized')
  const [rule] = await db.select().from(recurrenceRules)
    .where(and(eq(recurrenceRules.id, ruleId), eq(recurrenceRules.userId, session.user.id)))
  if (!rule) throw new Error('Rule not found')
  recordOccurrence(rule, new Date())
  revalidatePath('/recurring')
  revalidatePath('/transactions')
}
