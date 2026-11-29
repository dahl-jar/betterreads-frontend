import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'

import { clearAccessToken } from '@/lib/api/token'
import auth from '@/testing/mocks/auth.json'
import { server } from '@/testing/msw-server'

import { refresh } from '../api/refresh'

const BASE = 'http://localhost:8080/api/v1/auth'

function countRotations() {
  const rotations = { count: 0 }
  server.use(
    http.post(`${BASE}/refresh`, () => {
      rotations.count += 1
      return HttpResponse.json({ data: { ...auth, accessToken: `jwt-${rotations.count}` } })
    }),
  )
  return rotations
}

afterEach(() => {
  clearAccessToken()
})

describe('refresh', () => {
  it('should share one rotation between concurrent calls and start a new one after it settles', async () => {
    const rotations = countRotations()

    const [first, second] = await Promise.all([refresh(), refresh()])

    expect(rotations.count).toBe(1)
    expect(first.accessToken).toBe('jwt-1')
    expect(second.accessToken).toBe('jwt-1')

    const next = await refresh()

    expect(rotations.count).toBe(2)
    expect(next.accessToken).toBe('jwt-2')

    let failures = 0
    server.use(
      http.post(`${BASE}/refresh`, () => {
        failures += 1
        if (failures === 1) {
          return new HttpResponse(null, { status: 401 })
        }
        return HttpResponse.json({ data: { ...auth, accessToken: 'jwt-recovered' } })
      }),
    )

    await expect(refresh()).rejects.toThrow()
    const recovered = await refresh()

    expect(recovered.accessToken).toBe('jwt-recovered')
  })
})
