import { onTestFinished, vi } from 'vitest'

export function openTab(): BroadcastChannel {
  const tab = new BroadcastChannel('betterreads:session')
  tab.onmessage = vi.fn()
  onTestFinished(() => tab.close())
  return tab
}
