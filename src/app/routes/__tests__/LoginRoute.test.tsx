import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { AuthenticatedPage } from '@/app/components/AuthenticatedPage'
import { setRefreshHandler } from '@/lib/api/client'
import { stubLogin, stubSignedOut } from '@/testing/authHandlers'
import { CurrentLocation } from '@/testing/CurrentLocation'
import { renderWithProviders, screen } from '@/testing/test-utils'

import { LoginRoute } from '../LoginRoute'

beforeEach(() => {
  stubSignedOut()
  stubLogin()
})

afterEach(() => {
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
