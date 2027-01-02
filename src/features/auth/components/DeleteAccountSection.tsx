import { zodResolver } from '@hookform/resolvers/zod'
import { useCallback, useEffect, useId, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { z } from 'zod'

import { WarningIcon } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/useAuth'

import { AuthForm } from './AuthForm'
import { currentPasswordSchema } from './passwordSchema'
import { TextField } from './TextField'

const deleteSchema = z.object({ currentPassword: currentPasswordSchema })
type DeleteValues = z.infer<typeof deleteSchema>

type DeleteAccountSectionProps = {
  onDeleted: () => void
}

export function DeleteAccountSection({ onDeleted }: DeleteAccountSectionProps) {
  const { deleteAccount } = useAuth()
  const [open, setOpen] = useState(false)
  const titleId = useId()
  const form = useForm<DeleteValues>({
    resolver: zodResolver(deleteSchema),
    defaultValues: { currentPassword: '' },
  })
  const {
    reset,
    setFocus,
    formState: { isSubmitting },
  } = form
  const currentPassword = useWatch({ control: form.control, name: 'currentPassword' })
  const close = useCallback(() => {
    if (!isSubmitting) {
      reset()
      setOpen(false)
    }
  }, [isSubmitting, reset])

  useEffect(() => {
    if (open) {
      setFocus('currentPassword')
    }
  }, [open, setFocus])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, close])

  const onConfirm = async (values: DeleteValues) => {
    await deleteAccount(values.currentPassword)
    onDeleted()
  }

  return (
    <section className="mt-14 overflow-hidden rounded-[3px] border border-danger/40">
      <h2 className="flex items-center gap-2 border-b border-danger/25 bg-danger/5 px-5 py-3 font-semibold text-danger">
        <WarningIcon className="size-[1.125rem] shrink-0" />
        Delete account
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-5">
        <p className="min-w-0 max-w-[56ch] text-sm text-fg-2">
          <strong className="font-semibold text-fg">This can&apos;t be undone.</strong> Your account
          is disabled at once, and your shelves, ratings, reviews, and comments are removed after 30
          days.{' '}
          <Link to="/privacy" className="font-semibold text-brand underline underline-offset-2">
            What happens to my data
          </Link>
        </p>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={() => setOpen(true)}
          className="px-4"
        >
          Delete my account
        </Button>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-fg/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="w-full max-w-md rounded-lg border border-rule bg-raised p-6 shadow-xl"
          >
            <h3 id={titleId} className="font-title text-lg text-fg">
              Delete your account?
            </h3>
            <p className="mt-2 text-sm text-fg-2">
              This can&apos;t be undone. Your account is disabled now, and your data is removed
              after 30 days.
            </p>

            <div className="mt-4">
              <AuthForm form={form} action="delete" onSubmit={onConfirm}>
                <TextField<DeleteValues>
                  name="currentPassword"
                  label="Current password"
                  type="password"
                  autoComplete="current-password"
                  disabled={isSubmitting}
                />
                <div className="mt-5 flex justify-end gap-3">
                  <Button type="button" variant="outline" onClick={close} disabled={isSubmitting}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="destructive"
                    disabled={!currentPassword || isSubmitting}
                  >
                    {isSubmitting ? 'Deleting…' : 'Delete account'}
                  </Button>
                </div>
              </AuthForm>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
}
