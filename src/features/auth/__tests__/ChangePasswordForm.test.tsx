import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useAuth } from '@/hooks/useAuth'
import { setRefreshHandler } from '@/lib/api/client'
import { PROFILE_URL, SESSION_REPLY, stubSignedIn } from '@/testing/authHandlers'
import auth from '@/testing/mocks/auth.json'
import { server } from '@/testing/msw-server'
import { CURRENT_PASSWORD, NEW_PASSWORD } from '@/testing/passwords'
import { renderWithProviders, screen, waitFor } from '@/testing/test-utils'

import { ChangePasswordForm } from '../components/ChangePasswordForm'

const PASSWORD_URL = 'http://localhost:8080/api/v1/auth/password'

function Reader() {
  const { user } = useAuth()
  return <span>{user?.username}</span>
}

function renderForm() {
  const onSuccess = vi.fn()
  const rendered = renderWithProviders(
    <>
      <Reader />
      <ChangePasswordForm onSuccess={onSuccess} onCancel={vi.fn()} />
    </>,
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

function expireAccessOnChange() {
  const events: unknown[] = []
  server.use(
    http.put(PASSWORD_URL, async ({ request }) => {
      events.push(await request.json())
      server.use(
        http.get(
          PROFILE_URL,
          () => {
            events.push('expired')
            return new HttpResponse(null, { status: 401 })
          },
          { once: true },
        ),
        http.post('http://localhost:8080/api/v1/auth/refresh', () => {
          events.push('refresh')
          return HttpResponse.json(SESSION_REPLY)
        }),
        http.get(PROFILE_URL, () => {
          events.push('profile')
          return HttpResponse.json(auth)
        }),
      )
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return events
}

beforeEach(stubSignedIn)

afterEach(() => {
  setRefreshHandler(undefined)
})

describe('ChangePasswordForm', () => {
  it('should renew access after saving', async () => {
    const events = expireAccessOnChange()
    const { user, onSuccess } = renderForm()
    await screen.findByText(auth.data.username)
    onSuccess.mockImplementation(() => events.push('saved'))

    await fillAndSave(user)

    await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce())
    expect(events).toEqual([
      { currentPassword: CURRENT_PASSWORD, newPassword: NEW_PASSWORD },
      'expired',
      'refresh',
      'profile',
      'saved',
    ])
    expect(screen.getByText(auth.data.username)).toBeInTheDocument()
  })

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
