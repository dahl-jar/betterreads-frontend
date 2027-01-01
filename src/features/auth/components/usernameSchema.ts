import { z } from 'zod'

const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,50}$/

export const USERNAME_MESSAGE =
  'Use 3 to 50 letters (A–Z or a–z), digits, dots, underscores or hyphens.'

export const usernameSchema = z.string().regex(USERNAME_PATTERN, USERNAME_MESSAGE)
