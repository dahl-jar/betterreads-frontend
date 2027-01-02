import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { problemResponse, stubSignedOut } from '@/testing/authHandlers'
import { server } from '@/testing/msw-server'
import { CURRENT_PASSWORD, NEW_PASSWORD } from '@/testing/passwords'
import { renderWithProviders, screen, waitFor } from '@/testing/test-utils'

import { ResetPasswordForm } from '../components/ResetPasswordForm'

const RESET_URL = 'http://localhost:8080/api/v1/auth/reset-password'
const TOKEN = 'reset-token-123'

function renderReset() {
  const requests: unknown[] = []
  server.use(
    http.post(RESET_URL, async ({ request }) => {
      requests.push(await request.json())
      return requests.length === 1
        ? problemResponse(400, 'Password is too common')
        : new HttpResponse(null, { status: 204 })
    }),
  )
  const onSuccess = vi.fn()
  const { user } = renderWithProviders(<ResetPasswordForm token={TOKEN} onSuccess={onSuccess} />)
  return { user, requests, onSuccess }
}

async function submit(
  user: ReturnType<typeof renderReset>['user'],
  password: string,
  confirm = password,
) {
  const field = screen.getByLabelText('New password')
  const confirmation = screen.getByLabelText('Confirm password')
  await user.clear(field)
  await user.type(field, password)
  await user.clear(confirmation)
  await user.type(confirmation, confirm)
  await user.click(screen.getByRole('button', { name: 'Reset password' }))
}

beforeEach(stubSignedOut)

describe('ResetPasswordForm', () => {
  it('should not send when the passwords differ', async () => {
    const { user, requests } = renderReset()

    await submit(user, NEW_PASSWORD, CURRENT_PASSWORD)

    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument()
    expect(requests).toEqual([])
  })

  it('should allow correction after password rejection', async () => {
    const { user, requests, onSuccess } = renderReset()
    await submit(user, CURRENT_PASSWORD)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This password is too common. Choose another.',
    )

    await submit(user, NEW_PASSWORD)

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(requests).toEqual([
      { token: TOKEN, newPassword: CURRENT_PASSWORD },
      { token: TOKEN, newPassword: NEW_PASSWORD },
    ])
  })
})
