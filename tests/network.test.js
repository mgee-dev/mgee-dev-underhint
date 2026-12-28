import test from 'node:test'
import assert from 'node:assert/strict'
import { channel, pair, exchange, code, token, validCode } from '../net/crypto.js'
import { wire, initial, version } from '../net/wire.js'
import { pause } from '../net/pipe.js'
import { hostRoom, joinRoom, session } from '../net/session.js'
import { validView } from '../net/protocol.js'

// Match one reader to one writer. Faults target exact lanes and resolve
// without relying on host-network timeouts.
function memory() {
  const queue = new Map(),
    fail = new Set()
  const io = (path, body, signal) =>
    new Promise((resolve, reject) => {
      if (signal.aborted) return reject(Error())
      const pending = queue.get(path) || []
      queue.set(path, pending)
      const other = pending.find((p) => !!p.body !== !!body)
      if (!other) {
        const item = { body, resolve, reject }
        pending.push(item)
        signal.addEventListener(
          'abort',
          () => {
            const i = pending.indexOf(item)
            if (i >= 0) pending.splice(i, 1)
            reject(Error())
          },
          { once: true },
        )
        return
      }
      pending.splice(pending.indexOf(other), 1)
      if (fail.delete(path)) {
        other.reject(Error())
        reject(Error())
        return
      }
      other.resolve(body)
      resolve(other.body)
    })
  return { io, fail }
}
async function until(f) {
  for (let i = 0; i < 500; i++) {
    if (f()) return
    await pause(10)
  }
  assert.fail('Timed out waiting for state')
}
const callbacks = (receive) => ({ save() {}, contact() {}, receive })
test('ECDH isolation, authenticated paths, tampering and code format', async () => {
  const a = await pair(),
    b = await pair(),
    c = await pair(),
    room = code(),
    nonce = token()
  assert.ok(validCode(room) && !validCode('foo'))
  const x = await channel(await exchange(a.priv, b.pub, room, nonce))
  const y = await channel(await exchange(b.priv, a.pub, room, nonce))
  const z = await channel(await exchange(c.priv, a.pub, room, nonce))
  const frame = await x.seal('up', { n: 1 })
  assert.equal((await y.open('up', frame)).n, 1)
  await assert.rejects(z.open('up', frame))
  await assert.rejects(y.open('down', frame))
  frame[19] ^= 8
  await assert.rejects(y.open('up', frame))
})
test('dropped frame and receipt, bounded superseding snapshots, exact-once delivery', async () => {
  const { io, fail } = memory(),
    key = await channel(token()),
    seen = []
  fail.add(key.prefix + 'down')
  fail.add(key.prefix + 'down-ack')
  const a = wire(
    io,
    key,
    true,
    initial(),
    callbacks(() => {}),
  )
  const b = wire(
    io,
    key,
    false,
    initial(),
    callbacks((v) => seen.push(v)),
  )
  try {
    for (let n = 1; n <= 100; n++) a.send({ n })
    await until(() => a.idle())
    assert.deepEqual(seen, [{ n: 1 }, { n: 100 }])
  } finally {
    a.close()
    b.close()
  }
})
test('reject wrong version and future sequence, resume active frame after refresh', async () => {
  const { io } = memory(),
    key = await channel(token()),
    seen = []
  const b = wire(
    io,
    key,
    false,
    initial(),
    callbacks((v) => seen.push(v)),
  )
  for (const [v, n] of [
    [version + 1, 1],
    [version, 2],
  ]) {
    const frame = await key.seal('down', { n, v, id: crypto.randomUUID(), body: 'invalid' })
    await io(key.prefix + 'down', frame, AbortSignal.timeout(3000))
  }
  const state = initial(),
    a = wire(
      io,
      key,
      true,
      state,
      callbacks(() => {}),
    )
  a.send({ text: 'committed' })
  a.close()
  const restored = wire(
    io,
    key,
    true,
    structuredClone(state),
    callbacks(() => {}),
  )
  try {
    await until(() => restored.idle())
    assert.deepEqual(seen, [{ text: 'committed' }])
  } finally {
    restored.close()
    b.close()
  }
})
test('concurrent joins, guest loss, other guest progresses, reconnect, stale views and expiry', async () => {
  const { io } = memory(),
    h = hostRoom('host'),
    views = [],
    clients = [],
    records = [],
    reasons = []
  const connect = async (i, data) =>
    (clients[i] = await session(data, {
      io,
      render: (v) => (views[i] = v),
      save: (d) => (records[i] = structuredClone(d)),
      notify() {},
      exit: (msg) => (reasons[i] = msg),
    }))
  try {
    await connect(0, h)
    await Promise.all([1, 2, 3].map(async (i) => connect(i, await joinRoom('guest' + i, h.code))))
    await until(
      () =>
        views.length === 4 &&
        views.every((v) => v.view?.players.length === 4 && v.view.players.every((p) => p.online)),
    )
    const id = views[1].view.id
    await until(() => Object.values(h.peers).every((p) => !p.wire.active && !p.wire.next))
    clients[1].close()
    h.peers[id].last = Date.now() - 40000
    await until(() => !h.game.players.find((p) => p.id === id).online)
    clients[2].command('ready', true)
    await until(() => views[3].view.players.some((p) => p.name === 'guest2' && p.ready))
    await connect(1, records[1])
    await until(
      () =>
        views[1].status === 'Connected' && views[1].view.players.find((p) => p.id === id).online,
    )
    assert.ok(!validView({ ...views[1].view, rev: 0 }, views[1].view, id))
    clients[0].command('kick', id)
    await until(() => reasons[1])
    h.expires = Date.now() - 1
    await until(() => reasons[0])
  } finally {
    for (const c of clients) c?.close()
  }
})
