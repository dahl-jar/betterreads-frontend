import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { expect, it } from 'vitest'

import { AuthProvider } from '@/app/components/AuthProvider'
import { PROFILE_URL, stubSignedIn } from '@/testing/authHandlers'
import { server } from '@/testing/msw-server'
import { CURRENT_PASSWORD } from '@/testing/passwords'
import { render, screen, userEvent } from '@/testing/test-utils'

import { SettingsRoute } from '../SettingsRoute'

function openSettings() {
  stubSignedIn()
  server.use(http.delete(PROFILE_URL, () => new HttpResponse(null, { status: 204 })))
  const router = createMemoryRouter(
    [
      { path: '/settings', element: <SettingsRoute /> },
      { path: '/login', element: <p>Login</p> },
      { path: '/', element: <p>Home</p> },
    ],
    { initialEntries: ['/settings'] },
  )
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  )
  return userEvent.setup()
}

it('should open the home page after account deletion', async () => {
  const user = openSettings()

  await user.click(await screen.findByRole('button', { name: 'Delete my account' }))
  await user.type(screen.getByLabelText('Current password'), CURRENT_PASSWORD)
  await user.click(screen.getByRole('button', { name: 'Delete account' }))

  expect(await screen.findByText(/^(Home|Login)$/)).toHaveTextContent('Home')
})
