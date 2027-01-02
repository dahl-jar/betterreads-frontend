import { apiPost } from '@/lib/api/client'

import { type EmailRequestInput } from './schemas'

export async function forgotPassword(input: EmailRequestInput): Promise<void> {
  await apiPost('/api/v1/auth/forgot-password', input, { refresh: false })
}
