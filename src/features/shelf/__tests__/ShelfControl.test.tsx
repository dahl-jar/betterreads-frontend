import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useAuth } from '@/hooks/useAuth'
import { setRefreshHandler } from '@/lib/api/client'
import { clearAccessToken } from '@/lib/api/token'
import { stubSignedIn, stubSignedOut } from '@/testing/authHandlers'
import { holdResponse } from '@/testing/holdResponse'
import auth from '@/testing/mocks/auth.json'
import shelfEntry from '@/testing/mocks/shelf-entry.json'
import { server } from '@/testing/msw-server'
import { renderWithProviders, screen, waitFor } from '@/testing/test-utils'

import { ShelfControl } from '../components/ShelfControl'

const AUTH_BASE = 'http://localhost:8080/api/v1/auth'
const SHELF_BASE = 'http://localhost:8080/api/v1/me/books'
const DUNE_KEY = 'OL893415W'
const READ_ENTRY = { ...shelfEntry, status: 'FINISHED' as const }
const FAVORITE_READ_ENTRY = { ...READ_ENTRY, favorite: true }
const SERVER_ERROR = 500
const REPORT_SETTLE_MS = 200

function stubSignOut() {
  server.use(http.post(`${AUTH_BASE}/logout`, () => new HttpResponse(null, { status: 204 })))
}

function stubReader(shelf: Record<string, unknown>[] = []) {
  stubSignedIn()
  server.use(http.get(SHELF_BASE, () => HttpResponse.json({ data: shelf })))
}

function renderReporting() {
  const onEntryChange = vi.fn()
  const rendered = renderWithProviders(
    <>
      <ShelfControl bookKey={DUNE_KEY} onEntryChange={onEntryChange} />
      <SessionActions />
    </>,
  )
  return { onEntryChange, ...rendered }
}

async function expectUnshelvedUntilLoaded(requested: () => boolean, release: () => void) {
  await waitFor(() => expect(requested()).toBe(true))
  expect(screen.getByRole('button', { name: /want to read/i })).toBeInTheDocument()
  release()
  await waitFor(() => expect(screen.getByRole('button', { name: /want to read/i })).toBeEnabled())
}

function SessionActions() {
  const { login, logout } = useAuth()
  return (
    <>
      <button type="button" onClick={() => void logout()}>
        Sign out test reader
      </button>
      <button
        type="button"
        onClick={() =>
          void login({ identifier: 'otheruser', password: 'password', rememberMe: false })
        }
      >
        Sign in test reader
      </button>
    </>
  )
}

afterEach(() => {
  clearAccessToken()
  setRefreshHandler(undefined)
})

describe('ShelfControl', () => {
  it('should prompt signed-out readers', async () => {
    stubSignedOut()

    renderWithProviders(<ShelfControl bookKey={DUNE_KEY} />)

    expect(await screen.findByRole('link', { name: 'Log in to track this book' })).toHaveAttribute(
      'href',
      '/login',
    )
    expect(screen.queryByRole('button', { name: /want to read/i })).not.toBeInTheDocument()
  })

  it('should disable shelf writes until the existing entry is known', async () => {
    stubReader()
    let shelfRequested = false
    const shelf = holdResponse()
    server.use(
      http.get(SHELF_BASE, async () => {
        shelfRequested = true
        await shelf.held
        return HttpResponse.json({ data: [] })
      }),
    )

    renderWithProviders(<ShelfControl bookKey={DUNE_KEY} />)
    await waitFor(() => expect(shelfRequested).toBe(true))

    expect(screen.getByRole('button', { name: /want to read/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /choose shelf/i })).toBeDisabled()

    shelf.release()
    await waitFor(() => expect(screen.getByRole('button', { name: /want to read/i })).toBeEnabled())
  })

  it("should clear the previous reader's entry after the session changes", async () => {
    let currentReader = 'user'
    let nextShelfRequested = false
    const nextShelf = holdResponse()
    server.use(
      http.post(`${AUTH_BASE}/refresh`, () =>
        HttpResponse.json({ data: { ...auth, accessToken: 'jwt' } }),
      ),
      http.post(`${AUTH_BASE}/logout`, () => new HttpResponse(null, { status: 204 })),
      http.post(`${AUTH_BASE}/login`, () => {
        currentReader = 'otheruser'
        return HttpResponse.json({
          data: {
            ...auth,
            accessToken: 'next-jwt',
            user: { ...auth.user, username: currentReader, email: `${currentReader}@example.com` },
          },
        })
      }),
      http.get(SHELF_BASE, async () => {
        if (currentReader === 'user') {
          return HttpResponse.json({ data: [FAVORITE_READ_ENTRY] })
        }
        nextShelfRequested = true
        await nextShelf.held
        return HttpResponse.json({ data: [] })
      }),
    )
    const { user } = renderReporting()
    await screen.findByRole('button', { name: /^read$/i })
    await user.click(screen.getByRole('button', { name: /sign out test reader/i }))
    await screen.findByRole('link', { name: 'Log in to track this book' })

    await user.click(screen.getByRole('button', { name: /sign in test reader/i }))

    await expectUnshelvedUntilLoaded(() => nextShelfRequested, nextShelf.release)
  })

  it('should report no entry after the reader signs out', async () => {
    stubReader([READ_ENTRY])
    stubSignOut()
    const { user, onEntryChange } = renderReporting()
    await waitFor(() => expect(onEntryChange).toHaveBeenLastCalledWith(READ_ENTRY))

    await user.click(screen.getByRole('button', { name: 'Sign out test reader' }))

    await waitFor(() => expect(onEntryChange).toHaveBeenLastCalledWith(undefined))
  })

  it('should not report an entry saved after the reader signed out', async () => {
    stubReader()
    stubSignOut()
    const save = holdResponse()
    server.use(
      http.put(`${SHELF_BASE}/${DUNE_KEY}/status`, async () => {
        await save.held
        return HttpResponse.json({ data: shelfEntry })
      }),
    )
    const { user, onEntryChange } = renderReporting()
    await user.click(await screen.findByRole('button', { name: 'Want to read' }))
    await user.click(screen.getByRole('button', { name: 'Sign out test reader' }))
    await screen.findByRole('link', { name: 'Log in to track this book' })

    save.release()

    await expect(
      waitFor(() => expect(onEntryChange).toHaveBeenCalledWith(shelfEntry), {
        timeout: REPORT_SETTLE_MS,
      }),
    ).rejects.toThrow()
  })

  it('should not load the shelf when given an entry', async () => {
    stubSignedIn()
    let shelfRequested = false
    server.use(
      http.get(SHELF_BASE, () => {
        shelfRequested = true
        return HttpResponse.json({ data: [READ_ENTRY] })
      }),
    )

    renderWithProviders(<ShelfControl bookKey={DUNE_KEY} entry={READ_ENTRY} />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Read' })).toBeEnabled())

    await expect(
      waitFor(() => expect(shelfRequested).toBe(true), { timeout: REPORT_SETTLE_MS }),
    ).rejects.toThrow()
  })

  it('should say when a status change fails to save', async () => {
    stubReader()
    server.use(
      http.put(
        `${SHELF_BASE}/${DUNE_KEY}/status`,
        () => new HttpResponse(null, { status: SERVER_ERROR }),
      ),
    )
    const { user } = renderWithProviders(<ShelfControl bookKey={DUNE_KEY} />)
    await screen.findByRole('button', { name: /want to read/i })

    await user.click(screen.getByRole('button', { name: /choose shelf/i }))
    await user.click(screen.getByRole('menuitemradio', { name: /currently reading/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save your shelf. Try again.',
    )
  })
})
