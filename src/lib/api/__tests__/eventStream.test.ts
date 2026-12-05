import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { FakeEventSource } from '@/testing/fakeEventSource'

import { openEventStream } from '../eventStream'

const MAX_RETRY_MS = 60_000

function open(onError = vi.fn()) {
  return openEventStream('/api/v1/books/key-1/events', {
    event: 'book-updated',
    schema: z.object({ key: z.string() }),
    once: true,
    onEvent: vi.fn(),
    onError,
  })
}

function latest() {
  return FakeEventSource.instances.at(-1)!
}

describe('openEventStream', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('EventSource', FakeEventSource)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should space reconnects 5, 10, 20, 40 and then 60 seconds apart', async () => {
    const onError = vi.fn()
    open(onError)

    for (const [index, delay] of [5_000, 10_000, 20_000, 40_000, 60_000, 60_000].entries()) {
      const dropped = latest()
      dropped.fail()
      dropped.fail()
      await vi.advanceTimersByTimeAsync(delay - 1)
      expect(FakeEventSource.instances).toHaveLength(index + 1)
      await vi.advanceTimersByTimeAsync(1)
      expect(FakeEventSource.instances).toHaveLength(index + 2)
      expect(dropped.closed).toBe(true)
    }
    expect(onError).not.toHaveBeenCalled()
  })

  it('should stop reconnecting once closed', async () => {
    const close = open()

    latest().fail()
    close()
    await vi.advanceTimersByTimeAsync(MAX_RETRY_MS)

    expect(FakeEventSource.instances).toHaveLength(1)
  })
})
