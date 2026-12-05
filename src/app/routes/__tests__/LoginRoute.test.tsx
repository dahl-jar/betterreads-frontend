import { http, HttpResponse } from 'msw'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { AuthenticatedPage } from '@/app/components/AuthenticatedPage'
import { setRefreshHandler } from '@/lib/api/client'
import { clearAccessToken } from '@/lib/api/token'
import { stubSignedOut } from '@/testing/authHandlers'
import { CurrentLocation } from '@/testing/CurrentLocation'
import auth from '@/testing/mocks/auth.json'
import { server } from '@/testing/msw-server'
import { renderWithProviders, screen } from '@/testing/test-utils'

import { LoginRoute } from '../LoginRoute'

const API = 'http://localhost:8080/api/v1'

beforeEach(() => {
  stubSignedOut()
  server.use(http.post(`${API}/auth/login`, () => HttpResponse.json({ data: auth })))
})

afterEach(() => {
  clearAccessToken()
  setRefreshHandler(undefined)
})

describe('LoginRoute', () => {
  it('should go to My books after the signed-out redirect', async () => {
    const { user } = renderWithProviders(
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

    await user.type(await screen.findByLabelText(/email or username/i), 'user@example.com')
    await user.type(screen.getByLabelText(/^password/i), 'opensesame')
    await user.click(screen.getByRole('button', { name: /log in/i }))

    expect(await screen.findByText('/shelf')).toBeInTheDocument()
  })
})
