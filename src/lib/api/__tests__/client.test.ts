import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { holdResponse } from '@/testing/holdResponse'
import { server } from '@/testing/msw-server'

import { apiGet, apiPost, ApiError, setRefreshHandler } from '../client'
import { clearAccessToken, setAccessToken } from '../token'

const PROTECTED_URL = 'http://localhost:8080/api/v1/auth/me'
const REFRESH_URL = 'http://localhost:8080/api/v1/auth/refresh'
const LIST_URL = 'http://localhost:8080/api/v1/books'

function holdProtectedRequest() {
  const started = holdResponse()
  const response = holdResponse()
  server.use(
    http.get(PROTECTED_URL, async () => {
      started.release()
      await response.held
      return HttpResponse.json({ data: { username: 'user' } })
    }),
  )
  return { started: started.held, release: response.release }
}

afterEach(() => {
  vi.useRealTimers()
  clearAccessToken()
  setRefreshHandler(undefined)
})

describe('request timeout', () => {
  it.each([
    { signal: 'no caller signal', callerController: undefined },
    { signal: 'a caller signal', callerController: new AbortController() },
  ])('should keep the default timeout with $signal', async ({ callerController }) => {
    vi.useFakeTimers()
    const heldRequest = holdProtectedRequest()

    const result = apiGet(
      '/api/v1/auth/me',
      callerController ? { signal: callerController.signal } : {},
    )
    void result.catch(() => undefined)
    await heldRequest.started
    await vi.runAllTimersAsync()
    heldRequest.release()

    await expect(result).rejects.toMatchObject({ name: 'AbortError' })
    expect(callerController?.signal.aborted ?? false).toBe(false)
  })
})

describe('apiGet auth refresh', () => {
  it('should retry a 401 request after refreshing', async () => {
    setAccessToken('stale-token')
    let attempts = 0
    server.use(
      http.get(PROTECTED_URL, ({ request }) => {
        attempts += 1
        const auth = request.headers.get('Authorization')
        if (auth === 'Bearer fresh-token') {
          return HttpResponse.json({ data: { ok: true } })
        }
        return new HttpResponse(null, { status: 401 })
      }),
    )
    const refreshHandler = vi.fn(() => {
      setAccessToken('fresh-token')
      return Promise.resolve()
    })
    setRefreshHandler(refreshHandler)

    const result = await apiGet('/api/v1/auth/me')

    expect(result).toEqual({ ok: true })
    expect(refreshHandler).toHaveBeenCalledTimes(1)
    expect(attempts).toBe(2)
  })

  it('should share one refresh between concurrent 401s', async () => {
    setAccessToken('stale-token')
    let staleRequests = 0
    const refreshPending = holdResponse()
    server.use(
      http.get(PROTECTED_URL, ({ request }) => {
        if (request.headers.get('Authorization') === 'Bearer fresh-token') {
          return HttpResponse.json({ data: { ok: true } })
        }
        staleRequests += 1
        return new HttpResponse(null, { status: 401 })
      }),
    )
    const refreshHandler = vi.fn(async () => {
      await refreshPending.held
      setAccessToken('fresh-token')
    })
    setRefreshHandler(refreshHandler)

    const requests = Promise.all([apiGet('/api/v1/auth/me'), apiGet('/api/v1/auth/me')])
    void requests.catch(() => undefined)
    await vi.waitFor(() => expect(staleRequests).toBe(2))
    refreshPending.release()

    await expect(requests).resolves.toEqual([{ ok: true }, { ok: true }])
    expect(refreshHandler).toHaveBeenCalledTimes(1)
  })

  it('should refresh only once per request', async () => {
    setAccessToken('stale-token')
    server.use(http.get(PROTECTED_URL, () => new HttpResponse(null, { status: 401 })))
    const refreshHandler = vi.fn(() => {
      setAccessToken('still-bad')
      return Promise.resolve()
    })
    setRefreshHandler(refreshHandler)

    await expect(apiGet('/api/v1/auth/me')).rejects.toBeInstanceOf(ApiError)
    expect(refreshHandler).toHaveBeenCalledTimes(1)
  })

  it('should not refresh a failed refresh request', async () => {
    let refreshAttempts = 0
    server.use(
      http.post(REFRESH_URL, () => {
        refreshAttempts += 1
        return new HttpResponse(null, { status: 401 })
      }),
    )
    const refreshHandler = vi.fn(async () => {
      await apiPost('/api/v1/auth/refresh', undefined)
    })
    setRefreshHandler(refreshHandler)

    await expect(apiPost('/api/v1/auth/refresh', undefined)).rejects.toBeInstanceOf(ApiError)
    expect(refreshAttempts).toBe(1)
    expect(refreshHandler).not.toHaveBeenCalled()
  })
})

describe('retry on a transient failure', () => {
  it('should not retry a POST', async () => {
    let attempts = 0
    server.use(
      http.post(LIST_URL, () => {
        attempts += 1
        return new HttpResponse(null, { status: 503 })
      }),
    )

    await expect(apiPost('/api/v1/books', { title: 'x' })).rejects.toBeInstanceOf(ApiError)
    expect(attempts).toBe(1)
  })
})
