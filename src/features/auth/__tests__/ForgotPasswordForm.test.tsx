import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { stubSignedOut } from '@/testing/authHandlers'
import { server } from '@/testing/msw-server'
import { renderWithProviders, screen } from '@/testing/test-utils'

import { ForgotPasswordForm } from '../components/ForgotPasswordForm'

const FORGOT_URL = 'http://localhost:8080/api/v1/auth/forgot-password'
const KNOWN_EMAIL = 'known@example.com'

function recordRequests() {
  const requests: unknown[] = []
  server.use(
    http.post(FORGOT_URL, async ({ request }) => {
      requests.push(await request.json())
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return requests
}

async function requestReset(email: string) {
  const { user } = renderWithProviders(<ForgotPasswordForm />)
  await user.type(screen.getByLabelText(/email/i), email)
  await user.click(screen.getByRole('button', { name: /send reset link/i }))
}

beforeEach(stubSignedOut)

describe('ForgotPasswordForm', () => {
  it('should confirm the reset request', async () => {
    const requests = recordRequests()

    await requestReset(KNOWN_EMAIL)

    expect(await screen.findByRole('status')).toHaveTextContent(
      'If that email has an account, a reset link is on its way. Check your inbox.',
    )
    expect(requests).toEqual([{ email: KNOWN_EMAIL }])
  })

  it.each([
    [
      'throttled',
      () => new HttpResponse(null, { status: 429 }),
      'Too many attempts. Try again later.',
    ],
    [
      'offline',
      () => HttpResponse.error(),
      'Connection lost. We couldn’t confirm the result. Check your connection.',
    ],
    [
      'unavailable',
      () => new HttpResponse(null, { status: 500 }),
      'Could not send the email. Try again.',
    ],
  ] as const)('should report failed requests when %s', async (_reason, respond, message) => {
    server.use(http.post(FORGOT_URL, respond))

    await requestReset(KNOWN_EMAIL)

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
