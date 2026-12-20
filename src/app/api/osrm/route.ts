import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { calculateOneWayMiles, isValidCoordinates } from '@/lib/mileage'

export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const p = request.nextUrl.searchParams
  const origin = { lat: parseFloat(p.get('olat') ?? ''), lon: parseFloat(p.get('olon') ?? '') }
  const destination = { lat: parseFloat(p.get('dlat') ?? ''), lon: parseFloat(p.get('dlon') ?? '') }
  if (!isValidCoordinates(origin) || !isValidCoordinates(destination)) return NextResponse.json({ error: 'Invalid coords' }, { status: 400 })
  try {
    const oneWayMiles = await calculateOneWayMiles(origin, destination)
    return NextResponse.json({ oneWayMiles })
  } catch {
    return NextResponse.json({ error: 'Routing failed' }, { status: 502 })
  }
}
