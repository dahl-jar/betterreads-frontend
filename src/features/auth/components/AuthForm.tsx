import { useState, type ReactNode } from 'react'
import type { FieldValues, SubmitHandler, UseFormReturn } from 'react-hook-form'

import { Form } from '@/components/ui/form'
import { ApiError } from '@/lib/api/client'

import { INVALID_EMAIL_MESSAGE } from './emailSchema'
import { PASSWORD_MAX_BYTES_MESSAGE, PASSWORD_MIN_MESSAGE } from './passwordSchema'
import { USERNAME_MESSAGE } from './usernameSchema'

const BAD_REQUEST = 400
const UNAUTHORIZED = 401
const CONFLICT = 409
const TOO_MANY_REQUESTS = 429

type AuthAction = 'email' | 'signup' | 'reset' | 'change' | 'delete'

const GENERAL_ERRORS: Record<AuthAction, string> = {
  email: 'Could not send the email. Try again.',
  signup: 'Could not create your account. Try again.',
  reset: 'Could not reset your password. Try again.',
  change: 'Could not change your password. Try again.',
  delete: 'Could not delete your account. Try again.',
}

const PASSWORD_MESSAGES = {
  'Password is too common': 'This password is too common. Choose another.',
  'Password must be at least 8 characters': PASSWORD_MIN_MESSAGE,
  'Password exceeds 72-byte limit': PASSWORD_MAX_BYTES_MESSAGE,
}

const CURRENT_PASSWORD_MESSAGE = {
  'Current password is incorrect': 'Current password is incorrect. Try again.',
}

const DETAIL_MESSAGES: Record<AuthAction, Record<string, string>> = {
  email: {
    'Invalid email address': INVALID_EMAIL_MESSAGE,
  },
  signup: {
    ...PASSWORD_MESSAGES,
    'Invalid or expired link': 'This sign-up link is invalid or expired. Request a new one.',
    'Username must be 3 to 50 letters, digits, dots, underscores or hyphens': USERNAME_MESSAGE,
  },
  reset: {
    ...PASSWORD_MESSAGES,
    'Invalid or expired link': 'This reset link is invalid or expired. Request a new one.',
  },
  change: {
    ...PASSWORD_MESSAGES,
    ...CURRENT_PASSWORD_MESSAGE,
    'New password must differ from the current password':
      'Choose a password different from your current one.',
  },
  delete: CURRENT_PASSWORD_MESSAGE,
}

function accountError(action: AuthAction, error: unknown): string {
  if (error instanceof TypeError || (error instanceof Error && error.name === 'AbortError')) {
    return 'Connection lost. We couldn’t confirm the result. Check your connection.'
  }
  if (!(error instanceof ApiError)) {
    return GENERAL_ERRORS[action]
  }
  if (error.status === TOO_MANY_REQUESTS) {
    return 'Too many attempts. Try again later.'
  }
  if (error.status === UNAUTHORIZED && (action === 'change' || action === 'delete')) {
    return 'Your session needs attention. Reload Settings to continue.'
  }
  return accountDetail(action, error)
}

function accountDetail(action: AuthAction, error: ApiError): string {
  if (
    error.status === CONFLICT &&
    action === 'signup' &&
    error.message === 'Username already taken'
  ) {
    return 'That username is taken. Try another.'
  }
  const messages = DETAIL_MESSAGES[action]
  if (error.status === BAD_REQUEST && Object.hasOwn(messages, error.message)) {
    return messages[error.message] ?? GENERAL_ERRORS[action]
  }
  return GENERAL_ERRORS[action]
}

type AuthFormProps<TValues extends FieldValues> = {
  form: UseFormReturn<TValues>
  onSubmit: SubmitHandler<TValues>
  action?: AuthAction
  errorMessage?: ReactNode
  children: ReactNode
}

export function AuthForm<TValues extends FieldValues>({
  form,
  onSubmit,
  action,
  errorMessage,
  children,
}: AuthFormProps<TValues>) {
  const [failed, setFailed] = useState(false)
  const [message, setMessage] = useState<string>()

  const handleSubmit: SubmitHandler<TValues> = async (values, event) => {
    try {
      await onSubmit(values, event)
    } catch (error: unknown) {
      if (action) {
        setMessage(accountError(action, error))
      }
      setFailed(true)
    }
  }

  return (
    <Form {...form}>
      <form
        onSubmit={(event) => {
          setFailed(false)
          setMessage(undefined)
          void form.handleSubmit(handleSubmit)(event)
        }}
        className="space-y-5"
        noValidate
      >
        {failed ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {message ?? errorMessage}
          </p>
        ) : null}
        {children}
      </form>
    </Form>
  )
}
