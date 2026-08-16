import { getRecurrenceRule } from '@/actions/recurring'
import { listCategories } from '@/actions/categories'
import { RecurringForm } from '@/components/recurring/recurring-form'
import { notFound } from 'next/navigation'

export default async function EditRecurringPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [rule, cats] = await Promise.all([getRecurrenceRule(id), listCategories()])
  if (!rule) notFound()
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Edit Recurring Rule</h1>
      <RecurringForm categories={cats} rule={rule} />
    </div>
  )
}
