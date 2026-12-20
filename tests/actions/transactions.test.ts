import { describe, it, expect, beforeEach } from 'vitest'
import { testDb } from '../setup'
import { transactions, categories } from '../../src/db/schema'
import { bulkUpdateTransactionsCategory, createTransaction, listTransactions, updateTransaction } from '../../src/actions/transactions'
import { eq, inArray } from 'drizzle-orm'
import { randomUUID } from 'crypto'

beforeEach(async () => {
  await testDb.delete(transactions).where(eq(transactions.userId, 'test-user-id'))
  await testDb.delete(categories).where(eq(categories.userId, 'test-user-id'))
})

async function insert(overrides: Record<string, unknown> = {}) {
  const [row] = await testDb.insert(transactions).values({
    id: randomUUID(),
    userId: 'test-user-id',
    date: new Date('2026-01-15'),
    type: 'expense',
    amount: 49.99,
    description: 'Adobe Subscription',
    categoryId: null,
    notes: null,
    createdAt: new Date(),
    ...overrides,
  }).returning()
  return row
}

async function insertCategory(overrides: Record<string, unknown> = {}) {
  const [row] = await testDb.insert(categories).values({
    id: randomUUID(),
    userId: 'test-user-id',
    name: 'Software',
    type: 'expense',
    irsLine: null,
    createdAt: new Date(),
    ...overrides,
  }).returning()
  return row
}

describe('transactions', () => {
  it('inserts and retrieves a transaction', async () => {
    const row = await insert()
    const [found] = await testDb.select().from(transactions).where(eq(transactions.id, row.id))
    expect(found.description).toBe('Adobe Subscription')
    expect(found.amount).toBe(49.99)
  })

  it('updates a transaction', async () => {
    const row = await insert()
    await testDb.update(transactions).set({ amount: 59.99 }).where(eq(transactions.id, row.id))
    const [updated] = await testDb.select().from(transactions).where(eq(transactions.id, row.id))
    expect(updated.amount).toBe(59.99)
  })

  it('deletes a transaction', async () => {
    const row = await insert()
    await testDb.delete(transactions).where(eq(transactions.id, row.id))
    const result = await testDb.select().from(transactions).where(eq(transactions.id, row.id))
    expect(result.length).toBe(0)
  })

  it('filters by type', async () => {
    await insert({ type: 'expense' })
    await insert({ id: randomUUID(), type: 'income', description: 'Wedding shoot', amount: 1200 })
    const expenses = await testDb.select().from(transactions).where(eq(transactions.type, 'expense'))
    expect(expenses.every(t => t.type === 'expense')).toBe(true)
  })
})

describe('bulkUpdateTransactionsCategory', () => {
  it('updates multiple transactions with a category', async () => {
    const cat = await insertCategory({ name: 'Office Supplies' })
    const t1 = await insert({ description: 'Notebooks' })
    const t2 = await insert({ description: 'Pens' })
    const t3 = await insert({ description: 'Client Coffee' })

    await bulkUpdateTransactionsCategory([t1.id, t2.id], cat.id)

    const updated = await testDb
      .select()
      .from(transactions)
      .where(inArray(transactions.id, [t1.id, t2.id, t3.id]))

    const map = new Map(updated.map(t => [t.id, t.categoryId]))
    expect(map.get(t1.id)).toBe(cat.id)
    expect(map.get(t2.id)).toBe(cat.id)
    expect(map.get(t3.id)).toBeNull()
  })

  it('clears categories when categoryId is null', async () => {
    const cat = await insertCategory({ name: 'Office Supplies' })
    const t1 = await insert({ description: 'Notebooks', categoryId: cat.id })
    const t2 = await insert({ description: 'Pens', categoryId: cat.id })

    await bulkUpdateTransactionsCategory([t1.id, t2.id], null)

    const updated = await testDb
      .select()
      .from(transactions)
      .where(inArray(transactions.id, [t1.id, t2.id]))

    expect(updated.every(t => t.categoryId === null)).toBe(true)
  })

  it('updates transactions with system default category (userId is null)', async () => {
    const defaultCat = await insertCategory({ userId: null, name: 'Default Advertising' })
    const t1 = await insert({ description: 'Flyers' })

    await bulkUpdateTransactionsCategory([t1.id], defaultCat.id)

    const [updated] = await testDb
      .select()
      .from(transactions)
      .where(eq(transactions.id, t1.id))

    expect(updated.categoryId).toBe(defaultCat.id)
  })

  it('throws error when category does not exist or belongs to another user', async () => {
    const otherCat = await insertCategory({ userId: 'other-user-id', name: 'Secret Category' })
    const t1 = await insert({ description: 'Item 1' })

    await expect(
      bulkUpdateTransactionsCategory([t1.id], otherCat.id)
    ).rejects.toThrow('Category not found or invalid')
  })

  it('does not update transactions belonging to other users', async () => {
    const cat = await insertCategory({ name: 'Utilities' })
    const otherTransaction = await insert({ userId: 'other-user-id', description: 'Other item' })

    await bulkUpdateTransactionsCategory([otherTransaction.id], cat.id)

    const [unchanged] = await testDb
      .select()
      .from(transactions)
      .where(eq(transactions.id, otherTransaction.id))

    expect(unchanged.categoryId).toBeNull()
  })

  it('handles empty transactionIds without errors', async () => {
    await expect(bulkUpdateTransactionsCategory([], 'some-cat-id')).resolves.toBeUndefined()
  })
})

describe('category ownership', () => {
  const input = { date: new Date('2026-01-15'), type: 'expense' as const, amount: 5, description: 'Item' }

  it("rejects another user's category on create and update", async () => {
    const otherCat = await insertCategory({ userId: 'other-user-id', name: 'Secret Category' })
    const t1 = await insert()
    await expect(createTransaction({ ...input, categoryId: otherCat.id })).rejects.toThrow('Category not found or invalid')
    await expect(updateTransaction(t1.id, { ...input, categoryId: otherCat.id })).rejects.toThrow('Category not found or invalid')
  })

  it('does not reveal the name of a foreign category already attached', async () => {
    const otherCat = await insertCategory({ userId: 'other-user-id', name: 'Secret Category' })
    const t1 = await insert({ categoryId: otherCat.id })
    const row = (await listTransactions()).find(r => r.transaction.id === t1.id)
    expect(row).toBeDefined()
    expect(row?.category).toBeNull()
  })
})
