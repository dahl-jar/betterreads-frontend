import { apiGet } from '@/lib/api/client'

import { type CurrentUser, parseCurrentUser } from './schemas'

export async function getProfile(): Promise<CurrentUser> {
  return parseCurrentUser(await apiGet('/api/v1/auth/profile'))
}
