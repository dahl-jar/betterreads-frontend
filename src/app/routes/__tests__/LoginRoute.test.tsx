import { delay, http, HttpResponse } from 'msw'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthenticatedPage } from '@/app/components/AuthenticatedPage'
import { setRefreshHandler } from '@/lib/api/client'
import {
  PROFILE_URL,
  SESSION_REPLY,
  stubLogin,
  stubSignedIn,
  stubSignedOut,
} from '@/testing/authHandlers'
import { stubEmptyBookList } from '@/testing/bookHandlers'
import { CurrentLocation } from '@/testing/CurrentLocation'
import { holdResponse } from '@/testing/holdResponse'
import auth from '@/testing/mocks/auth.json'
import { server } from '@/testing/msw-server'
import { openTab } from '@/testing/openTab'
import { renderWithProviders, screen, waitFor } from '@/testing/test-utils'

import { LoginRoute } from '../LoginRoute'

const AUTH_BASE = 'http://localhost:8080/api/v1/auth'
const IDENTIFIER = 'user@example.com'
const PASSWORD = 'opensesame'
const SLOW_ANSWER_MS = 50

beforeEach(() => {
  stubSignedOut()
  stubEmptyBookList()
})

afterEach(() => {
  setRefreshHandler(undefined)
})

function openLogin() {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginRoute />} />
      <Route path="/" element={<CurrentLocation />} />
    </Routes>,
    { route: '/login' },
  )
}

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
    http.get(PROFILE_URL, async () => {
      requested()
      await held
      return new HttpResponse(null, { status: 401 })
    }),
  )
  return { requested, release }
}

function stubStartupProfileDuringLogin() {
  const startup = holdResponse()
  server.use(
    http.get(
      PROFILE_URL,
      async () => {
        await startup.held
        return HttpResponse.json(auth)
      },
      { once: true },
    ),
    http.get(PROFILE_URL, () => new HttpResponse(null, { status: 500 })),
    http.post(`${AUTH_BASE}/login`, async () => {
      startup.release()
      await delay(SLOW_ANSWER_MS)
      return HttpResponse.json(SESSION_REPLY)
    }),
  )
}

async function submitLogin(user: ReturnType<typeof renderWithProviders>['user']) {
  await user.type(await screen.findByLabelText(/email or username/i), IDENTIFIER)
  await user.type(screen.getByLabelText(/^password/i), PASSWORD)
  await user.click(screen.getByRole('button', { name: /log in/i }))
}

describe('LoginRoute', () => {
  it('should go home when a signed-in reader opens the login page', async () => {
    stubSignedIn()

    openLogin()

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
    await user.click(await screen.findByLabelText(/remember me/i))

    await submitLogin(user)
    await waitFor(() => expect(profile.requested).toHaveBeenCalled())
    profile.release()

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not log in. Try again.')
    expect(screen.getByLabelText(/email or username/i)).toHaveValue(IDENTIFIER)
    expect(screen.getByLabelText(/^password/i)).toHaveValue(PASSWORD)
    expect(screen.getByLabelText(/remember me/i)).not.toBeChecked()
  })

  it('should keep the form when a late startup profile arrives during login', async () => {
    stubStartupProfileDuringLogin()
    const { user } = openLogin()

    await submitLogin(user)

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByLabelText(/email or username/i)).toHaveValue(IDENTIFIER)
  })
})
