import { z } from 'zod'

import { type CurrentUser, type LoginInput, type RegisterInput } from '@/types/auth'

const currentUserSchema = z.object({
  username: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
})

export type ForgotPasswordInput = {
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
}

export type ResendVerificationInput = {
  email: string
}

export type { CurrentUser, LoginInput, RegisterInput }

export function parseCurrentUser(raw: unknown): CurrentUser {
  return currentUserSchema.parse(raw)
}
