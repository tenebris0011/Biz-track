import cron from 'node-cron'
import { db } from '@/db'
import { recurrenceRules } from '@/db/schema'
import { and, eq, lte } from 'drizzle-orm'
import { recordOccurrence } from '@/lib/recurrence'

export function startCronJobs() {
  cron.schedule('0 0 * * *', processDueSubscriptions)
  console.log('[cron] Subscription job scheduled (daily midnight)')
}

export async function processDueSubscriptions() {
  const now = new Date()
  const dueRules = await db
    .select()
    .from(recurrenceRules)
    .where(and(
      eq(recurrenceRules.isSubscription, true),
      eq(recurrenceRules.isActive, true),
      lte(recurrenceRules.nextRunAt, now)
    ))

  for (const rule of dueRules) {
    recordOccurrence(rule, now)
  }
}
