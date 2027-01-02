import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { setRefreshHandler } from '@/lib/api/client'
import { problemResponse, SESSION_REPLY, stubSignedIn, stubSignedOut } from '@/testing/authHandlers'
import { server } from '@/testing/msw-server'
import { renderWithProviders, screen, waitFor } from '@/testing/test-utils'

import { LoginForm } from '../components/LoginForm'

const BASE = 'http://localhost:8080/api/v1/auth'

const CREDENTIALS = { identifier: 'user@example.com', password: 'opensesame' }

const RESET_MESSAGE = 'Reset your password to verify your email. Forgot password'

const RESET_LINK = { name: /^Forgot password$/ }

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
    const { user } = renderWithProviders(<LoginForm />)

    if (!remember) {
      await user.click(screen.getByRole('checkbox', { name: /remember me/i }))
    }
    await submit(user)

    await waitFor(() => expect(loginBody()).toEqual({ ...CREDENTIALS, remember }))
  })

  it('should offer reset for unverified accounts', async () => {
    server.use(
      http.post(`${BASE}/login`, () => problemResponse(403, 'Verify your email to log in')),
    )
    const { user } = renderWithProviders(<LoginForm />)

    await submit(user)

    await expectAlert(RESET_MESSAGE)
    expect(screen.getByRole('link', RESET_LINK)).toHaveAttribute('href', '/forgot-password')
  })

  it.each([
    {
      reason: 'credentials are invalid',
      response: () => problemResponse(401, 'Invalid credentials'),
      message: 'Email, username, or password is incorrect. Try again.',
    },
    {
      reason: 'the origin is refused',
      response: () => problemResponse(403, 'Origin refused'),
      message: UNAVAILABLE,
    },
    {
      reason: 'attempts are throttled',
      response: () => problemResponse(429, 'Too many attempts', { 'Retry-After': '6' }),
      message: 'Too many attempts. Try again in a moment.',
    },
  ])('should show the login message when $reason', async ({ response, message }) => {
    server.use(http.post(`${BASE}/login`, response))
    const { user } = renderWithProviders(<LoginForm />)

    await submit(user)

    await expectAlert(message)
  })
})
