import { beforeEach, describe, expect, it, vi } from 'vitest'

import { FakeEventSource } from '@/testing/fakeEventSource'

import { subscribeToBook } from '../api/subscribeToBook'

describe('subscribeToBook', () => {
  beforeEach(() => {
    vi.stubGlobal('EventSource', FakeEventSource)
  })

  it('should close the stream when the returned unsubscribe is called', () => {
    const stop = subscribeToBook('key-1', { onUpdate: vi.fn() })
    const source = FakeEventSource.instances[0]!

    stop()

    expect(source.closed).toBe(true)
  })
})
