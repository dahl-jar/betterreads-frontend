import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'

import { problemResponse, PROFILE_URL, stubSignedIn } from '@/testing/authHandlers'
import { server } from '@/testing/msw-server'
import { CURRENT_PASSWORD } from '@/testing/passwords'
import { renderWithProviders, screen, waitFor } from '@/testing/test-utils'

import { DeleteAccountSection } from '../components/DeleteAccountSection'

type User = ReturnType<typeof renderWithProviders>['user']

async function openDialog(user: User) {
  await user.click(screen.getByRole('button', { name: 'Delete my account' }))
  return screen.getByLabelText('Current password')
}

async function openDeletionDialog(respond: () => Response) {
  stubSignedIn()
  server.use(http.delete(PROFILE_URL, respond))
  const onDeleted = vi.fn()
  const { user } = renderWithProviders(<DeleteAccountSection onDeleted={onDeleted} />)
  const password = await openDialog(user)
  return { user, password, onDeleted }
}

async function submitDeletion(user: User, password: HTMLElement) {
  await user.type(password, CURRENT_PASSWORD)
  await user.click(screen.getByRole('button', { name: 'Delete account' }))
}

describe('DeleteAccountSection', () => {
  it('should focus the password field with deletion disabled', async () => {
    stubSignedIn()
    const { user } = renderWithProviders(<DeleteAccountSection onDeleted={vi.fn()} />)

    const password = await openDialog(user)

    expect(password).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeDisabled()
  })

  it('should reject an incorrect current password', async () => {
    const { user, password } = await openDeletionDialog(() =>
      problemResponse(400, 'Current password is incorrect'),
    )

    await submitDeletion(user, password)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Current password is incorrect. Try again.',
    )
  })

  it('should clear the password and error when canceled', async () => {
    const { user, password } = await openDeletionDialog(() =>
      problemResponse(400, 'Current password is incorrect'),
    )
    await submitDeletion(user, password)
    await screen.findByRole('alert')

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(await openDialog(user)).toHaveValue('')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('should ask to reload settings when the session expired', async () => {
    const { user, password } = await openDeletionDialog(() => problemResponse(401, 'Unauthorized'))

    await submitDeletion(user, password)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your session needs attention. Reload Settings to continue.',
    )
  })

  it('should notify the caller after account deletion', async () => {
    const { user, password, onDeleted } = await openDeletionDialog(
      () => new HttpResponse(null, { status: 204 }),
    )

    await submitDeletion(user, password)

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1))
  })
})
