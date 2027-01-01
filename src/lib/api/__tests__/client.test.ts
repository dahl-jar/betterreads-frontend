import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { holdResponse } from '@/testing/holdResponse'
import { server } from '@/testing/msw-server'

import {
  advanceSessionVersion,
  apiDelete,
  apiGet,
  apiPost,
  ApiError,
  setRefreshHandler,
} from '../client'

const PROTECTED_PATH = '/api/v1/auth/profile'
const PROTECTED_URL = `http://localhost:8080${PROTECTED_PATH}`
const LIST_URL = 'http://localhost:8080/api/v1/books'

function stubProtectedReads(denials: number): () => number {
  let reads = 0
  server.use(
    http.get(PROTECTED_URL, () => {
      reads += 1
      return reads <= denials
        ? new HttpResponse(null, { status: 401 })
        : HttpResponse.json({ data: { ok: true } })
    }),
  )
  return () => reads
}

function stubFailedWrite(status: number) {
  let attempts = 0
  server.use(
    http.all(LIST_URL, ({ request }) => {
      attempts += 1
      if (request.method === 'DELETE') {
        advanceSessionVersion()
      }
      return new HttpResponse(null, { status })
    }),
  )
  return () => attempts
}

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
      PROTECTED_PATH,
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
  it('should share one refresh between concurrent 401s', async () => {
    const reads = stubProtectedReads(2)
    const pending = holdResponse()
    const handler = vi.fn(() => pending.held)
    setRefreshHandler(handler)

    const requests = Promise.all([apiGet(PROTECTED_PATH), apiGet(PROTECTED_PATH)])
    await vi.waitFor(() => expect(reads()).toBe(2))
    pending.release()

    await expect(requests).resolves.toEqual([{ ok: true }, { ok: true }])
    expect(handler).toHaveBeenCalledTimes(1)
    expect(reads()).toBe(4)
  })

  it('should refresh only once per request', async () => {
    const reads = stubProtectedReads(Infinity)
    const handler = vi.fn(() => Promise.resolve())
    setRefreshHandler(handler)

    const result = apiGet(PROTECTED_PATH)

    await expect(result).rejects.toBeInstanceOf(ApiError)
    expect(handler).toHaveBeenCalledTimes(1)
    expect(reads()).toBe(2)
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

    const result = apiPost('/api/v1/books', { title: 'x' })

    await expect(result).rejects.toBeInstanceOf(ApiError)
    expect(attempts).toBe(1)
  })
})

describe('session changes', () => {
  it.each([
    { during: 'refresh', status: 401, send: () => apiPost('/api/v1/books', {}) },
    { during: 'DELETE backoff', status: 503, send: () => apiDelete('/api/v1/books') },
  ])(
    'should not resend a write when the session changes during $during',
    async ({ status, send }) => {
      const attempts = stubFailedWrite(status)
      setRefreshHandler(() => {
        advanceSessionVersion()
        return Promise.resolve()
      })

      const result = send()

      await expect(result).rejects.toMatchObject({ status })
      expect(attempts()).toBe(1)
    },
  )
})
