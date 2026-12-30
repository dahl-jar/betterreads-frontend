import { apiPostIgnoringResponse } from '@/lib/api/client'

export async function logout(): Promise<void> {
  await apiPostIgnoringResponse('/api/v1/auth/logout', undefined)
}
