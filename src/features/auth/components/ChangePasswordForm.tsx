import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/useAuth'

import { changePassword } from '../api/changePassword'

import { AuthForm } from './AuthForm'
import {
  PASSWORD_MIN,
  currentPasswordSchema,
  confirmationMatches,
  passwordSchema,
} from './passwordSchema'
import { TextField } from './TextField'

const changePasswordFormSchema = z
  .object({
    currentPassword: currentPasswordSchema,
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine(...confirmationMatches('newPassword'))

type ChangePasswordFormValues = z.infer<typeof changePasswordFormSchema>

type ChangePasswordFormProps = {
  onSuccess: () => void
  onCancel: () => void
}

export function ChangePasswordForm({ onSuccess, onCancel }: ChangePasswordFormProps) {
  const { recheckSession } = useAuth()
  const form = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordFormSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })

  const onSubmit = async (values: ChangePasswordFormValues) => {
    await changePassword({
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
    })
    await recheckSession()
    onSuccess()
  }

  return (
    <div className="basis-full pb-2">
      <AuthForm form={form} onSubmit={onSubmit} action="change">
        <div className="grid max-w-xl gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]">
            <TextField<ChangePasswordFormValues>
              name="currentPassword"
              label="Current password"
              type="password"
              disabled={form.formState.isSubmitting}
              autoComplete="current-password"
            />
          </div>
          <TextField<ChangePasswordFormValues>
            name="newPassword"
            label="New password"
            type="password"
            disabled={form.formState.isSubmitting}
            autoComplete="new-password"
            description={`At least ${PASSWORD_MIN} characters.`}
          />
          <TextField<ChangePasswordFormValues>
            name="confirmPassword"
            label="Repeat new password"
            type="password"
            disabled={form.formState.isSubmitting}
            autoComplete="new-password"
          />
        </div>
        <div className="flex gap-3">
          <Button type="submit" size="sm" disabled={form.formState.isSubmitting}>
            Save password
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCancel}
            disabled={form.formState.isSubmitting}
          >
            Cancel
          </Button>
        </div>
      </AuthForm>
    </div>
  )
}
