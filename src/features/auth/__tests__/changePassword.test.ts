import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError, setRefreshHandler } from '@/lib/api/client'
import { problemResponse } from '@/testing/authHandlers'
import { server } from '@/testing/msw-server'
import { CURRENT_PASSWORD, NEW_PASSWORD } from '@/testing/passwords'

import { changePassword } from '../api/changePassword'

const PASSWORD_URL = 'http://localhost:8080/api/v1/auth/password'

const input = { currentPassword: CURRENT_PASSWORD, newPassword: NEW_PASSWORD }

function stubChange(respond: () => Response) {
  const refresh = vi.fn().mockResolvedValue(undefined)
  setRefreshHandler(refresh)
  const put = vi.fn(respond)
  server.use(http.put(PASSWORD_URL, put))
  return { put, refresh }
}

afterEach(() => setRefreshHandler(undefined))

describe('changePassword', () => {
  it.each([
    ['the network fails', () => HttpResponse.error(), expect.any(TypeError)],
    [
      'the session expired',
      () => problemResponse(401, 'Unauthorized'),
      expect.objectContaining({ name: ApiError.name, status: 401 }),
    ],
  ])('should send the change once when %s', async (_reason, respond, expectedError) => {
    const { put, refresh } = stubChange(respond)

    const result = changePassword(input)

    await expect(result).rejects.toEqual(expectedError)
    expect(put).toHaveBeenCalledTimes(1)
    expect(refresh).not.toHaveBeenCalled()
  })
})
