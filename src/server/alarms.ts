const LONGEST_DELAY_MS = 2 ** 31 - 1
const RETRY_DELAY_MS = 60_000

export function createAlarms(ring: (id: string) => Promise<void>) {
  const timers = new Map<string, NodeJS.Timeout>()
  const ringing = new Set<Promise<void>>()

  const cancel = (id: string) => {
    clearTimeout(timers.get(id))
    timers.delete(id)
  }
  const set = (id: string, time: number) => {
    cancel(id)
    const delay = Math.max(0, time - Date.now())
    timers.set(id, setTimeout(() => {
      if (delay > LONGEST_DELAY_MS) return set(id, time)
      timers.delete(id)
      const attempt = ring(id).catch((err) => {
        console.error(err)
        set(id, Date.now() + RETRY_DELAY_MS)
      }).finally(() => ringing.delete(attempt))
      ringing.add(attempt)
    }, Math.min(delay, LONGEST_DELAY_MS)))
  }

  return {
    set,
    cancel,
    async stop() {
      timers.forEach(clearTimeout)
      await Promise.all(ringing)
    },
  }
}
