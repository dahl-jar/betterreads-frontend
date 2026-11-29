import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import review from '@/testing/mocks/review.json'
import { server } from '@/testing/msw-server'

import { deleteMyReview } from '../api/deleteMyReview'
import { findMyReviewForBook } from '../api/findMyReviewForBook'

const BASE = 'http://localhost:8080/api/v1'

function pageOf(reviews: Record<string, unknown>[], total: number, offset: number, limit: number) {
  return HttpResponse.json({ data: reviews, meta: { total, offset, limit } })
}

describe('deleteMyReview', () => {
  it('should delete a review', async () => {
    let method = ''
    server.use(
      http.delete(`${BASE}/books/OL1W/reviews/me`, ({ request }) => {
        method = request.method
        return new HttpResponse(null, { status: 204 })
      }),
    )

    await expect(deleteMyReview('OL1W')).resolves.toBeUndefined()
    expect(method).toBe('DELETE')
  })
})

describe('findMyReviewForBook', () => {
  it('should find a review on a later page', async () => {
    server.use(
      http.get(`${BASE}/me/reviews`, ({ request }) => {
        const offset = Number(new URL(request.url).searchParams.get('offset') ?? '0')
        if (offset === 0) {
          return pageOf([{ ...review, id: 8, bookKey: 'OL2W' }], 2, 0, 1)
        }
        return pageOf([review], 2, 1, 1)
      }),
    )

    const own = await findMyReviewForBook('OL1W')

    expect(own?.id).toBe(1)
  })
})
