import { describe, it, expect, beforeEach } from 'vitest'
import { testDb } from '../setup'
import { trips } from '../../src/db/schema'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'crypto'

beforeEach(async () => {
  await testDb.delete(trips).where(eq(trips.userId, 'test-user-id'))
})

async function insertTrip(overrides: Record<string, unknown> = {}) {
  const [row] = await testDb.insert(trips).values({
    id: randomUUID(),
    userId: 'test-user-id',
    date: new Date('2026-03-10'),
    originAddress: '123 Test St, Nashville, TN',
    destinationAddress: '456 Oak Ave, Brentwood, TN',
    oneWayMiles: 12.4,
    purpose: 'Wedding shoot',
    notes: null,
    createdAt: new Date(),
    ...overrides,
  }).returning()
  return row
}

describe('trips', () => {
  it('stores one-way miles and round-trip is double', async () => {
    const trip = await insertTrip()
    expect(trip.oneWayMiles).toBe(12.4)
    expect(trip.oneWayMiles * 2).toBeCloseTo(24.8)
  })

  it('deletes a trip', async () => {
    const trip = await insertTrip()
    await testDb.delete(trips).where(eq(trips.id, trip.id))
    const result = await testDb.select().from(trips).where(eq(trips.id, trip.id))
    expect(result.length).toBe(0)
  })

  it('retrieves an existing trip via getTrip', async () => {
    const trip = await insertTrip({ purpose: 'Consulting client meeting' })
    const { getTrip } = await import('../../src/actions/trips')
    const found = await getTrip(trip.id)
    expect(found).not.toBeNull()
    expect(found?.purpose).toBe('Consulting client meeting')
    expect(found?.oneWayMiles).toBe(12.4)
  })

  it('returns null for non-existent trip or another user trip via getTrip', async () => {
    const otherTrip = await insertTrip({ userId: 'other-user-id' })
    const { getTrip } = await import('../../src/actions/trips')
    expect(await getTrip('non-existent-id')).toBeNull()
    expect(await getTrip(otherTrip.id)).toBeNull()
  })

  it('updates a trip via updateTrip', async () => {
    const trip = await insertTrip()
    const { updateTrip } = await import('../../src/actions/trips')
    const updatedDate = new Date('2026-03-15')
    await updateTrip(trip.id, {
      date: updatedDate,
      originAddress: '789 Updated St, Nashville, TN',
      destinationAddress: '101 New Blvd, Franklin, TN',
      oneWayMiles: 18.6,
      purpose: 'Updated Wedding shoot',
      notes: 'Includes equipment return',
    })

    const [updated] = await testDb.select().from(trips).where(eq(trips.id, trip.id))
    expect(updated.originAddress).toBe('789 Updated St, Nashville, TN')
    expect(updated.destinationAddress).toBe('101 New Blvd, Franklin, TN')
    expect(updated.oneWayMiles).toBe(18.6)
    expect(updated.purpose).toBe('Updated Wedding shoot')
    expect(updated.notes).toBe('Includes equipment return')
    expect(updated.date.toISOString()).toBe(updatedDate.toISOString())
  })
})
