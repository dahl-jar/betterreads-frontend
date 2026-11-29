import { describe, expect, it } from 'vitest'

import searchHit from '@/testing/mocks/search-hit.json'

import type { BookSearchDocument } from '../api/searchBooks'
import { groupBySeries } from '../lib/groupBySeries'

function book(overrides: Partial<BookSearchDocument>): BookSearchDocument {
  return {
    ...searchHit,
    seriesName: null,
    seriesPosition: null,
    series: [],
    ...overrides,
  }
}

describe('groupBySeries', () => {
  it('should order each group by its own series position', () => {
    const wordsOfRadiance = book({
      bookId: 'wor',
      title: 'Words of Radiance',
      seriesName: 'The Stormlight Archive',
      seriesPosition: 2,
      series: [
        { name: 'The Stormlight Archive', position: 2 },
        { name: 'The Cosmere', position: 12 },
      ],
    })
    const warbreaker = book({
      bookId: 'w',
      title: 'Warbreaker',
      seriesName: 'The Cosmere',
      seriesPosition: 7,
      series: [{ name: 'The Cosmere', position: 7 }],
    })

    const groups = groupBySeries([wordsOfRadiance, warbreaker])

    expect(groups).toEqual([
      { kind: 'series', seriesName: 'The Stormlight Archive', books: [wordsOfRadiance] },
      { kind: 'series', seriesName: 'The Cosmere', books: [warbreaker, wordsOfRadiance] },
    ])
  })
})
