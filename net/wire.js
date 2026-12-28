import { endpoint, pause, backoff } from './pipe.js'
export const version = 1
export const initial = () => ({ sent: 0, received: 0, active: null, next: null })

// Stop-and-wait in each direction. One durable frame and one superseding snapshot.
// Each ack is bound to the sequence, channel, direction and a random frame ID.
export function wire(io, key, host, state, { receive, save, contact }) {
  const life = new AbortController()
  const request = endpoint(io, key, life.signal)
  const tx = host ? 'down' : 'up',
    rx = host ? 'up' : 'down'
  let running = false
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
        request(rx + '-ack', { n: f.n, id: f.id, v: version }, 5000).catch(() => {})
        failures = 0
      } catch {
        if (alive()) await pause(backoff(failures++))
      }
    }
  }
  async function drain() {
    if (running) return
    running = true
    let failures = 0
    while (alive() && (state.active || state.next)) {
      if (!state.active) {
        state.active = { n: ++state.sent, id: crypto.randomUUID(), v: version, body: state.next }
        state.next = null
        save()
      }
      const f = state.active,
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
    running = false
  }
  listen()
  drain()
  return {
    send(body) {
      if (alive()) {
        state.next = body
        save()
        drain()
      }
    },
    idle: () => !state.active && !state.next,
    close: () => life.abort(),
  }
}
