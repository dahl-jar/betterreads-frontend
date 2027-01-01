import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { AuthLayout } from '@/app/components/AuthLayout'
import { Button } from '@/components/ui/button'
import { VerifyEmail } from '@/features/auth/components/VerifyEmail'
import { useAuth } from '@/hooks/useAuth'

function LogoutPrompt() {
  const { logout } = useAuth()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  async function onLogout() {
    setPending(true)
    setFailed(false)
    try {
      await logout()
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-fg-2">Log out to create another account.</p>
      {failed ? (
        <p role="alert" className="text-sm text-destructive">
          Could not log out. Try again.
        </p>
      ) : null}
      <Button type="button" className="w-full" disabled={pending} onClick={() => void onLogout()}>
        Log out
      </Button>
    </div>
  )
}

function Signup({ token }: { token: string | null }) {
  const { status } = useAuth()
  const navigate = useNavigate()

  if (!token) {
    return (
      <p role="alert" className="text-sm text-destructive">
        This sign-up link is missing its token. Request a new one.
      </p>
    )
  }
  if (status === 'loading') {
    return null
  }
  if (status === 'authenticated') {
    return <LogoutPrompt />
  }

  async function onSuccess() {
    await navigate('/login', { replace: true, state: { accountResult: 'signup' } })
  }

  return <VerifyEmail key={token} token={token} onSuccess={onSuccess} />
}

export function VerifyEmailRoute() {
  const [searchParams] = useSearchParams()

  return (
    <AuthLayout
      title="Finish creating your account"
      footer={{ prompt: 'Need a new link?', linkLabel: 'Start again', to: '/register' }}
    >
      <Signup token={searchParams.get('token')} />
    </AuthLayout>
  )
}
