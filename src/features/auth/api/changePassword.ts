import { apiPut } from '@/lib/api/client'

import { type ChangePasswordInput } from './schemas'
import { withSessionLock } from './sessionLock'

export async function changePassword(input: ChangePasswordInput): Promise<void> {
  await withSessionLock(async () => {
    await apiPut('/api/v1/auth/password', input, { retry: false, refresh: false })
  })
}
