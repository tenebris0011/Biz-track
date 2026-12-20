'use server'
import { db } from '@/db'
import { transactions, categories } from '@/db/schema'
import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { eq, and, gte, lte, desc, inArray } from 'drizzle-orm'
import { randomUUID } from 'crypto'
import { revalidatePath } from 'next/cache'
import { categoryVisibleTo, resolveCategoryId } from '@/lib/category-access'

export type TransactionInput = {
  date: Date
  type: 'income' | 'expense'
  amount: number
  description: string
  categoryId?: string
  notes?: string
}

export async function listTransactions(filters?: {
  type?: 'income' | 'expense'
  from?: Date
  to?: Date
}) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) throw new Error('Unauthorized')

  const conditions = [eq(transactions.userId, session.user.id)]
  if (filters?.type) conditions.push(eq(transactions.type, filters.type))
  if (filters?.from) conditions.push(gte(transactions.date, filters.from))
  if (filters?.to) conditions.push(lte(transactions.date, filters.to))

  return db
    .select({ transaction: transactions, category: categories })
    .from(transactions)
    .leftJoin(categories, and(eq(transactions.categoryId, categories.id), categoryVisibleTo(session.user.id)))
    .where(and(...conditions))
    .orderBy(desc(transactions.date))
}

export async function createTransaction(data: TransactionInput) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) throw new Error('Unauthorized')
  const desc = data.description.trim()
  if (!desc) throw new Error('Description is required')
  const amount = Math.round(data.amount * 100) / 100
  if (!isFinite(amount) || amount <= 0) throw new Error('Amount must be a positive number')
  const categoryId = await resolveCategoryId(data.categoryId, session.user.id)
  await db.insert(transactions).values({
    id: randomUUID(),
    userId: session.user.id,
    date: data.date,
    type: data.type,
    amount: amount,
    description: desc,
    categoryId,
    notes: data.notes ?? null,
    createdAt: new Date(),
  })
  revalidatePath('/transactions')
  revalidatePath('/')
}

export async function updateTransaction(id: string, data: TransactionInput) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) throw new Error('Unauthorized')
  const desc = data.description.trim()
  if (!desc) throw new Error('Description is required')
  const amount = Math.round(data.amount * 100) / 100
  if (!isFinite(amount) || amount <= 0) throw new Error('Amount must be a positive number')
  const categoryId = await resolveCategoryId(data.categoryId, session.user.id)
  await db
    .update(transactions)
    .set({
      date: data.date,
      type: data.type,
      amount: amount,
      description: desc,
      categoryId,
      notes: data.notes ?? null,
    })
    .where(and(eq(transactions.id, id), eq(transactions.userId, session.user.id)))
  revalidatePath('/transactions')
  revalidatePath('/')
}

export async function deleteTransaction(id: string) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) throw new Error('Unauthorized')
  await db.delete(transactions).where(and(eq(transactions.id, id), eq(transactions.userId, session.user.id)))
  revalidatePath('/transactions')
  revalidatePath('/')
}

export async function getTransaction(id: string) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) throw new Error('Unauthorized')
  const [row] = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, id), eq(transactions.userId, session.user.id)))
  return row
}

export async function bulkUpdateTransactionsCategory(
  transactionIds: string[],
  categoryId: string | null
) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) throw new Error('Unauthorized')
  if (!transactionIds || transactionIds.length === 0) return

  const resolvedCategoryId = await resolveCategoryId(categoryId, session.user.id)

  await db
    .update(transactions)
    .set({ categoryId: resolvedCategoryId })
    .where(
      and(
        inArray(transactions.id, transactionIds),
        eq(transactions.userId, session.user.id)
      )
    )

  revalidatePath('/transactions')
  revalidatePath('/')
}
