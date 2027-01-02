import { z } from 'zod'

import { type CurrentUser, type LoginInput } from '@/types/auth'

const currentUserSchema = z.object({
  username: z.string(),
  email: z.string(),
})

export type EmailRequestInput = {
  email: string
}

export type ResetPasswordInput = {
  token: string
  newPassword: string
}

export type ChangePasswordInput = {
  currentPassword: string
  newPassword: string
}

export type VerifyEmailInput = {
  token: string
  username: string
  password: string
}

export type { CurrentUser, LoginInput }

export function parseCurrentUser(raw: unknown): CurrentUser {
  return currentUserSchema.parse(raw)
}
