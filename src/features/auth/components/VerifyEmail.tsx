import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { Button } from '@/components/ui/button'

import { verifyEmail } from '../api/verifyEmail'

import { AuthForm } from './AuthForm'
import { confirmationMatches, passwordSchema } from './passwordSchema'
import { TextField } from './TextField'
import { usernameSchema } from './usernameSchema'

const signupSchema = z
  .object({
    username: usernameSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine(...confirmationMatches('password'))

type SignupValues = z.infer<typeof signupSchema>

type VerifyEmailProps = {
  token: string
  onSuccess: () => Promise<void>
}

export function VerifyEmail({ token, onSuccess }: VerifyEmailProps) {
  const form = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { username: '', password: '', confirmPassword: '' },
  })

  const onSubmit = async ({ username, password }: SignupValues) => {
    await verifyEmail({ token, username, password })
    await onSuccess()
  }

  return (
    <AuthForm form={form} onSubmit={onSubmit} action="signup">
      <TextField<SignupValues>
        name="username"
        label="Username"
        disabled={form.formState.isSubmitting}
        autoComplete="username"
      />
      <TextField<SignupValues>
        name="password"
        label="Password"
        type="password"
        disabled={form.formState.isSubmitting}
        autoComplete="new-password"
      />
      <TextField<SignupValues>
        name="confirmPassword"
        label="Confirm password"
        type="password"
        disabled={form.formState.isSubmitting}
        autoComplete="new-password"
      />
      <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
        Create account
      </Button>
    </AuthForm>
  )
}
