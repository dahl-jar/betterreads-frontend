import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'

import { ReviewComments } from '@/features/comments/components/ReviewComments'
import { setRefreshHandler } from '@/lib/api/client'
import { clearAccessToken } from '@/lib/api/token'
import { clearDrafts } from '@/lib/draftStore'
import { stubSignedIn } from '@/testing/authHandlers'
import recentReview from '@/testing/mocks/recent-review.json'
import { server } from '@/testing/msw-server'
import { renderWithProviders, screen, waitFor } from '@/testing/test-utils'

import { RecentReviews } from '../components/RecentReviews'

const BASE = 'http://localhost:8080/api/v1'
const SECOND_REVIEW = { ...recentReview, id: 8, author: 'thirduser', title: 'Second take' }

function stubRecent(reviews: Record<string, unknown>[]) {
  server.use(
    http.get(`${BASE}/reviews/recent`, () => HttpResponse.json({ data: reviews })),
    http.get(`${BASE}/reviews/:id/comments`, () =>
      HttpResponse.json({ data: [], meta: { total: 0, offset: 0, limit: 20 } }),
    ),
  )
}

function renderRecent() {
  return renderWithProviders(
    <RecentReviews renderComments={(reviewId) => <ReviewComments reviewId={reviewId} />} />,
  )
}

async function openReviewBy(author: string) {
  const { user } = renderRecent()
  await user.click(
    await screen.findByRole('button', { name: `Read ${author}'s review of Golden Son` }),
  )
  return user
}

function openDialog() {
  return screen.getByRole('dialog', { name: 'Golden Son' })
}

afterEach(() => {
  clearAccessToken()
  setRefreshHandler(undefined)
  clearDrafts()
})

describe('RecentReviews', () => {
  it('should ask before closing over an unposted comment', async () => {
    stubSignedIn()
    stubRecent([recentReview])
    const user = await openReviewBy('otheruser')
    await user.type(await screen.findByRole('textbox', { name: 'Add a comment' }), 'Agreed')

    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(
      screen.getByRole('alertdialog', { name: 'Save your comment as a draft?' }),
    ).toBeInTheDocument()
  })

  it('should ask before moving to the next review over an unposted comment', async () => {
    stubSignedIn()
    stubRecent([recentReview, SECOND_REVIEW])
    const user = await openReviewBy('otheruser')
    await user.type(await screen.findByRole('textbox', { name: 'Add a comment' }), 'Agreed')

    await user.click(screen.getByRole('button', { name: 'Next review' }))

    expect(
      screen.getByRole('alertdialog', { name: 'Save your comment as a draft?' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Break the chains' })).toBeInTheDocument()
  })

  it('should keep the window open when closing is cancelled', async () => {
    stubSignedIn()
    stubRecent([recentReview])
    const user = await openReviewBy('otheruser')
    await user.type(await screen.findByRole('textbox', { name: 'Add a comment' }), 'Agreed')
    await user.keyboard('{Escape}')

    await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(openDialog()).toBeInTheDocument()
  })
})
