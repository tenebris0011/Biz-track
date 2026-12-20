import { db } from '@/db'
import { categories } from '@/db/schema'
import { and, eq, isNull, or } from 'drizzle-orm'

/** Matches system default categories and the user's own categories. */
export function categoryVisibleTo(userId: string) {
  return or(isNull(categories.userId), eq(categories.userId, userId))
}

/** Returns the category ID to store, or throws if the user may not use it. */
export async function resolveCategoryId(categoryId: string | null | undefined, userId: string): Promise<string | null> {
  if (!categoryId) return null
  const [category] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.id, categoryId), categoryVisibleTo(userId)))
  if (!category) throw new Error('Category not found or invalid')
  return category.id
}
