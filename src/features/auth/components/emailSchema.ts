import { z } from 'zod'

const EMAIL_MAX = 254

export const INVALID_EMAIL_MESSAGE = 'Enter a valid email with a domain, like name@example.com'

export const emailSchema = z
  .email(INVALID_EMAIL_MESSAGE)
  .max(EMAIL_MAX, `Email must be at most ${EMAIL_MAX} characters`)
