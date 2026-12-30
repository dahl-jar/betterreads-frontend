import { apiPostIgnoringResponse } from '@/lib/api/client'

export async function refresh(): Promise<void> {
  await apiPostIgnoringResponse('/api/v1/auth/refresh', undefined, { refresh: false })
}
