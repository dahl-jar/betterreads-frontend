import { http, HttpResponse } from 'msw'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthenticatedPage } from '@/app/components/AuthenticatedPage'
import { setRefreshHandler } from '@/lib/api/client'
import { SESSION_REPLY, stubLogin, stubSignedIn, stubSignedOut } from '@/testing/authHandlers'
import { stubEmptyBookList } from '@/testing/bookHandlers'
import { CurrentLocation } from '@/testing/CurrentLocation'
import { holdResponse } from '@/testing/holdResponse'
import { server } from '@/testing/msw-server'
import { openTab } from '@/testing/openTab'
import { renderWithProviders, screen, waitFor } from '@/testing/test-utils'

import { LoginRoute } from '../LoginRoute'

const AUTH_BASE = 'http://localhost:8080/api/v1/auth'
const IDENTIFIER = 'user@example.com'

beforeEach(() => {
  stubSignedOut()
  stubEmptyBookList()
})

afterEach(() => {
  setRefreshHandler(undefined)
})

function openShelf() {
  return renderWithProviders(
    <Routes>
      <Route
        path="/shelf"
        element={
          <AuthenticatedPage>
            <CurrentLocation />
          </AuthenticatedPage>
        }
      />
      <Route path="/login" element={<LoginRoute />} />
    </Routes>,
    { route: '/shelf' },
  )
}

function signInFromAnotherTab() {
  stubSignedIn()
  openTab().postMessage(null)
}

function stubLoginWithHeldProfile() {
  const { held, release } = holdResponse()
  const requested = vi.fn()
  server.use(
    http.post(`${AUTH_BASE}/login`, () => HttpResponse.json(SESSION_REPLY)),
    http.get(`${AUTH_BASE}/me`, async () => {
      requested()
      await held
      return new HttpResponse(null, { status: 401 })
    }),
  )
  return { requested, release }
}

async function submitLogin(user: ReturnType<typeof renderWithProviders>['user']) {
  await user.type(await screen.findByLabelText(/email or username/i), IDENTIFIER)
  await user.type(screen.getByLabelText(/^password/i), 'opensesame')
  await user.click(screen.getByRole('button', { name: /log in/i }))
}

describe('LoginRoute', () => {
  it('should go home when a signed-in reader opens the login page', async () => {
    stubSignedIn()

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginRoute />} />
        <Route path="/" element={<CurrentLocation />} />
      </Routes>,
      { route: '/login' },
    )

    expect(await screen.findByText('/')).toBeInTheDocument()
  })

  it('should return to My books when the reader signs in from another tab', async () => {
    openShelf()
    await screen.findByLabelText(/email or username/i)

    signInFromAnotherTab()

    expect(await screen.findByText('/shelf')).toBeInTheDocument()
  })

  it('should go to My books after the signed-out redirect', async () => {
    stubLogin()
    const { user } = openShelf()

    await submitLogin(user)

    expect(await screen.findByText('/shelf')).toBeInTheDocument()
  })

  it('should keep the typed values when the profile fails after login', async () => {
    const { user } = openShelf()
    const profile = stubLoginWithHeldProfile()

    await submitLogin(user)
    await waitFor(() => expect(profile.requested).toHaveBeenCalled())
    profile.release()

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByLabelText(/email or username/i)).toHaveValue(IDENTIFIER)
  })
})
