import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'

import { setRefreshHandler } from '@/lib/api/client'
import { clearAccessToken } from '@/lib/api/token'
import { clearDrafts } from '@/lib/draftStore'
import { stubSignedIn, stubSignedOut } from '@/testing/authHandlers'
import { server } from '@/testing/msw-server'
import {
  cleanup as screenCleanup,
  renderWithProviders,
  screen,
  type userEvent,
} from '@/testing/test-utils'

import { ReviewComments } from '../components/ReviewComments'

import comment from './mocks/comment.json'

const BASE = 'http://localhost:8080/api/v1'
const THREAD_URL = `${BASE}/reviews/7/comments`
const SERVER_ERROR = 500

type User = ReturnType<typeof userEvent.setup>

function commentPage(comments: Record<string, unknown>[], total = comments.length) {
  return HttpResponse.json({ data: comments, meta: { total, offset: 0, limit: 20 } })
}

function stubThread(comments: Record<string, unknown>[], total = comments.length) {
  server.use(http.get(THREAD_URL, () => commentPage(comments, total)))
}

function stubPost(body: string) {
  server.use(
    http.post(THREAD_URL, () =>
      HttpResponse.json({ data: { ...comment, id: 9, body } }, { status: 201 }),
    ),
  )
}

function openSignedInThread() {
  stubSignedIn()
  stubThread([comment])
  return renderWithProviders(<ReviewComments reviewId={7} />).user
}

async function typeComment(user: User, text: string) {
  const box = await screen.findByRole('textbox', { name: 'Add a comment' })
  await user.type(box, text)
  return box
}

afterEach(() => {
  clearAccessToken()
  setRefreshHandler(undefined)
  clearDrafts()
})

describe('ReviewComments', () => {
  it('should load the next page when more comments are offered', async () => {
    stubSignedOut()
    let query: URLSearchParams | undefined
    server.use(
      http.get(THREAD_URL, ({ request }) => {
        const params = new URL(request.url).searchParams
        if (params.get('offset') === '0') {
          return commentPage([comment], 40)
        }
        query = params
        return commentPage([{ ...comment, id: 2, body: 'Second page' }], 40)
      }),
    )
    const { user } = renderWithProviders(<ReviewComments reviewId={7} />)

    await user.click(await screen.findByRole('button', { name: 'Show more comments' }))

    expect(await screen.findByText('Second page')).toBeInTheDocument()
    expect(query?.get('offset')).toBe('1')
    expect(query?.get('limit')).toBe('20')
  })

  it('should keep the comment as a draft when posting fails', async () => {
    stubSignedIn()
    stubThread([])
    server.use(http.post(THREAD_URL, () => new HttpResponse(null, { status: SERVER_ERROR })))
    const { user } = renderWithProviders(<ReviewComments reviewId={7} />)
    const box = await typeComment(user, 'Keep this draft')

    await user.click(screen.getByRole('button', { name: 'Post' }))

    expect(
      await screen.findByText('Could not post. Your text is saved as a draft. Try again.'),
    ).toBeInTheDocument()
    expect(box).toHaveValue('Keep this draft')
  })

  it('should bring back an unposted comment when the thread opens again', async () => {
    const user = openSignedInThread()
    await typeComment(user, 'Half a thought')
    screenCleanup()
    stubThread([comment])

    renderWithProviders(<ReviewComments reviewId={7} />)

    expect(await screen.findByRole('textbox', { name: 'Add a comment' })).toHaveValue(
      'Half a thought',
    )
  })

  it('should drop the draft once the comment is posted', async () => {
    stubPost('Posted')
    const user = openSignedInThread()
    await typeComment(user, 'Posted')
    await user.click(screen.getByRole('button', { name: 'Post' }))
    await screen.findByText('Posted')
    screenCleanup()
    stubThread([comment])

    renderWithProviders(<ReviewComments reviewId={7} />)

    expect(await screen.findByRole('textbox', { name: 'Add a comment' })).toHaveValue('')
  })
})
