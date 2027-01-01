import { delay, http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, onTestFinished } from 'vitest'

import { setRefreshHandler } from '@/lib/api/client'
import { clearDrafts, readDraft, writeDraft } from '@/lib/draftStore'
import { PROFILE_URL, stubSignedIn, stubSignedOut } from '@/testing/authHandlers'
import { holdResponse } from '@/testing/holdResponse'
import auth from '@/testing/mocks/auth.json'
import draft from '@/testing/mocks/draft.json'
import review from '@/testing/mocks/review.json'
import book from '@/testing/mocks/reviewed-book.json'
import { server } from '@/testing/msw-server'
import { renderWithProviders, screen, waitFor, within } from '@/testing/test-utils'

import { BookReviews } from '../components/BookReviews'

const BASE = 'http://localhost:8080/api/v1'
const OWN_REVIEW_URL = `${BASE}/books/OL1W/reviews/me`
const OWN_REVIEW = { ...review, author: 'user' }
const SERVER_ERROR = 500
const REVIEW_DRAFT = { ...draft, title: 'Unfinished', body: 'Halfway through the ending.' }

function stubBookReviews(reviews: Record<string, unknown>[], total = reviews.length) {
  server.use(
    http.get(`${BASE}/books/OL1W/reviews`, () =>
      HttpResponse.json({ data: reviews, meta: { total, offset: 0, limit: 20 } }),
    ),
  )
}

function stubOwnReviews(reviews: Record<string, unknown>[]) {
  server.use(
    http.get(`${BASE}/me/reviews`, () =>
      HttpResponse.json({ data: reviews, meta: { total: reviews.length, offset: 0, limit: 100 } }),
    ),
  )
}

function stubReader(own: Record<string, unknown>[], others: Record<string, unknown>[] = []) {
  stubSignedIn()
  stubBookReviews([...others, ...own])
  stubOwnReviews(own)
}

function stubSave(saved: Record<string, unknown>) {
  const sent: unknown[] = []
  server.use(
    http.put(OWN_REVIEW_URL, async ({ request }) => {
      sent.push(await request.json())
      return HttpResponse.json({ data: saved })
    }),
  )
  return sent
}

async function rateBeforeReaderChange() {
  stubReader([])
  const save = holdResponse()
  server.use(
    http.put(OWN_REVIEW_URL, async () => {
      await save.held
      return HttpResponse.json({ data: { ...OWN_REVIEW, title: null, body: null } })
    }),
  )
  const { user } = renderWithProviders(<BookReviews book={book} />)
  const star = await screen.findByRole('button', { name: 'Rate 5 of 5' })
  await waitFor(() => expect(star).toBeEnabled())
  await user.click(star)
  expect(star).toBeDisabled()
  return save
}

async function switchReader() {
  const tab = new BroadcastChannel('betterreads:session')
  onTestFinished(() => tab.close())
  server.use(
    http.get(PROFILE_URL, () =>
      HttpResponse.json({ data: { ...auth.data, username: 'otheruser' } }),
    ),
  )
  tab.postMessage(null)
  await screen.findByText('otheruser')
}

async function editOwnReview(saved: Record<string, unknown>) {
  stubReader([OWN_REVIEW])
  const sent = stubSave(saved)
  const { user } = renderWithProviders(<BookReviews book={book} />)
  await user.click(await screen.findByRole('button', { name: 'Edit review' }))
  await user.type(screen.getByLabelText('Title'), ', twice')
  return { user, sent }
}

function stubFailure(method: 'put' | 'delete') {
  server.use(http[method](OWN_REVIEW_URL, () => new HttpResponse(null, { status: SERVER_ERROR })))
}

async function failingEdit() {
  stubReader([OWN_REVIEW])
  stubFailure('put')
  const { user } = renderWithProviders(<BookReviews book={book} />)
  await user.click(await screen.findByRole('button', { name: 'Edit review' }))
  return user
}

afterEach(() => {
  setRefreshHandler(undefined)
  clearDrafts()
})

describe('BookReviews', () => {
  it('should open the comments of a review in the window from its comment count', async () => {
    stubSignedOut()
    stubBookReviews([
      { ...review, commentCount: 3 },
      { ...review, id: 2, commentCount: 0 },
    ])
    const { user } = renderWithProviders(
      <BookReviews book={book} renderComments={(reviewId) => <p>{`thread ${reviewId}`}</p>} />,
    )

    await user.click(await screen.findByRole('button', { name: '3 comments' }))

    const dialog = screen.getByRole('dialog', { name: 'Dune' })
    expect(within(dialog).getByText('thread 1')).toBeInTheDocument()
    expect(screen.queryByText('thread 2')).toBeNull()
  })

  it('should ignore a rating saved after the reader changes', async () => {
    const save = await rateBeforeReaderChange()

    await switchReader()
    save.release()

    await waitFor(() => expect(screen.getByRole('button', { name: 'Rate 5 of 5' })).toBeEnabled())
    expect(screen.queryByLabelText('Title')).toBeNull()
    expect(screen.getByRole('button', { name: 'Rate 5 of 5' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('should close the editor when the reader changes', async () => {
    await editOwnReview(OWN_REVIEW)
    stubReader([])

    await switchReader()

    expect(screen.queryByLabelText('Title')).toBeNull()
  })

  it('should save the edited text with the saved rating', async () => {
    const { user, sent } = await editOwnReview({ ...OWN_REVIEW, title: 'A desert epic, twice' })

    await user.click(screen.getByRole('button', { name: 'Save review' }))

    expect(await screen.findByText('A desert epic, twice')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Review' })).toBeNull()
    expect(sent).toEqual([
      { rating: 5, title: 'A desert epic, twice', body: 'Spice and sandworms.' },
    ])
    expect(readDraft('user', 'review:OL1W')).toBeUndefined()
  })

  it('should preserve review text when the rating changes', async () => {
    const { user, sent } = await editOwnReview({ ...OWN_REVIEW, rating: 2 })

    await user.click(screen.getByRole('button', { name: 'Rate 2 of 5' }))

    await waitFor(() =>
      expect(sent).toEqual([{ rating: 2, title: 'A desert epic', body: 'Spice and sandworms.' }]),
    )
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Rate 3 of 5' })).toHaveAttribute(
        'aria-pressed',
        'false',
      ),
    )
    expect(screen.getByLabelText('Title')).toHaveValue('A desert epic, twice')
  })

  it.each([
    {
      lookup: 'is pending',
      respond: async () => {
        await delay('infinite')
        return HttpResponse.json({ data: [], meta: { total: 0, offset: 0, limit: 100 } })
      },
    },
    { lookup: 'fails', respond: () => new HttpResponse(null, { status: SERVER_ERROR }) },
  ])(
    'should block rating changes until ownership loads when the lookup $lookup',
    async ({ respond }) => {
      stubSignedIn()
      stubBookReviews([OWN_REVIEW])
      server.use(http.get(`${BASE}/me/reviews`, respond))
      const sent = stubSave(OWN_REVIEW)
      const { user } = renderWithProviders(<BookReviews book={book} />)

      const star = await screen.findByRole('button', { name: 'Rate 3 of 5' })
      await user.click(star)

      expect(star).toBeDisabled()
      expect(sent).toEqual([])
    },
  )

  it('should keep the review text as a draft when saving fails', async () => {
    const user = await failingEdit()
    const title = screen.getByLabelText('Title')
    const body = screen.getByLabelText('Review')
    await user.clear(title)
    await user.type(title, 'Golden path')
    await user.clear(body)
    await user.type(body, 'The ending earned it.')

    await user.click(screen.getByRole('button', { name: 'Save review' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save your review. Your text is saved as a draft. Try again.',
    )
    expect(screen.getByLabelText('Title')).toHaveValue('Golden path')
    expect(screen.getByLabelText('Review')).toHaveValue('The ending earned it.')
    expect(readDraft('user', 'review:OL1W')).toMatchObject({
      title: 'Golden path',
      body: 'The ending earned it.',
    })
  })

  it('should open the editor with the saved draft over the saved review', async () => {
    stubReader([OWN_REVIEW])
    writeDraft('user', 'review:OL1W', REVIEW_DRAFT)
    const { user } = renderWithProviders(<BookReviews book={book} />)
    await screen.findByRole('button', { name: 'Edit review' })

    await user.click(screen.getByRole('button', { name: 'Continue writing' }))

    expect(screen.getByLabelText('Title')).toHaveValue('Unfinished')
    expect(screen.getByLabelText('Review')).toHaveValue('Halfway through the ending.')
  })

  it('should show the unfinished review after its draft is saved on cancel', async () => {
    const { user } = await editOwnReview(OWN_REVIEW)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    await user.click(screen.getByRole('button', { name: 'Save draft' }))

    expect(screen.queryByRole('textbox', { name: 'Review' })).toBeNull()
    expect(screen.getByText('You have an unfinished review')).toBeInTheDocument()
  })

  it('should keep the existing review visible after removal fails', async () => {
    stubReader([OWN_REVIEW])
    stubFailure('delete')
    const { user } = renderWithProviders(<BookReviews book={book} />)

    await user.click(await screen.findByRole('button', { name: 'Remove' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not remove your review. Try again.',
    )
    expect(screen.getByRole('button', { name: 'Edit review' })).toBeInTheDocument()
    expect(screen.getAllByText('A desert epic')).toHaveLength(1)
  })
})
