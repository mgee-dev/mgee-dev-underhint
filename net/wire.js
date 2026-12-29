import { endpoint, pause, backoff } from './pipe.js'
export const version = 4
export const initial = () => ({ sent: 0, received: 0, active: null, next: null })

// Stop-and-wait with one active frame and one bounded pending slot.
// Downstream snapshots supersede. Upstream sync tags travel with queued actions.
// Each ack is bound to the sequence, channel, direction and a random frame ID.
export function wire(io, key, host, state, { receive, save, contact }) {
  const life = new AbortController()
  const request = endpoint(io, key, life.signal)
  const tx = host ? 'down' : 'up',
    rx = host ? 'up' : 'down'
  let draining, attempt
  const alive = () => !life.signal.aborted
  async function listen() {
    let failures = 0
    while (alive()) {
      try {
        const f = await request(rx)
        if (!alive()) return
        if (
          f?.v !== version ||
          typeof f.id !== 'string' ||
          f.id.length !== 36 ||
          !Number.isSafeInteger(f.n) ||
          f.n < 1 ||
          f.n > state.received + 1 ||
          f.n < state.received
        )
          throw Error()
        if (f.n === state.received + 1) {
          state.received = f.n
          receive(f.body)
          contact()
          save()
        }
        // Receiving a terminal notice can synchronously tear down the session.
        // Let only its authenticated receipt outlive that teardown.
        const ack = alive() ? request : endpoint(io, key, AbortSignal.timeout(2500))
        ack(rx + '-ack', { n: f.n, id: f.id, v: version }, 5000).catch(() => {})
        failures = 0
      } catch {
        if (alive()) await pause(backoff(failures++))
      }
    }
  }
  async function drain() {
    let failures = 0
    while (alive() && (state.active || state.next)) {
      if (!state.active) {
        state.active = { n: ++state.sent, id: crypto.randomUUID(), v: version, body: state.next }
        state.next = null
        save()
      }
      const f = state.active
      attempt = new AbortController()
      try {
        const [ack] = await Promise.all([
          request(tx + '-ack', null, 13000, attempt.signal),
          request(tx, f, 11000, attempt.signal),
        ])
        if (!alive()) break
        if (ack?.v !== version || ack.n !== f.n || ack.id !== f.id) throw Error()
        state.active = null
        contact()
        save()
        failures = 0
      } catch {
        attempt.abort()
        if (alive()) await pause(backoff(failures++))
      }
    }
    draining = null
  }
  function send(body) {
    if (!alive()) return
    if (!host && state.next?.action && body.action && state.next.action.id !== body.action.id)
      throw Error('Waiting for the host.')
    state.next = host ? body : { ...state.next, ...body }
    save()
    draining ??= drain()
  }
  listen()
  if (state.active || state.next) draining = drain()
  return {
    send,
    async finish(body) {
      // A guest may be leaving while a gameplay action is still queued.
      if (!host && state.next?.action) await draining
      send(body)
      await draining
    },
    // A new authenticated sync can arrive after a reload stranded a receipt.
    // Restart only the attempt, retaining its frame number, ID and backoff.
    retry: () => attempt?.abort(),
    idle: () => !state.active && !state.next,
    close: () => life.abort(),
  }
}
