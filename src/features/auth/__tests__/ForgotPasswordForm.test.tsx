import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { stubSignedOut } from '@/testing/authHandlers'
import { server } from '@/testing/msw-server'
import { renderWithProviders, screen, waitFor } from '@/testing/test-utils'

import { ForgotPasswordForm } from '../components/ForgotPasswordForm'
import { ResendVerificationForm } from '../components/ResendVerificationForm'

const AUTH_URL = 'http://localhost:8080/api/v1/auth'
const FORGOT_URL = `${AUTH_URL}/forgot-password`
const KNOWN_EMAIL = 'known@example.com'

function recordRequests(status = 204, url = FORGOT_URL) {
  const emails: string[] = []
  server.use(
    http.post(url, async ({ request }) => {
      const body = (await request.json()) as { email: string }
      emails.push(body.email)
      return new HttpResponse(null, { status })
    }),
  )
  return emails
}

async function requestReset(email: string) {
  const { user } = renderWithProviders(<ForgotPasswordForm />)
  await user.type(screen.getByLabelText(/email/i), email)
  await user.click(screen.getByRole('button', { name: /send reset link/i }))
}

beforeEach(stubSignedOut)

describe('ForgotPasswordForm', () => {
  it.each([
    {
      name: 'the forgot password form',
      form: <ForgotPasswordForm />,
      url: FORGOT_URL,
      button: /send reset link/i,
      message: 'If that email has an account, a reset link is on its way. Check your inbox.',
    },
    {
      name: 'the resend verification form',
      form: <ResendVerificationForm>{null}</ResendVerificationForm>,
      url: `${AUTH_URL}/resend-verification`,
      button: /resend verification/i,
      message: 'If that email needs verifying, a new link is on its way. Check your inbox.',
    },
  ])('should confirm the request from $name', async ({ form, url, button, message }) => {
    const emails = recordRequests(204, url)
    const { user } = renderWithProviders(form)
    await user.type(screen.getByLabelText(/email/i), KNOWN_EMAIL)
    await user.click(screen.getByRole('button', { name: button }))

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(message))
    expect(emails).toEqual([KNOWN_EMAIL])
  })

  it('should not submit an address without a valid domain', async () => {
    const emails = recordRequests()

    await requestReset('not-an-email')

    await waitFor(() => expect(screen.getByText(/valid email/i)).toBeInTheDocument())
    expect(emails).toEqual([])
  })

  it('should confirm a failed request', async () => {
    recordRequests(500)

    await requestReset(KNOWN_EMAIL)

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'If that email has an account, a reset link is on its way. Check your inbox.',
      ),
    )
  })
})
