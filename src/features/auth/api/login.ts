import { apiPostIgnoringResponse } from '@/lib/api/client'

import { type LoginInput } from './schemas'

export async function login(input: LoginInput): Promise<void> {
  const { identifier, password, rememberMe } = input
  await apiPostIgnoringResponse(
    '/api/v1/auth/login',
    { identifier, password, remember: rememberMe },
    { refresh: false },
  )
}
