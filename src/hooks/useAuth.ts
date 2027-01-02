import { createContext, useContext } from 'react'

import { type CurrentUser, type LoginInput } from '@/types/auth'

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

type AuthContextValue = {
  user: CurrentUser | undefined
  status: AuthStatus
  recheckSession: () => Promise<void>
  login: (input: LoginInput) => Promise<void>
  logout: () => Promise<void>
  deleteAccount: (currentPassword: string) => Promise<void>
  endSession: () => void
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
