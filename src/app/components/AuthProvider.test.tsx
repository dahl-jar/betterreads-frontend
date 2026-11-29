import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'

import { useAuth } from '@/hooks/useAuth'
import { setRefreshHandler } from '@/lib/api/client'
import { clearAccessToken, getAccessToken } from '@/lib/api/token'
import { clearDrafts, readDraft, writeDraft } from '@/lib/draftStore'
import auth from '@/testing/mocks/auth.json'
import draft from '@/testing/mocks/draft.json'
import { server } from '@/testing/msw-server'

import { AuthProvider } from './AuthProvider'

const BASE = 'http://localhost:8080/api/v1/auth'

function Probe() {
  const { user, logout, deleteAccount } = useAuth()
  const signOut = () => void logout().catch(() => undefined)
  const removeAccount = () => void deleteAccount().catch(() => undefined)
  return (
    <div>
      <span data-testid="user">{user?.username ?? 'none'}</span>
      <button onClick={signOut}>sign out</button>
      <button onClick={removeAccount}>delete account</button>
    </div>
  )
}

function renderWithAuth() {
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )
}

async function renderSignedIn(logoutStatus: number) {
  server.use(
    http.post(`${BASE}/refresh`, () =>
      HttpResponse.json({ data: { ...auth, accessToken: 'jwt-3' } }),
    ),
    http.post(`${BASE}/logout`, () => new HttpResponse(null, { status: logoutStatus })),
  )
  renderWithAuth()
  await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('user'))
}

afterEach(() => {
  clearAccessToken()
  setRefreshHandler(undefined)
  clearDrafts()
})

describe('AuthProvider', () => {
  it.each([204, 500])(
    'should clear the session after logout with status %i',
    async (logoutStatus) => {
      await renderSignedIn(logoutStatus)
      writeDraft('user', 'review-comment:7', draft)

      await userEvent.click(screen.getByRole('button', { name: 'sign out' }))

      await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('none'))
      expect(getAccessToken()).toBeUndefined()
      expect(readDraft('user', 'review-comment:7')).toBeUndefined()
    },
  )

  it.each([
    { deleteStatus: 500, user: 'user', kept: draft },
    { deleteStatus: 204, user: 'none', kept: undefined },
  ])(
    'should clear drafts only when the account delete returns $deleteStatus',
    async ({ deleteStatus, user, kept }) => {
      let deleteRequests = 0
      await renderSignedIn(204)
      server.use(
        http.delete(`${BASE}/me`, () => {
          deleteRequests += 1
          return new HttpResponse(null, { status: deleteStatus })
        }),
      )
      writeDraft('user', 'review-comment:7', draft)

      await userEvent.click(screen.getByRole('button', { name: 'delete account' }))

      await waitFor(() => expect(deleteRequests).toBe(1))
      await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent(user))
      expect(readDraft('user', 'review-comment:7')).toEqual(kept)
    },
  )
})
