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

function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === UNAUTHORIZED
}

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

  const restore = useCallback(() => {
    const version = readSessionVersion()
    void getProfile()
      .catch(() => undefined)
      .then((reader) => {
        if (version === readSessionVersion()) {
          showReader(reader)
        }
      })
  }, [showReader])

  const reloadSession = useCallback(() => {
    startSession()
    restore()
  }, [restore, startSession])

  const recheckSession = useCallback(async () => {
    const version = readSessionVersion()
    try {
      const reader = await getProfile()
      if (version === readSessionVersion()) {
        showReader(reader)
      }
    } catch (error: unknown) {
      if (version === readSessionVersion() && isUnauthorized(error)) {
        advanceSessionVersion()
        showReader(undefined)
        notifySessionChanged()
      }
    }
  }, [showReader])

  useEffect(() => {
    setRefreshHandler(async () => {
      const version = readSessionVersion()
      try {
        await refreshRequest()
      } catch (error: unknown) {
        if (version === readSessionVersion() && isUnauthorized(error)) {
          showReader(undefined)
        }
        throw error
      }
    })
    const unsubscribe = subscribeToSessionChanges(reloadSession)
    restore()

    return () => {
      unsubscribe()
      setRefreshHandler(undefined)
      advanceSessionVersion()
    }
  }, [reloadSession, restore, showReader])

  const login = useCallback(
    async (input: LoginInput) => {
      advanceSessionVersion()
      const loginVersion = readSessionVersion()
      try {
        await loginRequest(input)
      } catch (error: unknown) {
        if (status === 'loading' && loginVersion === readSessionVersion()) {
          restore()
        }
        throw error
      }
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
    [restore, showReader, startSession, status],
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

  const deleteAccount = useCallback(
    async (currentPassword: string) => {
      await deleteAccountRequest(currentPassword)
      endSession()
    },
    [endSession],
  )

  const value = useMemo(
    () => ({ user, status, login, logout, deleteAccount, endSession, recheckSession }),
    [user, status, login, logout, deleteAccount, endSession, recheckSession],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
