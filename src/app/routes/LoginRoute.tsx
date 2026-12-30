import { Navigate, useLocation } from 'react-router-dom'

import { AuthLayout } from '@/app/components/AuthLayout'
import { LoginForm } from '@/features/auth/components/LoginForm'
import { useAuth } from '@/hooks/useAuth'
import { returnPathOf } from '@/lib/returnPath'

export function LoginRoute() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'authenticated') {
    return <Navigate to={returnPathOf(location.state)} replace />
  }

  return (
    <AuthLayout
      title="Welcome back"
      backdrop
      footer={{ prompt: 'New here?', linkLabel: 'Create an account', to: '/register' }}
    >
      <LoginForm />
    </AuthLayout>
  )
}
