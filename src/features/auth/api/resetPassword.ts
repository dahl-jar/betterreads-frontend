import { apiPost } from '@/lib/api/client'

import { type ResetPasswordInput } from './schemas'
import { withSessionLock } from './sessionLock'

export async function resetPassword(input: ResetPasswordInput): Promise<void> {
  await withSessionLock(async () => {
    await apiPost('/api/v1/auth/reset-password', input, { refresh: false })
  })
}
