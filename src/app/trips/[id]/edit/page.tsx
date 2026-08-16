import { getTrip } from '@/actions/trips'
import { TripForm } from '@/components/trips/trip-form'
import { notFound } from 'next/navigation'

export default async function EditTripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const trip = await getTrip(id)
  if (!trip) notFound()
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Edit Trip</h1>
      <TripForm trip={trip} />
    </div>
  )
}
