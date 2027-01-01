import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { useState } from 'react'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import { useAuth } from '@/hooks/useAuth'
import { ApiError, apiGet, setRefreshHandler } from '@/lib/api/client'
import { clearDrafts, readDraft, writeDraft } from '@/lib/draftStore'
import { PROFILE_URL, SESSION_REPLY, stubSignedIn, stubSignedOut } from '@/testing/authHandlers'
import { holdResponse } from '@/testing/holdResponse'
import auth from '@/testing/mocks/auth.json'
import draft from '@/testing/mocks/draft.json'
import { server } from '@/testing/msw-server'
import { openTab } from '@/testing/openTab'

import { AuthProvider } from '../AuthProvider'

const BASE = 'http://localhost:8080/api/v1/auth'
const SHELF = '/api/v1/shelf'
const OTHER_READER = { ...auth.data, username: 'other', email: 'other@example.com' }
const INPUT = { identifier: 'other', password: 'password', rememberMe: false }
const DRAFT_KEY = 'review-comment:7'
const SETTLE_MS = 50

function Probe({
  onError,
}: {
  onError: ((error: unknown) => void) | undefined
}): React.JSX.Element {
  const { user, status, login, logout, deleteAccount, recheckSession } = useAuth()
  const [result, setResult] = useState('idle')
  const settle = (action: Promise<unknown>) => {
    void action.then(
      () => setResult('resolved'),
      (error: unknown) => {
        onError?.(error)
        setResult('rejected')
      },
    )
  }
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="user">{user?.username ?? 'none'}</span>
      <span>{result}</span>
      <button onClick={() => settle(login(INPUT))}>login</button>
      <button onClick={() => settle(logout())}>logout</button>
      <button onClick={() => settle(deleteAccount())}>delete account</button>
      <button onClick={() => settle(recheckSession())}>recheck</button>
      <button onClick={() => settle(apiGet(SHELF))}>load protected</button>
    </div>
  )
}

function renderWithAuth(onError?: (error: unknown) => void) {
  render(
    <AuthProvider>
      <Probe onError={onError} />
    </AuthProvider>,
  )
}

async function expectReader(username: string): Promise<void> {
  const status = username === 'none' ? 'anonymous' : 'authenticated'
  await waitFor(() => {
    expect(screen.getByTestId('user').textContent).toBe(username)
    expect(screen.getByTestId('status').textContent).toBe(status)
  })
}

async function renderSignedIn(onError?: (error: unknown) => void): Promise<void> {
  stubSignedIn()
  renderWithAuth(onError)
  await expectReader('user')
}

async function clickAndWait(name: string, result: 'resolved' | 'rejected') {
  await userEvent.click(screen.getByRole('button', { name }))
  await screen.findByText(result)
}

function stubRefresh(result: 401 | 500 | 'network'): Request[] {
  const requests: Request[] = []
  server.use(
    http.get(`http://localhost:8080${SHELF}`, ({ request }) => {
      requests.push(request)
      return new HttpResponse(null, { status: 401 })
    }),
    http.post(`${BASE}/refresh`, ({ request }) => {
      requests.push(request)
      return result === 'network'
        ? HttpResponse.error()
        : new HttpResponse(null, { status: result })
    }),
  )
  return requests
}

function stubLogout(status: number) {
  server.use(http.post(`${BASE}/logout`, () => new HttpResponse(null, { status })))
}

function stubOtherReader() {
  server.use(http.get(PROFILE_URL, () => HttpResponse.json({ data: OTHER_READER })))
}

function holdStartup() {
  const started = holdResponse()
  const response = holdResponse()
  server.use(
    http.get(
      PROFILE_URL,
      async () => {
        started.release()
        await response.held
        return HttpResponse.json(auth)
      },
      { once: true },
    ),
    http.post(`${BASE}/login`, () => HttpResponse.json(SESSION_REPLY)),
  )
  renderWithAuth()
  return { started: started.held, release: response.release }
}

async function deliverStartup(startup: { release: () => void }): Promise<void> {
  await act(async () => {
    const delivered = holdResponse()
    server.events.on('response:mocked', delivered.release)
    startup.release()
    await delivered.held
    server.events.removeListener('response:mocked', delivered.release)
  })
}

function holdFailedLogin() {
  const response = holdResponse()
  server.use(
    http.post(`${BASE}/login`, async () => {
      await response.held
      return new HttpResponse(null, { status: 401 })
    }),
  )
  onTestFinished(response.release)
  return response
}

function stubProfileOutage() {
  server.use(http.get(PROFILE_URL, () => new HttpResponse(null, { status: 500 })))
}

function holdFailedProfile() {
  const response = holdResponse()
  server.use(
    http.post(`${BASE}/login`, () => HttpResponse.json(SESSION_REPLY)),
    http.get(PROFILE_URL, async () => {
      await response.held
      return new HttpResponse(null, { status: 500 })
    }),
  )
  onTestFinished(response.release)
  return response
}

afterEach(() => {
  setRefreshHandler(undefined)
  clearDrafts()
})

describe('AuthProvider', () => {
  it('should restore the reader after access expires', async () => {
    stubSignedOut()
    server.use(
      http.post(`${BASE}/refresh`, () => {
        stubSignedIn()
        return HttpResponse.json(SESSION_REPLY)
      }),
    )

    renderWithAuth()

    await expectReader('user')
  })

  it.each([401, 500, 'network'] as const)(
    'should sign out only on confirmed expiry (%s)',
    async (result) => {
      await renderSignedIn()
      const requests = stubRefresh(result)

      await clickAndWait('load protected', 'rejected')

      expect(requests.map((request) => request.method)).toEqual(['GET', 'POST'])
      await expectReader(result === 401 ? 'none' : 'user')
    },
  )

  it('should ignore a late startup profile', async () => {
    const startup = holdStartup()
    await startup.started
    stubOtherReader()

    await clickAndWait('login', 'resolved')
    await deliverStartup(startup)

    await expectReader('other')
  })

  it('should ignore a late startup profile after the session ends', async () => {
    const startup = holdStartup()
    await startup.started
    stubSignedOut()

    await clickAndWait('recheck', 'resolved')
    await deliverStartup(startup)

    await expectReader('none')
  })

  it('should show the reader when a recheck succeeds after a failed startup', async () => {
    stubProfileOutage()
    renderWithAuth()
    await expectReader('none')
    stubSignedIn()

    await clickAndWait('recheck', 'resolved')

    await expectReader('user')
  })

  it("should keep another tab's sign-in when login fails", async () => {
    const startup = holdStartup()
    onTestFinished(startup.release)
    await startup.started
    const login = holdFailedLogin()
    await userEvent.click(screen.getByRole('button', { name: 'login' }))
    stubOtherReader()
    openTab().postMessage(null)
    await expectReader('other')
    stubProfileOutage()

    login.release()
    await screen.findByText('rejected')
    await act(() => delay(SETTLE_MS))

    await expectReader('other')
  })

  it('should restore the reader when login fails before the startup profile arrives', async () => {
    const startup = holdStartup()
    onTestFinished(startup.release)
    await startup.started
    stubSignedIn()
    server.use(http.post(`${BASE}/login`, () => new HttpResponse(null, { status: 401 })))

    await clickAndWait('login', 'rejected')

    await expectReader('user')
  })

  it('should keep the session when logout fails', async () => {
    await renderSignedIn()
    stubLogout(500)
    writeDraft('user', DRAFT_KEY, draft)

    await clickAndWait('logout', 'rejected')

    await expectReader('user')
    expect(readDraft('user', DRAFT_KEY)).toEqual(draft)
  })

  it('should clear the session after logout', async () => {
    await renderSignedIn()
    stubLogout(204)
    const tab = openTab()
    writeDraft('user', DRAFT_KEY, draft)

    await clickAndWait('logout', 'resolved')

    await expectReader('none')
    expect(readDraft('user', DRAFT_KEY)).toBeUndefined()
    await waitFor(() => expect(tab.onmessage).toHaveBeenCalledTimes(1))
  })

  it.each([
    { deleteStatus: 500, user: 'user', kept: draft },
    { deleteStatus: 204, user: 'none', kept: undefined },
  ])(
    'should clear drafts only after a successful account delete (status $deleteStatus)',
    async ({ deleteStatus, user, kept }) => {
      await renderSignedIn()
      server.use(http.delete(`${BASE}/me`, () => new HttpResponse(null, { status: deleteStatus })))
      writeDraft('user', DRAFT_KEY, draft)

      await clickAndWait('delete account', deleteStatus === 204 ? 'resolved' : 'rejected')

      await expectReader(user)
      expect(readDraft('user', DRAFT_KEY)).toEqual(kept)
    },
  )

  it("should follow another tab's account change", async () => {
    await renderSignedIn()
    const tab = openTab()
    stubOtherReader()

    tab.postMessage(null)

    await expectReader('other')
    expect(tab.onmessage).not.toHaveBeenCalled()
  })

  it('should notify other tabs even when the profile fails after login', async () => {
    const onError = vi.fn()
    await renderSignedIn(onError)
    const profile = holdFailedProfile()
    const tab = openTab()

    await userEvent.click(screen.getByRole('button', { name: 'login' }))
    await waitFor(() => expect(tab.onmessage).toHaveBeenCalledTimes(1))
    expect(screen.getByTestId('user').textContent).toBe('none')
    expect(screen.getByTestId('status').textContent).toBe('loading')
    profile.release()
    await screen.findByText('rejected')

    expect(onError).toHaveBeenCalledWith(expect.any(Error))
    expect(onError).not.toHaveBeenCalledWith(expect.any(ApiError))
    await expectReader('none')
  })
})
