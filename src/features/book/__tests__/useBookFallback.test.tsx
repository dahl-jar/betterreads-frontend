import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FakeEventSource } from '@/testing/fakeEventSource'
import { holdResponse } from '@/testing/holdResponse'
import { server } from '@/testing/msw-server'

import { useBook } from '../hooks/useBook'

import sparseDetail from './mocks/book-detail-sparse.json'

const API_BASE_URL = 'http://localhost:8080/api/v1/books'
const POLL_INTERVAL_MS = 5_000
const POLL_ATTEMPT_LIMIT = 12
const POLL_TIMER_LOOP_LIMIT = 100

function detail(key: string, complete: boolean, title = 'A Book') {
  return { ...sparseDetail, key, complete, title }
}

function countIncompletePolls() {
  const requests = { count: 0 }
  server.use(
    http.get(`${API_BASE_URL}/key-1`, () => {
      requests.count += 1
      return HttpResponse.json({ data: detail('key-1', false) })
    }),
  )
  return requests
}

async function failStream() {
  await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
  vi.useFakeTimers({ loopLimit: POLL_TIMER_LOOP_LIMIT })
  act(() => FakeEventSource.instances[0]?.fail())
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('useBook update fallback', () => {
  it.each([
    { case: 'the stream fails', streamed: true },
    { case: 'EventSource cannot be constructed', streamed: false },
  ])('should poll after $case', async ({ streamed }) => {
    let requestCount = 0
    server.use(
      http.get(`${API_BASE_URL}/key-1`, () => {
        requestCount += 1
        return HttpResponse.json({
          data: detail('key-1', requestCount > 1, requestCount > 1 ? 'Filled Book' : 'A Book'),
        })
      }),
    )
    if (streamed) {
      vi.stubGlobal('EventSource', FakeEventSource)
    } else {
      vi.useFakeTimers({ loopLimit: POLL_TIMER_LOOP_LIMIT })
      vi.stubGlobal('EventSource', undefined)
    }

    const { result } = renderHook(() => useBook('key-1'))
    if (streamed) {
      await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
      vi.useFakeTimers({ loopLimit: POLL_TIMER_LOOP_LIMIT })
      act(() => {
        FakeEventSource.instances[0]?.fail()
        FakeEventSource.instances[0]?.fail()
      })
    }
    await act(async () => vi.runAllTimersAsync())

    expect(result.current.book).toEqual(
      expect.objectContaining({ complete: true, title: 'Filled Book' }),
    )
    expect(requestCount).toBe(2)
  })

  it('should abort the old fallback poll when the book key changes', async () => {
    vi.stubGlobal('EventSource', FakeEventSource)
    let oldRequestCount = 0
    let oldPollSignal: AbortSignal | undefined
    const oldPollStarted = holdResponse()
    const heldOldPoll = holdResponse()
    server.use(
      http.get(`${API_BASE_URL}/key-1`, async ({ request }) => {
        oldRequestCount += 1
        if (oldRequestCount === 1) {
          return HttpResponse.json({ data: detail('key-1', false) })
        }
        oldPollSignal = request.signal
        oldPollStarted.release()
        await heldOldPoll.held
        return HttpResponse.json({ data: detail('key-1', true, 'Old Book') })
      }),
      http.get(`${API_BASE_URL}/key-2`, () =>
        HttpResponse.json({ data: detail('key-2', true, 'Next Book') }),
      ),
    )

    const { rerender, result } = renderHook(({ bookKey }) => useBook(bookKey), {
      initialProps: { bookKey: 'key-1' },
    })
    await failStream()
    await vi.waitFor(() => expect(oldRequestCount).toBe(2))
    await oldPollStarted.held

    rerender({ bookKey: 'key-2' })
    expect(oldPollSignal?.aborted).toBe(true)
    heldOldPoll.release()
    await act(async () => vi.runAllTimersAsync())
    expect(result.current.book?.key).toBe('key-2')
    expect(oldRequestCount).toBe(2)
  })

  it('should stop polling after twelve failed attempts', async () => {
    vi.stubGlobal('EventSource', FakeEventSource)
    let requestCount = 0
    server.use(
      http.get(`${API_BASE_URL}/key-1`, () => {
        requestCount += 1
        if (requestCount === 1) {
          return HttpResponse.json({ data: detail('key-1', false) })
        }
        return new HttpResponse(null, { status: 500 })
      }),
    )

    renderHook(() => useBook('key-1'))
    await failStream()
    await act(async () => vi.runAllTimersAsync())

    expect(requestCount).toBe(1 + POLL_ATTEMPT_LIMIT)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('should keep reconnecting while it polls after a drop', async () => {
    vi.stubGlobal('EventSource', FakeEventSource)
    const requests = countIncompletePolls()

    const { unmount } = renderHook(() => useBook('key-1'))
    await failStream()
    await act(async () => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS))

    expect(FakeEventSource.instances).toHaveLength(2)
    expect(requests.count).toBeGreaterThan(1)
    unmount()
  })

  it('should not poll after a successful stream update', async () => {
    vi.stubGlobal('EventSource', FakeEventSource)
    const requests = countIncompletePolls()

    const { result } = renderHook(() => useBook('key-1'))
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
    vi.useFakeTimers({ loopLimit: POLL_TIMER_LOOP_LIMIT })
    act(() => FakeEventSource.instances[0]?.emit('book-updated', detail('key-1', true)))
    await act(async () => vi.runAllTimersAsync())

    expect(FakeEventSource.instances[0]?.url).toContain('/api/v1/books/key-1/events')
    expect(result.current.book?.complete).toBe(true)
    expect(requests.count).toBe(1)
  })
})
