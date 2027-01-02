import { apiPost } from '@/lib/api/client'

import { type EmailRequestInput } from './schemas'

export async function register(input: EmailRequestInput): Promise<void> {
  await apiPost('/api/v1/auth/register', input, { refresh: false })
}
