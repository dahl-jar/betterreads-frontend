import type { UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { stubSignedIn } from '@/testing/authHandlers'
import { holdResponse } from '@/testing/holdResponse'
import { server } from '@/testing/msw-server'
import { renderWithProviders, screen, within } from '@/testing/test-utils'

import { Header } from '../Header'

const BASE = 'http://localhost:8080/api/v1'
const LOGOUT = `${BASE}/auth/logout`

async function openAccountMenu(): Promise<UserEvent> {
  stubSignedIn()
  server.use(http.get(`${BASE}/me/books/counts`, () => HttpResponse.json({ data: { total: 0 } })))
  const { user } = renderWithProviders(<Header />)
  await user.click(await screen.findByRole('button', { name: 'Account menu' }))
  return user
}

function holdFailedLogout() {
  const response = holdResponse()
  let requests = 0
  server.use(
    http.post(LOGOUT, async () => {
      requests += 1
      await response.held
      return new HttpResponse(null, { status: 500 })
    }),
  )
  return { release: response.release, requests: () => requests }
}

async function clickLogoutTwice(user: UserEvent) {
  const trigger = screen.getByRole('button', { name: 'Account menu' })
  await user.click(screen.getByRole('menuitem', { name: 'Log out' }))
  await user.click(trigger)
  await user.click(trigger)
  const logout = screen.getByRole('menuitem', { name: 'Log out' })
  await user.click(logout)
  return logout
}

describe('AccountMenu', () => {
  it('should offer another attempt when logout fails', async () => {
    const request = holdFailedLogout()
    const user = await openAccountMenu()

    const logout = await clickLogoutTwice(user)
    request.release()
    const alert = await screen.findByRole('alert')

    expect(request.requests()).toBe(1)
    expect(alert.textContent).toBe('Could not log out. Try again.')
    expect(logout).toHaveFocus()

    server.use(http.post(LOGOUT, () => new HttpResponse(null, { status: 204 })))
    await user.click(logout)

    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument()
  })

  it('should reopen the menu when logout fails after it closes', async () => {
    const request = holdFailedLogout()
    const user = await openAccountMenu()

    await user.click(screen.getByRole('menuitem', { name: 'Log out' }))
    await user.click(screen.getByRole('button', { name: 'Close menu' }))
    expect(screen.queryByRole('menu')).toBeNull()
    request.release()

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not log out. Try again.')
    expect(screen.getByRole('menu')).toBeInTheDocument()
  })

  it('should show the username and its initial', async () => {
    await openAccountMenu()

    const link = screen.getByRole('link', { name: /View your profile/ })

    expect(within(link).getByText('user')).toBeInTheDocument()
    expect(within(link).getByText('U')).toBeInTheDocument()
  })
})
