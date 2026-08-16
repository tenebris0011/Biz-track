import { describe, it, expect, beforeEach } from 'vitest'
import { testDb } from '../setup'
import { recurrenceRules, transactions } from '../../src/db/schema'
import { eq, and, lte } from 'drizzle-orm'
import { randomUUID } from 'crypto'
import { advanceDate } from '../../src/lib/date-utils'

async function runCron(db: typeof testDb) {
  const now = new Date()
  const dueRules = await db.select().from(recurrenceRules)
    .where(and(
      eq(recurrenceRules.isSubscription, true),
      eq(recurrenceRules.isActive, true),
      lte(recurrenceRules.nextRunAt, now)
    ))
  for (const rule of dueRules) {
    db.transaction(tx => {
      tx.insert(transactions).values({
        id: randomUUID(), userId: rule.userId, date: now, type: rule.type,
        amount: rule.amount, description: rule.description,
        categoryId: rule.categoryId, notes: rule.notes, recurrenceId: rule.id, createdAt: now,
      }).run()
      const next = advanceDate(rule.nextRunAt, rule.frequency)
      tx.update(recurrenceRules).set({ nextRunAt: next }).where(eq(recurrenceRules.id, rule.id)).run()
    })
  }
}

beforeEach(async () => {
  await testDb.delete(transactions).where(eq(transactions.userId, 'test-user-id'))
  await testDb.delete(recurrenceRules).where(eq(recurrenceRules.userId, 'test-user-id'))
})

describe('advanceDate', () => {
  it('advances monthly by one month', () => {
    const base = new Date('2026-01-15')
    const next = advanceDate(base, 'monthly')
    expect(next.getUTCMonth()).toBe(1) // February (0-indexed)
  })

  it('advances weekly by 7 days', () => {
    const base = new Date('2026-01-01')
    const next = advanceDate(base, 'weekly')
    expect(next.getUTCDate()).toBe(8)
  })
})

describe('cron auto-generation', () => {
  it('creates a transaction for a due subscription rule', async () => {
    const pastDate = new Date('2026-01-01')
    await testDb.insert(recurrenceRules).values({
      id: 'rule-1', userId: 'test-user-id', type: 'expense', amount: 54.99,
      description: 'Adobe CC', categoryId: null, notes: null,
      frequency: 'monthly', isSubscription: true, nextRunAt: pastDate,
      endDate: null, isActive: true, createdAt: new Date(),
    })
    await runCron(testDb)
    const created = await testDb.select().from(transactions).where(eq(transactions.recurrenceId, 'rule-1'))
    expect(created.length).toBe(1)
    expect(created[0].amount).toBe(54.99)
  })

  it('does not create duplicate entries when run twice', async () => {
    const pastDate = new Date('2026-01-01')
    await testDb.insert(recurrenceRules).values({
      id: 'rule-2', userId: 'test-user-id', type: 'expense', amount: 10,
      description: 'Test Sub', categoryId: null, notes: null,
      frequency: 'yearly', isSubscription: true, nextRunAt: pastDate,
      endDate: null, isActive: true, createdAt: new Date(),
    })
    await runCron(testDb)
    await runCron(testDb) // second run — nextRunAt now in the future (2027-01-01)
    const created = await testDb.select().from(transactions).where(eq(transactions.recurrenceId, 'rule-2'))
    expect(created.length).toBe(1)
  })
})

describe('getRecurrenceRule and updateRecurrenceRule', () => {
  it('retrieves an existing recurrence rule', async () => {
    const pastDate = new Date('2026-01-01')
    await testDb.insert(recurrenceRules).values({
      id: 'rule-get-1', userId: 'test-user-id', type: 'expense', amount: 15.99,
      description: 'Music Streaming', categoryId: null, notes: 'Family plan',
      frequency: 'monthly', isSubscription: true, nextRunAt: pastDate,
      endDate: null, isActive: true, createdAt: new Date(),
    })

    const { getRecurrenceRule } = await import('../../src/actions/recurring')
    const rule = await getRecurrenceRule('rule-get-1')
    expect(rule).not.toBeNull()
    expect(rule?.description).toBe('Music Streaming')
    expect(rule?.notes).toBe('Family plan')
    expect(rule?.amount).toBe(15.99)
  })

  it('returns null for non-existent rule or another user rule', async () => {
    const pastDate = new Date('2026-01-01')
    await testDb.insert(recurrenceRules).values({
      id: 'rule-other-user', userId: 'other-user-id', type: 'expense', amount: 9.99,
      description: 'Other User Rule', categoryId: null, notes: null,
      frequency: 'monthly', isSubscription: true, nextRunAt: pastDate,
      endDate: null, isActive: true, createdAt: new Date(),
    })

    const { getRecurrenceRule } = await import('../../src/actions/recurring')
    const notFound = await getRecurrenceRule('non-existent-id')
    expect(notFound).toBeNull()

    const otherRule = await getRecurrenceRule('rule-other-user')
    expect(otherRule).toBeNull()
  })

  it('updates an existing recurrence rule', async () => {
    const pastDate = new Date('2026-01-01')
    await testDb.insert(recurrenceRules).values({
      id: 'rule-update-1', userId: 'test-user-id', type: 'expense', amount: 20,
      description: 'Gym Membership', categoryId: null, notes: 'Standard',
      frequency: 'monthly', isSubscription: true, nextRunAt: pastDate,
      endDate: null, isActive: true, createdAt: new Date(),
    })

    const { updateRecurrenceRule } = await import('../../src/actions/recurring')
    const newStartDate = new Date('2026-02-01')
    await updateRecurrenceRule('rule-update-1', {
      type: 'expense',
      amount: 25.5,
      description: 'Premium Gym Membership',
      notes: 'Upgraded to premium',
      frequency: 'monthly',
      isSubscription: true,
      startDate: newStartDate,
    })

    const [updated] = await testDb.select().from(recurrenceRules).where(eq(recurrenceRules.id, 'rule-update-1'))
    expect(updated.description).toBe('Premium Gym Membership')
    expect(updated.amount).toBe(25.5)
    expect(updated.notes).toBe('Upgraded to premium')
    expect(updated.nextRunAt.toISOString()).toBe(newStartDate.toISOString())
  })
})
