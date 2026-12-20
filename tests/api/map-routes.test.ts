import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { auth } from '../../src/lib/auth'
import { GET as geocode } from '../../src/app/api/geocode/route'
import { GET as osrm } from '../../src/app/api/osrm/route'

const fetchMock = vi.fn()
const request = (path: string) => new NextRequest(`http://localhost:3000${path}`)

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

describe('map lookup routes', () => {
  it.each([
    ['geocode', geocode, '/api/geocode?q=Nashville'],
    ['osrm', osrm, '/api/osrm?olat=36.1&olon=-86.7&dlat=36.2&dlon=-86.8'],
  ])('%s rejects requests without a valid session', async (_name, handler, path) => {
    vi.mocked(auth.api.getSession).mockResolvedValueOnce(null)
    const res = await handler(request(path))
    expect(res.status).toBe(401)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(['Infinity', '91', 'abc', ''])('osrm rejects latitude "%s"', async lat => {
    const res = await osrm(request(`/api/osrm?olat=${lat}&olon=-86.7&dlat=36.2&dlon=-86.8`))
    expect(res.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('osrm returns miles for a signed-in user', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ routes: [{ distance: 16093.44 }] }) })
    const res = await osrm(request('/api/osrm?olat=36.1&olon=-86.7&dlat=36.2&dlon=-86.8'))
    expect(res.status).toBe(200)
    expect((await res.json()).oneWayMiles).toBeCloseTo(10)
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'https://router.project-osrm.org/route/v1/driving/-86.7,36.1;-86.8,36.2?overview=false'
    )
  })

  it('geocode keeps user input inside the query string', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => [] })
    await geocode(request(`/api/geocode?q=${encodeURIComponent('@evil.test/?a=b&format=x#')}`))
    const url = new URL(String(fetchMock.mock.calls[0][0]))
    expect(url.origin).toBe('https://nominatim.openstreetmap.org')
    expect(url.searchParams.getAll('format')).toEqual(['json'])
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: 'error' })
  })
})
