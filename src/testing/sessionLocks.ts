export function sessionLocks() {
  const queues = new Map<string, Promise<void>>()
  return {
    request(name: string, request: () => Promise<void>) {
      const previous = queues.get(name) ?? Promise.resolve()
      const result = previous.then(request)
      queues.set(
        name,
        result.catch(() => undefined),
      )
      return result
    },
  }
}
