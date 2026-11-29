import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setRefreshHandler } from '@/lib/api/client'
import { clearAccessToken } from '@/lib/api/token'
import { stubSignedOut } from '@/testing/authHandlers'
import { renderWithProviders, screen } from '@/testing/test-utils'

import { DeleteAccountSection } from '../components/DeleteAccountSection'

async function openDialog(user: ReturnType<typeof renderWithProviders>['user']) {
  await user.click(screen.getByRole('button', { name: /delete my account/i }))
  return screen.getByRole('dialog')
}

afterEach(() => {
  clearAccessToken()
  setRefreshHandler(undefined)
})

beforeEach(stubSignedOut)

describe('DeleteAccountSection', () => {
  it('should require the confirmation word', async () => {
    const { user } = renderWithProviders(<DeleteAccountSection onDeleted={vi.fn()} />)
    await openDialog(user)

    const confirm = screen.getByRole('button', { name: /delete account/i })
    expect(confirm).toBeDisabled()

    await user.type(screen.getByRole('textbox'), 'delete')
    expect(confirm).toBeEnabled()
  })

})
