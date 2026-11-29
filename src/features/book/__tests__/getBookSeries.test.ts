import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import bookSeries from '@/testing/mocks/book-series.json'
import { server } from '@/testing/msw-server'

import { getBookSeries } from '../api/getBookSeries'

const RED_RISING_KEY = 'OL26W'
const SERIES_URL = `http://localhost:8080/api/v1/books/${RED_RISING_KEY}/series`

const [goldenSon] = bookSeries.books

function stubSeries(series: unknown[]) {
  server.use(http.get(SERIES_URL, () => HttpResponse.json({ data: series })))
}

function without(source: Record<string, unknown>, field: string) {
  return Object.fromEntries(Object.entries(source).filter(([name]) => name !== field))
}

describe('getBookSeries', () => {
  it.each([
    {
      case: 'a book with no cover',
      series: { ...bookSeries, books: [without(goldenSon!, 'coverUrl')] },
    },
    {
      case: 'decimal positions',
      series: { ...bookSeries, position: 0.5, books: [{ ...goldenSon!, position: 2.5 }] },
    },
  ])('should parse $case', async ({ series }) => {
    stubSeries([series])

    const parsed = await getBookSeries(RED_RISING_KEY)

    expect(parsed).toEqual([series])
  })
})
