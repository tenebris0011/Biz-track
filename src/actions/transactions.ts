'use server'
import { db } from '@/db'
import { transactions, categories } from '@/db/schema'
import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { eq, and, or, isNull, gte, lte, desc, inArray } from 'drizzle-orm'
import { randomUUID } from 'crypto'
import { revalidatePath } from 'next/cache'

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
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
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
  await db.insert(transactions).values({
    id: randomUUID(),
    userId: session.user.id,
    date: data.date,
    type: data.type,
    amount: amount,
    description: desc,
    categoryId: data.categoryId ?? null,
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
  await db
    .update(transactions)
    .set({
      date: data.date,
      type: data.type,
      amount: amount,
      description: desc,
      categoryId: data.categoryId ?? null,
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

  if (categoryId) {
    const [cat] = await db
      .select()
      .from(categories)
      .where(
        and(
          eq(categories.id, categoryId),
          or(isNull(categories.userId), eq(categories.userId, session.user.id))
        )
      )
    if (!cat) throw new Error('Category not found or invalid')
  }

  await db
    .update(transactions)
    .set({ categoryId: categoryId || null })
    .where(
      and(
        inArray(transactions.id, transactionIds),
        eq(transactions.userId, session.user.id)
      )
    )

  revalidatePath('/transactions')
  revalidatePath('/')
}
