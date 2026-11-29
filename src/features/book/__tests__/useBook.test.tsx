import { renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { server } from '@/testing/msw-server'

import type { BookDetail } from '../api/getBook'
import { useBook } from '../hooks/useBook'

import sparseDetail from './mocks/book-detail-sparse.json'

const BOOK_URL = 'http://localhost:8080/api/v1/books/key-1'

type SubscribeOptions = {
  onUpdate: (book: BookDetail) => void
  onError?: () => void
}

type SubscribeArgs = [string, SubscribeOptions]

const subscribeMock = vi.hoisted(() =>
  vi.fn<(...args: SubscribeArgs) => () => void>(() => () => undefined),
)

vi.mock('../api/subscribeToBook', () => ({
  subscribeToBook: (key: string, options: SubscribeOptions) => subscribeMock(key, options),
}))

afterEach(() => {
  subscribeMock.mockClear()
})

function body(overrides: Record<string, unknown> = {}) {
  return { ...sparseDetail, key: 'key-1', complete: true, title: 'A Book', ...overrides }
}

describe('useBook', () => {
  it.each([
    { status: 404, expected: 'notFound' },
    { status: 500, expected: 'error' },
  ])('should report $expected on a $status response', async ({ status, expected }) => {
    server.use(http.get(BOOK_URL, () => new HttpResponse(null, { status })))

    const { result } = renderHook(() => useBook('key-1'))

    await waitFor(() => expect(result.current.status).toBe(expected))
  })

  it('should not open a stream for an already-complete book', async () => {
    server.use(http.get(BOOK_URL, () => HttpResponse.json({ data: body({ complete: true }) })))

    const { result } = renderHook(() => useBook('key-1'))
    await waitFor(() => expect(result.current.status).toBe('success'))

    expect(subscribeMock).not.toHaveBeenCalled()
  })
})
