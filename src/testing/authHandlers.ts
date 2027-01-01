import { http, HttpResponse } from 'msw'

import auth from './mocks/auth.json'
import { server } from './msw-server'

const AUTH_BASE = 'http://localhost:8080/api/v1/auth'
export const PROFILE_URL = `${AUTH_BASE}/profile`
export const SESSION_REPLY = { userId: 1 }

export function stubSignedIn(): void {
  server.use(
    http.get(PROFILE_URL, () => HttpResponse.json(auth)),
    http.post(`${AUTH_BASE}/refresh`, () => HttpResponse.json(SESSION_REPLY)),
  )
}

export function stubSignedOut(): void {
  server.use(
    http.get(PROFILE_URL, () => new HttpResponse(null, { status: 401 })),
    http.post(`${AUTH_BASE}/refresh`, () => new HttpResponse(null, { status: 401 })),
  )
}

export function stubLogin(): void {
  server.use(
    http.post(`${AUTH_BASE}/login`, () => {
      stubSignedIn()
      return HttpResponse.json(SESSION_REPLY)
    }),
  )
}
