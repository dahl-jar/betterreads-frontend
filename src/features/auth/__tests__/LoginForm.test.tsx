import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setRefreshHandler } from '@/lib/api/client'
import { SESSION_REPLY, stubSignedIn, stubSignedOut } from '@/testing/authHandlers'
import { server } from '@/testing/msw-server'
import { renderWithProviders, screen, waitFor } from '@/testing/test-utils'

import { LoginForm } from '../components/LoginForm'

const BASE = 'http://localhost:8080/api/v1/auth'

const CREDENTIALS = { identifier: 'user@example.com', password: 'opensesame' }

const VERIFY_MESSAGE = 'Verify your email to log in. Send a new verification email'

const VERIFY_LINK = { name: /send a new verification email/i }

function renderForm() {
  const onSuccess = vi.fn()
  const { user } = renderWithProviders(<LoginForm onSuccess={onSuccess} />)
  return { user, onSuccess }
}

async function submit(user: ReturnType<typeof renderWithProviders>['user']) {
  await user.type(screen.getByLabelText(/email or username/i), CREDENTIALS.identifier)
  await user.type(screen.getByLabelText(/password/i), CREDENTIALS.password)
  await user.click(screen.getByRole('button', { name: /log in/i }))
}

async function expectAlert(text: string) {
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(text))
}

function captureLoginBody(): () => unknown {
  let loginBody: unknown
  server.use(
    http.post(`${BASE}/login`, async ({ request }) => {
      loginBody = await request.json()
      stubSignedIn()
      return HttpResponse.json(SESSION_REPLY)
    }),
  )
  return () => loginBody
}

const UNAVAILABLE = 'Could not log in. Try again.'

const TITLES: Record<number, string> = {
  401: 'Unauthorized',
  403: 'Forbidden',
  429: 'Too Many Requests',
}

function loginProblem(status: number, detail: string): Response {
  const headers = new Headers({ 'Content-Type': 'application/problem+json' })
  if (status === 429) {
    headers.set('Retry-After', '6')
  }
  return HttpResponse.json(
    { type: 'about:blank', title: TITLES[status], status, detail },
    { status, headers },
  )
}

afterEach(() => {
  setRefreshHandler(undefined)
})

beforeEach(stubSignedOut)

describe('LoginForm', () => {
  it.each([
    { state: 'ticked', remember: true },
    { state: 'unticked', remember: false },
  ])('should send remember=$remember when the box is $state', async ({ remember }) => {
    const loginBody = captureLoginBody()
    const { user, onSuccess } = renderForm()

    if (!remember) {
      await user.click(screen.getByRole('checkbox', { name: /remember me/i }))
    }
    await submit(user)

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1))
    expect(loginBody()).toEqual({ ...CREDENTIALS, remember })
  })

  it('should ask the reader to verify their email when the account is unverified', async () => {
    server.use(http.post(`${BASE}/login`, () => loginProblem(403, 'Verify your email to log in')))
    const { user, onSuccess } = renderForm()

    await submit(user)

    await expectAlert(VERIFY_MESSAGE)
    expect(screen.getByRole('link', VERIFY_LINK)).toHaveAttribute('href', '/verify-email')
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it.each([
    {
      reason: 'credentials are invalid',
      response: () => loginProblem(401, 'Invalid credentials'),
      message: 'Email, username, or password is incorrect. Try again.',
    },
    {
      reason: 'the origin is refused',
      response: () => loginProblem(403, 'Origin refused'),
      message: UNAVAILABLE,
    },
    {
      reason: 'attempts are throttled',
      response: () => loginProblem(429, 'Too many attempts'),
      message: 'Too many attempts. Try again in a moment.',
    },
    {
      reason: 'the network fails',
      response: () => HttpResponse.error(),
      message: UNAVAILABLE,
    },
  ])('should show the login message when $reason', async ({ response, message }) => {
    server.use(http.post(`${BASE}/login`, response))
    const { user, onSuccess } = renderForm()

    await submit(user)

    await expectAlert(message)
    expect(onSuccess).not.toHaveBeenCalled()
  })
})
