import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { Button } from '@/components/ui/button'

import { AuthForm } from './AuthForm'
import { AuthStatus } from './AuthStatus'
import { emailSchema } from './emailSchema'
import { TextField } from './TextField'

const emailRequestSchema = z.object({ email: emailSchema })

type EmailRequestValues = z.infer<typeof emailRequestSchema>

type EmailRequestFormProps = {
  send: (values: EmailRequestValues) => Promise<void>
  confirmation: string
  submitLabel: string
  resendLabel?: string
}

export function EmailRequestForm({
  send,
  confirmation,
  submitLabel,
  resendLabel,
}: EmailRequestFormProps) {
  const [submittedEmail, setSubmittedEmail] = useState<string>()
  const [confirmationCount, setConfirmationCount] = useState(0)
  const form = useForm<EmailRequestValues>({
    resolver: zodResolver(emailRequestSchema),
    defaultValues: { email: '' },
  })

  const onSubmit = async (values: EmailRequestValues) => {
    setConfirmationCount(0)
    const email = submittedEmail ?? values.email
    await send({ email })
    setSubmittedEmail(email)
    setConfirmationCount(confirmationCount + 1)
  }

  const status =
    confirmationCount > 0 ? <AuthStatus key={confirmationCount}>{confirmation}</AuthStatus> : null

  if (submittedEmail && !resendLabel) {
    return status
  }

  return (
    <AuthForm form={form} onSubmit={onSubmit} action="email">
      {submittedEmail ? (
        status
      ) : (
        <TextField<EmailRequestValues>
          name="email"
          label="Email"
          type="email"
          autoComplete="email"
          disabled={form.formState.isSubmitting}
        />
      )}
      <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
        {submittedEmail ? resendLabel : submitLabel}
      </Button>
      {submittedEmail ? (
        <p className="text-center text-sm text-fg-2">Wait a minute before trying again.</p>
      ) : null}
    </AuthForm>
  )
}
