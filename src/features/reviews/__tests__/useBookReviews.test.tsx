import { renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import { AuthProvider } from '@/app/components/AuthProvider'
import { setRefreshHandler } from '@/lib/api/client'
import { clearAccessToken } from '@/lib/api/token'
import { stubSignedIn } from '@/testing/authHandlers'
import review from '@/testing/mocks/review.json'
import { server } from '@/testing/msw-server'

import { type Review } from '../api/reviewSchemas'
import { useBookReviews } from '../hooks/useBookReviews'

const BASE = 'http://localhost:8080/api/v1'
const BOOK_REVIEWS_URL = `${BASE}/books/OL1W/reviews`
const OWN_REVIEWS_URL = `${BASE}/me/reviews`
const OWN_REVIEW_URL = `${BASE}/books/OL1W/reviews/me`
const BOOK_PAGE_LIMIT = 20
const OWN_PAGE_LIMIT = 100

function wrapper({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter>
      <AuthProvider>{children}</AuthProvider>
    </MemoryRouter>
  )
}

function reviewPage(reviews: Review[], limit = BOOK_PAGE_LIMIT) {
  return HttpResponse.json({ data: reviews, meta: { total: reviews.length, offset: 0, limit } })
}

function stubBookReviews(reviews: Review[]) {
  server.use(http.get(BOOK_REVIEWS_URL, () => reviewPage(reviews)))
}

function stubOwnReviews(reviews: Review[]) {
  server.use(http.get(OWN_REVIEWS_URL, () => reviewPage(reviews, OWN_PAGE_LIMIT)))
}

afterEach(() => {
  clearAccessToken()
  setRefreshHandler(undefined)
})

describe('useBookReviews', () => {
  it('should clear the own review after a delete', async () => {
    stubSignedIn()
    stubBookReviews([])
    stubOwnReviews([{ ...review, id: 9 }])
    server.use(http.delete(OWN_REVIEW_URL, () => new HttpResponse(null, { status: 204 })))

    const { result } = renderHook(() => useBookReviews('OL1W'), { wrapper })
    await waitFor(() => expect(result.current.myReview?.id).toBe(9))

    await result.current.remove()

    await waitFor(() => expect(result.current.myReview).toBeUndefined())
  })
})
