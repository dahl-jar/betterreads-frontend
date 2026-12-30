import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError, setRefreshHandler } from '@/lib/api/client'
import { server } from '@/testing/msw-server'

import { login } from '../api/login'

const LOGIN_URL = 'http://localhost:8080/api/v1/auth/login'

function rejectLogin() {
  server.use(
    http.post(LOGIN_URL, () =>
      HttpResponse.json(
        { detail: 'Invalid credentials' },
        { status: 401, headers: { 'X-Request-Id': 'login-request' } },
      ),
    ),
  )
}

afterEach(() => setRefreshHandler(undefined))

describe('login', () => {
  it('should reject without refreshing when credentials are invalid', async () => {
    rejectLogin()
    const refresh = vi.fn(() => Promise.resolve())
    setRefreshHandler(refresh)

    const result = login({ identifier: 'user', password: 'wrong', rememberMe: false })

    await expect(result).rejects.toBeInstanceOf(ApiError)
    await expect(result).rejects.toMatchObject({
      status: 401,
      message: 'Invalid credentials',
      requestId: 'login-request',
    })
    expect(refresh).not.toHaveBeenCalled()
  })
})
