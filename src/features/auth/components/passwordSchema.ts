import { z } from 'zod'

export const PASSWORD_MIN = 8
const PASSWORD_MAX_BYTES = 72
export const PASSWORD_MIN_MESSAGE = `Password must be at least ${PASSWORD_MIN} characters`
export const PASSWORD_MAX_BYTES_MESSAGE = `Password must be at most ${PASSWORD_MAX_BYTES} bytes`
const encoder = new TextEncoder()

export const currentPasswordSchema = z.string().min(1, 'Current password is required')

export const passwordSchema = z
  .string()
  .refine((password) => Array.from(password).length >= PASSWORD_MIN, PASSWORD_MIN_MESSAGE)
  .refine(
    (password) => encoder.encode(password).byteLength <= PASSWORD_MAX_BYTES,
    PASSWORD_MAX_BYTES_MESSAGE,
  )

type PasswordField = 'password' | 'newPassword'

type PasswordValues = Partial<Record<PasswordField | 'confirmPassword', string>>

type ConfirmationRefinement = [
  check: (values: PasswordValues) => boolean,
  issue: { message: string; path: string[] },
]

export function confirmationMatches(field: PasswordField): ConfirmationRefinement {
  return [
    (values) => values[field] === values.confirmPassword,
    { message: 'Passwords do not match', path: ['confirmPassword'] },
  ]
}
