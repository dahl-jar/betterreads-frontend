import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, onTestFinished } from 'vitest'

import { stubSignedOut } from '@/testing/authHandlers'
import { holdResponse } from '@/testing/holdResponse'
import { server } from '@/testing/msw-server'
import { renderWithProviders, screen, waitFor } from '@/testing/test-utils'

import { RegisterForm } from '../components/RegisterForm'

const REGISTER_URL = 'http://localhost:8080/api/v1/auth/register'
const EMAIL = 'user@example.com'
const CONFIRMATION =
  'Check your inbox for the next steps. If you don’t see an email, check your spam folder.'

function recordRegister() {
  const requests: unknown[] = []
  server.use(
    http.post(REGISTER_URL, async ({ request }) => {
      requests.push(await request.json())
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return requests
}

function holdRegister() {
  const requests: unknown[] = []
  const started = holdResponse()
  const response = holdResponse()
  server.use(
    http.post(REGISTER_URL, async ({ request }) => {
      requests.push(await request.json())
      if (requests.length === 1) {
        started.release()
        await response.held
      }
      return new HttpResponse(null, { status: 204 })
    }),
  )
  onTestFinished(response.release)
  return { requests, started: started.held, release: response.release }
}

async function requestLink(email: string) {
  const { user } = renderWithProviders(<RegisterForm />)
  await user.type(screen.getByLabelText('Email'), email)
  await user.click(screen.getByRole('button', { name: 'Send sign-up link' }))
  return user
}

async function resendLink() {
  const user = await requestLink(EMAIL)
  const first = await screen.findByRole('status')
  await user.click(screen.getByRole('button', { name: 'Send again' }))
  return { first, second: await screen.findByRole('status') }
}

async function submitAndResendWhileDelayed(
  user: ReturnType<typeof renderWithProviders>['user'],
  delayed: { started: Promise<void>; release: () => void },
) {
  const emailField = screen.getByLabelText('Email')
  await user.type(emailField, EMAIL)
  await user.click(screen.getByRole('button', { name: 'Send sign-up link' }))
  await delayed.started
  const disabledWhileSending = emailField.hasAttribute('disabled')
  await user.type(emailField, '{selectall}{backspace}')
  const valueWhileSending = emailField instanceof HTMLInputElement ? emailField.value : undefined
  delayed.release()
  await screen.findByRole('status')
  await user.click(screen.getByRole('button', { name: 'Send again' }))
  return { disabledWhileSending, valueWhileSending }
}

beforeEach(stubSignedOut)

describe('RegisterForm', () => {
  it('should resend only the submitted email', async () => {
    const requests = recordRegister()

    const { first, second } = await resendLink()

    expect(requests).toEqual([{ email: EMAIL }, { email: EMAIL }])
    expect(second).not.toBe(first)
    expect([first.textContent, second.textContent]).toEqual([CONFIRMATION, CONFIRMATION])
  })

  it('should keep the email field disabled while sending', async () => {
    const delayed = holdRegister()
    const { user } = renderWithProviders(<RegisterForm />)

    const { disabledWhileSending, valueWhileSending } = await submitAndResendWhileDelayed(
      user,
      delayed,
    )

    expect(disabledWhileSending).toBe(true)
    expect(valueWhileSending).toBe(EMAIL)
    await waitFor(() => expect(delayed.requests).toEqual([{ email: EMAIL }, { email: EMAIL }]))
  })

  it('should reject an email without a valid domain', async () => {
    const requests = recordRegister()

    await requestLink('user@localhost')

    expect(
      await screen.findByText('Enter a valid email with a domain, like name@example.com'),
    ).toBeInTheDocument()
    expect(requests).toEqual([])
  })
})
