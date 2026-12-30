import { apiPostIgnoringResponse } from '@/lib/api/client'

import { withSessionLock } from './sessionLock'

export function refresh(): Promise<void> {
  return withSessionLock(() =>
    apiPostIgnoringResponse('/api/v1/auth/refresh', undefined, { refresh: false }),
  )
}
