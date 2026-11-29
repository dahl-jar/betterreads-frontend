import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setRefreshHandler } from '@/lib/api/client'
import { clearAccessToken } from '@/lib/api/token'
import { stubSignedIn } from '@/testing/authHandlers'
import { server } from '@/testing/msw-server'
import { CURRENT_PASSWORD, NEW_PASSWORD } from '@/testing/passwords'
import { renderWithProviders, screen } from '@/testing/test-utils'

import { ChangePasswordForm } from '../components/ChangePasswordForm'

const PASSWORD_URL = 'http://localhost:8080/api/v1/auth/me/password'

function renderForm() {
  const onSuccess = vi.fn()
  const rendered = renderWithProviders(
    <ChangePasswordForm onSuccess={onSuccess} onCancel={vi.fn()} />,
  )
  return { onSuccess, ...rendered }
}

async function fillAndSave(
  user: ReturnType<typeof renderWithProviders>['user'],
  { repeat = NEW_PASSWORD, current = CURRENT_PASSWORD } = {},
) {
  const currentField = await screen.findByLabelText('Current password')
  if (current) {
    await user.type(currentField, current)
  }
  await user.type(screen.getByLabelText('New password'), NEW_PASSWORD)
  await user.type(screen.getByLabelText('Repeat new password'), repeat)
  await user.click(screen.getByRole('button', { name: 'Save password' }))
}

function recordChange() {
  const sent: { body?: unknown } = {}
  server.use(
    http.put(PASSWORD_URL, async ({ request }) => {
      sent.body = await request.json()
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return sent
}

beforeEach(stubSignedIn)

afterEach(() => {
  clearAccessToken()
  setRefreshHandler(undefined)
})

describe('ChangePasswordForm', () => {
  it('should not send when the new passwords differ', async () => {
    const sent = recordChange()
    const { user } = renderForm()

    await fillAndSave(user, { repeat: 'break-the-chain' })

    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument()
    expect(sent.body).toBeUndefined()
  })

  it('should not send without the current password', async () => {
    const sent = recordChange()
    const { user } = renderForm()

    await fillAndSave(user, { current: '' })

    expect(await screen.findByText('Current password is required')).toBeInTheDocument()
    expect(sent.body).toBeUndefined()
  })

})
