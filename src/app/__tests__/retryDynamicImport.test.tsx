import { afterEach, describe, expect, it, vi } from 'vitest'

import { retryDynamicImport } from '../retryDynamicImport'

const RELOAD_GUARD_KEY = 'betterreads:chunk-reload'

afterEach(() => {
  sessionStorage.clear()
})

function chunkError(): Error {
  return new TypeError('Failed to fetch dynamically imported module: /assets/SearchRoute-abc.js')
}

describe('retryDynamicImport', () => {
  it.each([
    { guard: undefined, reloads: 1 },
    { guard: '1', reloads: 0 },
  ])('should reload once per session with guard $guard', async ({ guard, reloads }) => {
    if (guard) sessionStorage.setItem(RELOAD_GUARD_KEY, guard)
    const load = vi.fn().mockRejectedValue(chunkError())
    const reload = vi.fn()

    await expect(retryDynamicImport(load, reload)).rejects.toThrow()

    expect(reload).toHaveBeenCalledTimes(reloads)
    expect(sessionStorage.getItem(RELOAD_GUARD_KEY)).toBe('1')
  })
})
