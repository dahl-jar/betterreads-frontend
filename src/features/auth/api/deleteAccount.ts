import { apiDelete } from '@/lib/api/client'

import { withSessionLock } from './sessionLock'

export async function deleteAccount(currentPassword: string): Promise<void> {
  await withSessionLock(async () => {
    await apiDelete('/api/v1/auth/profile', { retry: false, refresh: false }, { currentPassword })
  })
}
