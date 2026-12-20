const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org'
const OSRM_BASE = 'https://router.project-osrm.org'
const UPSTREAM_TIMEOUT_MS = 10_000

export interface AddressSuggestion {
  displayName: string
  lat: number
  lon: number
}

export interface Coordinates {
  lat: number
  lon: number
}

export function isValidCoordinates({ lat, lon }: Coordinates): boolean {
  return Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180
}

export async function geocodeAddress(query: string): Promise<AddressSuggestion[]> {
  const url = new URL('/search', NOMINATIM_BASE)
  url.search = new URLSearchParams({ q: query, format: 'json', limit: '5' }).toString()
  const res = await fetch(url, {
    headers: { 'User-Agent': 'BizTrack/1.0 (local personal finance app)' },
    redirect: 'error',
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`Nominatim error: ${res.status}`)
  const data: Array<{ display_name: string; lat: string; lon: string }> = await res.json()
  return data.map(item => ({
    displayName: item.display_name,
    lat: parseFloat(item.lat),
    lon: parseFloat(item.lon),
  }))
}

export async function calculateOneWayMiles(
  origin: Coordinates,
  destination: Coordinates
): Promise<number> {
  if (!isValidCoordinates(origin) || !isValidCoordinates(destination)) throw new Error('Invalid coordinates')
  const url = new URL(
    `/route/v1/driving/${origin.lon},${origin.lat};${destination.lon},${destination.lat}?overview=false`,
    OSRM_BASE
  )
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`OSRM error: ${res.status}`)
  const data: { routes: Array<{ distance: number }> } = await res.json()
  if (!data.routes?.length) throw new Error('No route found')
  return data.routes[0].distance / 1609.344
}
