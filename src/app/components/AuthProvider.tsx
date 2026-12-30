import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'

import { deleteAccount as deleteAccountRequest } from '@/features/auth/api/deleteAccount'
import { getProfile } from '@/features/auth/api/getProfile'
import { login as loginRequest } from '@/features/auth/api/login'
import { logout as logoutRequest } from '@/features/auth/api/logout'
import { refresh as refreshRequest } from '@/features/auth/api/refresh'
import { notifySessionChanged, subscribeToSessionChanges } from '@/features/auth/api/sessionChanges'
import { AuthContext, type AuthStatus } from '@/hooks/useAuth'
import {
  advanceSessionVersion,
  ApiError,
  readSessionVersion,
  setRefreshHandler,
} from '@/lib/api/client'
import { clearDrafts } from '@/lib/draftStore'
import { type CurrentUser, type LoginInput } from '@/types/auth'

const UNAUTHORIZED = 401

export function AuthProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [user, setUser] = useState<CurrentUser | undefined>(undefined)
  const [status, setStatus] = useState<AuthStatus>('loading')

  const showReader = useCallback((reader: CurrentUser | undefined) => {
    setUser(reader)
    setStatus(reader ? 'authenticated' : 'anonymous')
  }, [])

  const startSession = useCallback(() => {
    advanceSessionVersion()
    setUser(undefined)
    setStatus('loading')
  }, [])

  useEffect(() => {
    async function restore(): Promise<void> {
      const version = readSessionVersion()
      const reader = await getProfile().catch(() => undefined)
      if (version === readSessionVersion()) {
        showReader(reader)
      }
    }

    setRefreshHandler(async () => {
      const version = readSessionVersion()
      try {
        await refreshRequest()
      } catch (error: unknown) {
        if (
          version === readSessionVersion() &&
          error instanceof ApiError &&
          error.status === UNAUTHORIZED
        ) {
          showReader(undefined)
        }
        throw error
      }
    })
    const unsubscribe = subscribeToSessionChanges(() => {
      startSession()
      void restore()
    })
    void restore()

    return () => {
      unsubscribe()
      setRefreshHandler(undefined)
      advanceSessionVersion()
    }
  }, [showReader, startSession])

  const login = useCallback(
    async (input: LoginInput) => {
      await loginRequest(input)
      startSession()
      notifySessionChanged()
      const version = readSessionVersion()
      try {
        const reader = await getProfile()
        if (version === readSessionVersion()) {
          showReader(reader)
        }
      } catch (cause: unknown) {
        if (version === readSessionVersion()) {
          showReader(undefined)
        }
        throw new Error('Could not load profile', { cause })
      }
    },
    [showReader, startSession],
  )

  const endSession = useCallback(() => {
    advanceSessionVersion()
    clearDrafts()
    showReader(undefined)
    notifySessionChanged()
  }, [showReader])

  const logout = useCallback(async () => {
    await logoutRequest()
    endSession()
  }, [endSession])

  const deleteAccount = useCallback(async () => {
    await deleteAccountRequest()
    endSession()
  }, [endSession])

  const value = useMemo(
    () => ({ user, status, login, logout, deleteAccount }),
    [user, status, login, logout, deleteAccount],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
