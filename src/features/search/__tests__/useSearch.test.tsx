import { renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { FakeEventSource } from '@/testing/fakeEventSource'
import searchHit from '@/testing/mocks/search-hit.json'
import { server } from '@/testing/msw-server'

import { PAGE_SIZE, useSearch } from '../hooks/useSearch'

const SEARCH_URL = 'http://localhost:8080/api/v1/search/books'

function makeHits(count: number, offset = 0) {
  return Array.from({ length: count }, (_, index) => ({
    ...searchHit,
    bookId: `book-${offset + index}`,
    title: `Book ${offset + index}`,
    authors: ['An Author'],
    subjects: [],
    popularityScore: 1,
  }))
}

function pagedResponse(
  hits: ReturnType<typeof makeHits>,
  total: number,
  offset: number,
  limit: number,
) {
  return HttpResponse.json({ data: hits, meta: { total, offset, limit } })
}

function pageOf(available: number) {
  return http.get(SEARCH_URL, ({ request }) => {
    const params = new URL(request.url).searchParams
    const offset = Number(params.get('offset') ?? '0')
    const limit = Number(params.get('limit') ?? String(PAGE_SIZE))
    const remaining = Math.max(0, available - offset)
    const count = Math.min(limit, remaining)
    return pagedResponse(makeHits(count, offset), available, offset, limit)
  })
}

async function searchWithoutHits() {
  server.use(pageOf(0))
  const { result } = renderHook(() => useSearch('an obscure title'))
  await waitFor(() => expect(result.current.status).toBe('staging'))
  return result
}

describe('useSearch', () => {
  it.each([
    { available: 40, page: 1, hasNextPage: true },
    { available: 3 * PAGE_SIZE, page: 3, hasNextPage: false },
  ])(
    'should report a next page as $hasNextPage on page $page of $available results',
    async ({ available, page, hasNextPage }) => {
      server.use(pageOf(available))

      const { result } = renderHook(() => useSearch('sanderson', page))

      await waitFor(() => expect(result.current.status).toBe('success'))
      expect(result.current.hits).toHaveLength(PAGE_SIZE)
      expect(result.current.hasNextPage).toBe(hasNextPage)
    },
  )

  describe('live hits', () => {
    beforeEach(() => {
      vi.stubGlobal('EventSource', FakeEventSource)
    })

    it('should show streamed hits when the search had none', async () => {
      const result = await searchWithoutHits()

      FakeEventSource.instances[0]!.emit('search-hit', searchHit)
      FakeEventSource.instances[0]!.emit('search-hit', { ...searchHit, bookId: 'second' })

      await waitFor(() => expect(result.current.status).toBe('success'))
      expect(result.current.hits.map((hit) => hit.bookId)).toEqual([searchHit.bookId, 'second'])
    })

    it('should close the stream when the query changes', async () => {
      server.use(pageOf(1))
      const { result, rerender } = renderHook(({ query }) => useSearch(query), {
        initialProps: { query: 'dune' },
      })
      await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))

      rerender({ query: 'mistborn' })

      await waitFor(() => expect(result.current.status).toBe('success'))
      expect(FakeEventSource.instances[0]?.closed).toBe(true)
    })
  })
})
