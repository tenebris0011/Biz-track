import { db } from '@/db'
import { categories, recurrenceRules, transactions } from '@/db/schema'
import { and, eq } from 'drizzle-orm'
import { randomUUID } from 'crypto'
import { advanceDate } from '@/lib/date-utils'
import { categoryVisibleTo } from '@/lib/category-access'

/**
 * Records one occurrence of a rule and advances its schedule. The update only
 * matches while the rule is still on the occurrence that was read, so
 * overlapping runs cannot record it twice. Returns false if it was already taken.
 */
export function recordOccurrence(rule: typeof recurrenceRules.$inferSelect, now: Date): boolean {
  return db.transaction(tx => {
    const nextRunAt = advanceDate(rule.nextRunAt, rule.frequency)
    const isActive = !rule.endDate || nextRunAt <= rule.endDate
    const claimed = tx.update(recurrenceRules)
      .set({ nextRunAt, isActive })
      .where(and(
        eq(recurrenceRules.id, rule.id),
        eq(recurrenceRules.nextRunAt, rule.nextRunAt),
        eq(recurrenceRules.isActive, rule.isActive)
      ))
      .run()
    if (claimed.changes !== 1) return false

    const category = rule.categoryId
      ? tx.select({ id: categories.id }).from(categories)
          .where(and(eq(categories.id, rule.categoryId), categoryVisibleTo(rule.userId)))
          .get()
      : undefined

    tx.insert(transactions).values({
      id: randomUUID(),
      userId: rule.userId,
      date: now,
      type: rule.type,
      amount: rule.amount,
      description: rule.description,
      categoryId: category?.id ?? null,
      notes: rule.notes,
      recurrenceId: rule.id,
      createdAt: now,
    }).run()
    return true
  })
}
