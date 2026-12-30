const SESSION_LOCK = 'betterreads:session'

export function withSessionLock(request: () => Promise<void>): Promise<void> {
  return navigator.locks.request(SESSION_LOCK, request)
}
