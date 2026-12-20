import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { geocodeAddress } from '@/lib/mileage'

export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const q = request.nextUrl.searchParams.get('q')
  if (!q) return NextResponse.json([])
  try {
    const results = await geocodeAddress(q)
    return NextResponse.json(results)
  } catch {
    return NextResponse.json([], { status: 200 }) // degrade gracefully
  }
}
