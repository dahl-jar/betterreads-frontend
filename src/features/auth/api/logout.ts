import { apiPostIgnoringResponse } from '@/lib/api/client'

import { withSessionLock } from './sessionLock'

export function logout(): Promise<void> {
  return withSessionLock(() =>
    apiPostIgnoringResponse('/api/v1/auth/logout', undefined, { refresh: false }),
  )
}
