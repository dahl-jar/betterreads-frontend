import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { Button } from '@/components/ui/button'

import { resetPassword } from '../api/resetPassword'

import { AuthForm } from './AuthForm'
import { confirmationMatches, passwordSchema } from './passwordSchema'
import { TextField } from './TextField'

const resetPasswordFormSchema = z
  .object({
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine(...confirmationMatches('newPassword'))

type ResetPasswordFormValues = z.infer<typeof resetPasswordFormSchema>

type ResetPasswordFormProps = {
  token: string
  onSuccess: () => Promise<void>
}

export function ResetPasswordForm({ token, onSuccess }: ResetPasswordFormProps) {
  const form = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  })

  const onSubmit = async (values: ResetPasswordFormValues) => {
    await resetPassword({ token, newPassword: values.newPassword })
    await onSuccess()
  }

  return (
    <AuthForm form={form} onSubmit={onSubmit} action="reset">
      <TextField<ResetPasswordFormValues>
        name="newPassword"
        label="New password"
        type="password"
        disabled={form.formState.isSubmitting}
        autoComplete="new-password"
      />
      <TextField<ResetPasswordFormValues>
        name="confirmPassword"
        label="Confirm password"
        type="password"
        disabled={form.formState.isSubmitting}
        autoComplete="new-password"
      />
      <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
        Reset password
      </Button>
    </AuthForm>
  )
}
