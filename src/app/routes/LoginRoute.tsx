import { Navigate, useLocation } from 'react-router-dom'

import { AuthLayout } from '@/app/components/AuthLayout'
import { AuthStatus } from '@/features/auth/components/AuthStatus'
import { LoginForm } from '@/features/auth/components/LoginForm'
import { useAuth } from '@/hooks/useAuth'
import { returnPathOf } from '@/lib/returnPath'

function accountMessage(state: unknown) {
  if (!state || typeof state !== 'object' || !('accountResult' in state)) {
    return
  }
  if (state.accountResult === 'signup') {
    return 'Account created. Log in to continue.'
  }
  if (state.accountResult === 'reset') {
    return 'Password reset. Log in with your new password.'
  }
  return undefined
}

export function LoginRoute() {
  const { status } = useAuth()
  const location = useLocation()
  const message = accountMessage(location.state)

  if (status === 'authenticated') {
    return <Navigate to={returnPathOf(location.state)} replace />
  }

  return (
    <AuthLayout
      title="Welcome back"
      backdrop
      footer={{ prompt: 'New here?', linkLabel: 'Create an account', to: '/register' }}
    >
      <div className="space-y-5">
        {message ? <AuthStatus>{message}</AuthStatus> : null}
        <LoginForm />
      </div>
    </AuthLayout>
  )
}
