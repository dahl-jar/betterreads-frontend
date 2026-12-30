const channel = new BroadcastChannel('betterreads:session')

export function notifySessionChanged(): void {
  channel.postMessage(null)
}

export function subscribeToSessionChanges(listener: () => void): () => void {
  channel.addEventListener('message', listener)
  return () => channel.removeEventListener('message', listener)
}
