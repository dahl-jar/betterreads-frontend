import { http, HttpResponse } from 'msw'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setRefreshHandler } from '@/lib/api/client'
import { problemResponse, stubSignedIn, stubSignedOut } from '@/testing/authHandlers'
import { server } from '@/testing/msw-server'
import { NEW_PASSWORD } from '@/testing/passwords'
import { renderWithProviders, screen } from '@/testing/test-utils'

import { LoginRoute } from '../LoginRoute'
import { VerifyEmailRoute } from '../VerifyEmailRoute'

const BASE = 'http://localhost:8080/api/v1/auth'
const TOKEN = 'verify-token-123'
const PASSWORD = '\u{10400}'.repeat(8)
const USERNAME_ERROR = 'Use 3 to 50 letters (A–Z or a–z), digits, dots, underscores or hyphens.'

function openLink(route = `/verify-email?token=${TOKEN}`) {
  const requests: unknown[] = []
  const login = vi.fn(() => new HttpResponse(null, { status: 204 }))
  server.use(
    http.post(`${BASE}/login`, login),
    http.post(`${BASE}/verify-email`, async ({ request }) => {
      requests.push(await request.json())
      if (requests.length === 1) {
        return problemResponse(409, 'Username already taken')
      }
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = renderWithProviders(
    <Routes>
      <Route path="/verify-email" element={<VerifyEmailRoute />} />
      <Route path="/login" element={<LoginRoute />} />
    </Routes>,
    { route },
  )
  return { user, requests, login }
}

async function openLinkSignedIn(logoutStatus: number) {
  stubSignedIn()
  server.use(http.post(`${BASE}/logout`, () => new HttpResponse(null, { status: logoutStatus })))
  const { user } = openLink()
  await screen.findByText('Log out to create another account.')
  return { user, logoutButton: screen.getByRole('button', { name: 'Log out' }) }
}

type User = ReturnType<typeof openLink>['user']

async function submit(user: User, username: string, password: string, confirmation = password) {
  await user.type(await screen.findByLabelText('Username'), username)
  await user.type(screen.getByLabelText('Password'), password)
  await user.type(screen.getByLabelText('Confirm password'), confirmation)
  await user.click(screen.getByRole('button', { name: 'Create account' }))
}

async function finishSignup(user: User) {
  await submit(user, 'user', PASSWORD)
  await screen.findByText('That username is taken. Try another.')
  await user.type(screen.getByLabelText('Username'), '-2')
  await user.click(screen.getByRole('button', { name: 'Create account' }))
  return screen.findByText('Account created. Log in to continue.')
}

afterEach(() => {
  setRefreshHandler(undefined)
})

beforeEach(stubSignedOut)

describe('VerifyEmailRoute', () => {
  it('should finish signup on submit', async () => {
    const { user, requests, login } = openLink()
    await screen.findByLabelText('Username')
    expect(requests).toEqual([])

    const confirmation = await finishSignup(user)

    expect(confirmation).toBeInTheDocument()
    expect(requests).toEqual([
      { token: TOKEN, username: 'user', password: PASSWORD },
      { token: TOKEN, username: 'user-2', password: PASSWORD },
    ])
    expect(login).not.toHaveBeenCalled()
  })

  it('should show the signup form after a signed-in reader logs out', async () => {
    const { user, logoutButton } = await openLinkSignedIn(204)

    await user.click(logoutButton)

    expect(await screen.findByLabelText('Username')).toBeInTheDocument()
    expect(screen.queryByText('Log out to create another account.')).not.toBeInTheDocument()
  })

  it('should show an error when logout fails', async () => {
    const { user, logoutButton } = await openLinkSignedIn(500)

    await user.click(logoutButton)

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not log out. Try again.')
  })

  it('should show an alert when the signup token is missing', async () => {
    openLink('/verify-email')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This sign-up link is missing its token. Request a new one.',
    )
  })

  it.each([
    ['invalid username', 'user!', NEW_PASSWORD, NEW_PASSWORD, USERNAME_ERROR],
    [
      'a seven-character password',
      'user',
      '\u{10400}'.repeat(7),
      '\u{10400}'.repeat(7),
      'Password must be at least 8 characters',
    ],
    [
      'a password over 72 bytes',
      'user',
      'é'.repeat(37),
      'é'.repeat(37),
      'Password must be at most 72 bytes',
    ],
    ['mismatched passwords', 'user', NEW_PASSWORD, 'differentpass', 'Passwords do not match'],
  ])('should reject %s', async (_reason, username, password, confirmation, message) => {
    const { user, requests } = openLink()

    await submit(user, username, password, confirmation)

    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(requests).toEqual([])
  })
})
