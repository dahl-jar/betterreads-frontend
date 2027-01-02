import { http, HttpResponse } from 'msw'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { useAuth } from '@/hooks/useAuth'
import { PROFILE_URL, stubSignedIn } from '@/testing/authHandlers'
import { stubEmptyBookList } from '@/testing/bookHandlers'
import { server } from '@/testing/msw-server'
import { openTab } from '@/testing/openTab'
import { NEW_PASSWORD } from '@/testing/passwords'
import { renderWithProviders, screen, waitFor } from '@/testing/test-utils'

import { LoginRoute } from '../LoginRoute'
import { ResetPasswordRoute } from '../ResetPasswordRoute'

const RESET_URL = 'http://localhost:8080/api/v1/auth/reset-password'
function stubProfileOutage() {
  server.use(http.get(PROFILE_URL, () => new HttpResponse(null, { status: 500 })))
}

function SessionStatus() {
  const { status } = useAuth()
  return <span>{status}</span>
}

async function openResetLink() {
  stubSignedIn()
  stubEmptyBookList()
  server.use(
    http.post(RESET_URL, () => {
      stubProfileOutage()
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = renderWithProviders(
    <>
      <SessionStatus />
      <Routes>
        <Route path="/reset-password" element={<ResetPasswordRoute />} />
        <Route path="/login" element={<LoginRoute />} />
        <Route path="/" element={<p>Home</p>} />
      </Routes>
    </>,
    { route: '/reset-password?token=reset-token' },
  )
  await screen.findByText('authenticated')
  return user
}

async function resetPassword(user: ReturnType<typeof renderWithProviders>['user']) {
  await user.type(screen.getByLabelText(/new password/i), NEW_PASSWORD)
  await user.type(screen.getByLabelText(/confirm password/i), NEW_PASSWORD)
  await user.click(screen.getByRole('button', { name: /reset password/i }))
}

describe('ResetPasswordRoute', () => {
  it('should end the session on reset', async () => {
    const user = await openResetLink()
    const tab = openTab()

    await resetPassword(user)

    expect(await screen.findByText('anonymous')).toBeInTheDocument()
    expect(await screen.findByLabelText(/email or username/i)).toBeInTheDocument()
    expect(
      await screen.findByText('Password reset. Log in with your new password.'),
    ).toBeInTheDocument()
    await waitFor(() => expect(tab.onmessage).toHaveBeenCalledTimes(1))
  })
})
