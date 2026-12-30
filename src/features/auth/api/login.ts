import { apiPostIgnoringResponse } from '@/lib/api/client'

import { type LoginInput } from './schemas'
import { withSessionLock } from './sessionLock'

export function login(input: LoginInput): Promise<void> {
  const { identifier, password, rememberMe } = input
  return withSessionLock(() =>
    apiPostIgnoringResponse(
      '/api/v1/auth/login',
      { identifier, password, remember: rememberMe },
      { refresh: false },
    ),
  )
}
