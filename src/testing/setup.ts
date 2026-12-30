import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, vi } from 'vitest'

import { FakeEventSource } from './fakeEventSource'
import { server } from './msw-server'
import { sessionLocks } from './sessionLocks'

beforeAll(() => {
  Object.defineProperty(navigator, 'locks', { configurable: true, value: sessionLocks() })
  server.listen({ onUnhandledRequest: 'error' })
})

afterEach(() => {
  cleanup()
  server.resetHandlers()
  vi.unstubAllGlobals()
  FakeEventSource.instances = []
})

afterAll(() => {
  server.close()
})
