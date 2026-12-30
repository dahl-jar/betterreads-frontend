import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError, setRefreshHandler } from '@/lib/api/client'
import { SESSION_REPLY } from '@/testing/authHandlers'
import { holdResponse } from '@/testing/holdResponse'
import { server } from '@/testing/msw-server'

import { login } from '../api/login'
import { refresh as refreshSession } from '../api/refresh'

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

function holdRefresh() {
  const started = holdResponse()
  const response = holdResponse()
  const send = vi
    .fn()
    .mockImplementationOnce(async () => {
      started.release()
      await response.held
      return HttpResponse.json(SESSION_REPLY)
    })
    .mockResolvedValue(HttpResponse.json(SESSION_REPLY))
  vi.stubGlobal('fetch', send)
  return { started: started.held, release: response.release, send }
}

afterEach(() => setRefreshHandler(undefined))

describe('login', () => {
  it('should wait for refresh before sending login', async () => {
    const refresh = holdRefresh()
    const pending = refreshSession()
    await refresh.started

    const signingIn = login({ identifier: 'user', password: 'password', rememberMe: true })
    await Promise.resolve()
    const sent = refresh.send.mock.calls.length
    refresh.release()
    await Promise.all([pending, signingIn])

    expect(sent).toBe(1)
    expect(refresh.send).toHaveBeenCalledTimes(2)
    expect(refresh.send).toHaveBeenLastCalledWith(LOGIN_URL, expect.anything())
  })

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
