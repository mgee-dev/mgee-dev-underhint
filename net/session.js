import { apply, project, tick, action } from '../game/engine.js'
import { room, add, check, remove } from '../game/room.js'
import { channel, code, token, pair, exchange, validCode } from './crypto.js'
import { endpoint, piping, pause, backoff } from './pipe.js'
import { wire, initial, version } from './wire.js'
import { rate, presence, validView, recovery, lifetime } from './protocol.js'

export const hostRoom = (name, settings) => ({
  host: true,
  code: code(),
  game: room(name, settings),
  peers: {},
  expires: Date.now() + lifetime,
})
export async function joinRoom(name, roomCode) {
  check(validCode(roomCode), 'Check the 16-character code.')
  return {
    host: false,
    code: roomCode,
    name,
    nonce: token(),
    keys: await pair(),
    expires: Date.now() + 90000,
  }
}

export async function session(data, { render, save, exit, notify, io = piping }) {
  const life = new AbortController(),
    links = new Map()
  const { host, game, peers } = data
  const request = endpoint(io, await channel(data.code), life.signal)
  const alive = () => !life.signal.aborted
  const now = () => Date.now()
  let sync = token(),
    status = host ? 'Hosting' : data.peer ? 'Synchronising' : 'Connecting'
  let timer,
    dirty = false
  function persist() {
    if (alive()) save(data)
  }
  function close(reason) {
    if (!alive()) return
    life.abort()
    clearInterval(timer)
    for (const link of links.values()) link.close()
    if (reason) exit(reason)
  }
  function refresh() {
    if (alive())
      render({
        view: host ? project(game, 'host') : data.view,
        host,
        code: data.code,
        status,
        pending: !!data.pending,
        offset: data.offset || 0,
      })
  }
  function snapshot(p) {
    if (p.closed) return { closed: p.closed }
    return { view: project(game, p.id), reply: p.reply, sync: p.sync, time: now() }
  }
  function broadcast() {
    dirty = false
    persist()
    refresh()
    for (const p of Object.values(peers)) {
      if (!p.closed) links.get(p.id)?.send(snapshot(p))
    }
  }
  function retire(p, message) {
    p.closed = message
    p.retired = now()
    links.get(p.id)?.send({ closed: message })
  }
  function hostReceive(p, msg) {
    if (p.closed) return
    if (msg?.sync && typeof msg.sync === 'string' && msg.sync.length === 32) p.sync = msg.sync
    if (msg?.action) {
      const a = msg.action
      let error
      try {
        rate(p, now())
        if (a.type === 'leave') {
          if (game.phase === 'Lobby') remove(game, p.id)
          else presence(game, p.id, false, now())
          retire(p, 'You left the room.')
        } else apply(game, p.id, a)
      } catch (e) {
        error = e.message
      }
      p.reply = { id: typeof a.id === 'string' ? a.id.slice(0, 36) : '', error }
    }
    if (msg?.action) dirty = true
    else if (!p.closed) links.get(p.id)?.send(snapshot(p))
  }
  function guestReceive(p, msg) {
    if (msg?.closed) return close(msg.closed)
    if (msg?.heartbeat) return
    if (!validView(msg?.view, data.view, p.id)) return
    data.view = msg.view
    data.offset = msg.time - now()
    if (data.pending && msg.reply?.id === data.pending.id) {
      data.pending = null
      if (msg.reply.error) notify(msg.reply.error)
    }
    if (msg.sync === sync) {
      if (status !== 'Connected' && data.pending && !p.wire.active && !p.wire.next)
        links.get(p.id)?.send({ action: data.pending })
      status = 'Connected'
    }
    refresh()
  }
  async function link(p) {
    const key = await channel(p.secret)
    if (!alive() || links.has(p.id)) return
    const conn = wire(io, key, host, p.wire, {
      save: persist,
      receive: (msg) => (host ? hostReceive(p, msg) : guestReceive(p, msg)),
      contact() {
        p.last = now()
        if (host) {
          if (!p.closed && presence(game, p.id, true, now())) dirty = true
        } else data.expires = now() + recovery
      },
    })
    links.set(p.id, conn)
    if (host) conn.send(snapshot(p))
    else conn.send({ sync })
  }
  async function handshake() {
    let failures = 0
    while (alive()) {
      try {
        const hello = await request('join')
        if (!alive()) return
        check(typeof hello?.nonce === 'string' && /^[0-9a-f]{32}$/.test(hello.nonce))
        const respond = (obj) => request('join-' + hello.nonce, obj, 8000).catch(() => {})
        if (hello.v !== version) {
          respond({ error: 'Different versions. Refresh both tabs.' })
          continue
        }
        let p = Object.values(peers).find((p) => p.nonce === hello.nonce)
        if (!p) {
          try {
            check(Object.keys(peers).length < 32, 'Please retry in a minute.')
            const keys = await pair()
            const secret = await exchange(keys.priv, hello.pub, data.code, hello.nonce)
            if (!alive()) return
            const id = token()
            add(game, id, hello.name)
            presence(game, id, false, now())
            p = peers[id] = {
              id,
              secret,
              nonce: hello.nonce,
              pub: keys.pub,
              last: now(),
              wire: initial(),
            }
            broadcast()
            await link(p)
          } catch (e) {
            respond({ error: e.name === 'Error' ? e.message : 'Invalid join request.' })
            continue
          }
        }
        respond(p.closed ? { error: p.closed } : { id: p.id, pub: p.pub, v: version })
        failures = 0
      } catch {
        if (alive()) await pause(backoff(failures++))
      }
    }
  }
  async function knock() {
    let failures = 0
    while (alive() && !data.peer) {
      const attempt = new AbortController()
      try {
        const [reply] = await Promise.all([
          request('join-' + data.nonce, null, 14000, attempt.signal),
          request(
            'join',
            { v: version, nonce: data.nonce, name: data.name, pub: data.keys.pub },
            10000,
            attempt.signal,
          ),
        ])
        if (!alive()) return
        if (reply.error) return close(String(reply.error))
        check(reply.v === version && /^[0-9a-f]{32}$/.test(reply.id))
        const secret = await exchange(data.keys.priv, reply.pub, data.code, data.nonce)
        data.peer = { id: reply.id, last: now(), wire: initial(), secret }
        delete data.keys
        persist()
        await link(data.peer)
      } catch {
        attempt.abort()
        if (alive()) await pause(backoff(failures++))
      }
    }
  }
  function pulse() {
    if (now() >= data.expires)
      return close(
        data.peer || host
          ? 'Session expired.'
          : 'No reply. Check your code and the host’s connection.',
      )
    if (!host) {
      if (data.peer && now() - data.peer.last > 30000 && status === 'Connected') {
        status = 'Reconnecting'
        sync = token()
        links.get(data.peer.id)?.send({ sync })
        refresh()
      }
      return
    }
    for (const p of Object.values(peers)) {
      const conn = links.get(p.id)
      if (p.closed) {
        if (now() - p.retired > 60000) {
          conn?.close()
          links.delete(p.id)
          delete peers[p.id]
          persist()
        }
        continue
      }
      const idle = now() - p.last
      if (idle > 30000 && presence(game, p.id, false, now())) dirty = true
      if (idle > recovery) {
        retire(p, 'Connection expired.')
        if (game.phase === 'Lobby') remove(game, p.id)
        dirty = true
      } else if (idle > 12000 && conn?.idle()) conn.send({ heartbeat: true })
    }
    if (tick(game) || dirty) broadcast()
  }
  function command(type, value) {
    check(alive())
    if (host) {
      try {
        apply(game, 'host', action(game, type, value))
      } finally {
        for (const p of Object.values(peers)) {
          if (!p.closed && !game.players.some((x) => x.id === p.id))
            retire(p, 'Removed from the room.')
        }
        broadcast()
      }
    } else {
      check(status === 'Connected' && !data.pending, 'Waiting for the host.')
      data.pending = action(data.view, type, value)
      links.get(data.peer.id).send({ action: data.pending })
      refresh()
    }
  }
  persist()
  refresh()
  timer = setInterval(pulse, 250)
  if (host) {
    for (const p of Object.values(peers)) if (!p.closed) await link(p)
    handshake()
  } else if (data.peer) await link(data.peer)
  else knock()
  return {
    command,
    close,
    leave() {
      if (host) for (const p of Object.values(peers)) retire(p, 'The host closed the room.')
      else if (status === 'Connected' && !data.pending) command('leave')
      setTimeout(() => close(), 2500)
    },
  }
}
