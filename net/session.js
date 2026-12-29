import { packView, unpackView, upgradeRoom } from './content.js'
import { setLength } from '../game/party.js'
import { apply, project, tick, action } from '../game/engine.js'
import { room, add, check, remove } from '../game/room.js'
import { channel, code, token, pair, exchange, parseCode, validCode } from './crypto.js'
import { endpoint, piping, pause, backoff } from './pipe.js'
import { wire, initial, version } from './wire.js'
import { rate, presence, validView, recovery, lifetime } from './protocol.js'

export function hostRoom(name, settings, length = 0) {
  const game = room(name, settings)
  setLength(game, length)
  return {
    host: true,
    code: code(),
    game,
    peers: {},
    expires: Date.now() + lifetime,
  }
}
export async function joinRoom(name, input) {
  const roomCode = parseCode(input)
  check(validCode(roomCode), 'Enter a 12-character code or all 16 characters for an older room.')
  return {
    host: false,
    code: roomCode,
    name,
    nonce: token(),
    keys: await pair(),
    expires: Date.now() + 90000,
  }
}

export async function session(data, { render, save, exit, notify, io = piping, now = Date.now }) {
  const life = new AbortController(),
    links = new Map()
  const { host, game, peers } = data
  if (host) upgradeRoom(game)
  else if (data.view) data.view = unpackView(data.view)
  const request = endpoint(io, await channel(data.code), life.signal)
  const alive = () => !life.signal.aborted
  let leaving = false
  let sync = token(),
    status = host ? 'Hosting' : data.peer ? 'Synchronising' : 'Connecting'
  let timer,
    dirty = false
  function persist() {
    if (alive() && !leaving) save(data)
  }
  function close(reason) {
    if (!alive()) return
    life.abort()
    clearInterval(timer)
    for (const link of links.values()) link.close()
    if (reason) exit(data.pending ? reason + ' Your last action could not be confirmed.' : reason)
  }
  function refresh() {
    if (alive() && !leaving)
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
    return { view: packView(project(game, p.id)), reply: p.reply, sync: p.sync, time: now() }
  }
  function broadcast() {
    dirty = false
    // Keep the round roster intact through scoring, even after channels are purged.
    if (game.phase === 'Lobby') {
      for (const { id } of game.players)
        if (id !== 'host' && (!peers[id] || peers[id].closed)) remove(game, id)
    }
    persist()
    refresh()
    for (const p of Object.values(peers)) {
      if (!p.closed) links.get(p.id)?.send(snapshot(p))
    }
  }
  function retire(p, message) {
    p.closed = message
    p.retired = now()
    presence(game, p.id, false, now())
    if (game.phase === 'Lobby' && game.players.some((player) => player.id === p.id))
      remove(game, p.id)
    dirty = true
    links.get(p.id)?.send({ closed: message })
  }
  function expired(p) {
    return now() >= (p.joinBy ?? p.last + recovery)
  }
  function hostReceive(p, msg) {
    if (p.closed || leaving) return
    if (expired(p)) return retire(p, 'Connection expired.')
    if (typeof msg?.sync === 'string' && msg.sync.length === 32) {
      if (p.sync && p.sync !== msg.sync) links.get(p.id)?.retry()
      p.sync = msg.sync
      delete p.joinBy
    }
    const a = msg?.action
    if (a?.type === 'leave') return retire(p, 'You left the room.')
    if (p.joinBy) return
    if (presence(game, p.id, true, now())) dirty = true
    // Replay the cached private decision without broadcasting or applying twice.
    if (a && (!p.reply || p.reply.id !== a.id)) {
      let error
      try {
        rate(p, now())
        apply(game, p.id, a, now())
      } catch (e) {
        error = e.message
      }
      p.reply = { id: typeof a.id === 'string' ? a.id.slice(0, 36) : '', error }
      dirty = true
    } else links.get(p.id)?.send(snapshot(p))
  }
  function synchronise(p, conn) {
    // Active frames already retry in order. Reconstitute a missing or queued
    // action from its application checkpoint, even if the sync receipt is late.
    const pending = data.pending
    const retry = pending && p.wire.active?.body.action?.id !== pending.id
    conn.send(retry ? { sync, action: pending } : { sync })
  }
  function guestReceive(p, msg) {
    if (msg?.closed) return close(msg.closed)
    if (msg?.heartbeat) return
    const view = unpackView(msg?.view)
    if (!validView(view, data.view, p.id)) return
    data.view = view
    data.offset = msg.time - now()
    if (data.pending && msg.reply?.id === data.pending.id) {
      data.pending = null
      delete data.pendingAt
      if (msg.reply.error) notify(msg.reply.error)
    }
    if (msg.sync === sync) {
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
        if (host && !p.closed && expired(p)) return retire(p, 'Connection expired.')
        p.last = now()
        if (host) {
          if (!p.closed && !p.joinBy && presence(game, p.id, true, now())) dirty = true
        } else if (status === 'Connected' && !data.pending) data.expires = now() + recovery
      },
    })
    links.set(p.id, conn)
    if (host && expired(p)) retire(p, 'Connection expired.')
    else if (host) conn.send(snapshot(p))
    else synchronise(p, conn)
  }
  async function handshake() {
    let failures = 0
    while (alive() && !leaving) {
      try {
        const hello = await request('join')
        if (!alive() || leaving) return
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
            if (!alive() || leaving) return
            const id = token()
            add(game, id, hello.name)
            presence(game, id, false, now())
            p = peers[id] = {
              id,
              secret,
              nonce: hello.nonce,
              pub: keys.pub,
              last: now(),
              joinBy: now() + 90000,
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
    while (alive() && !leaving && !data.peer) {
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
        if (!alive() || leaving) return
        if (reply.error) return close(String(reply.error))
        check(reply.v === version && /^[0-9a-f]{32}$/.test(reply.id))
        const secret = await exchange(data.keys.priv, reply.pub, data.code, data.nonce)
        if (!alive() || leaving) return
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
      if (
        data.peer &&
        status === 'Connected' &&
        (now() - data.peer.last > 30000 || now() - data.pendingAt > 30000)
      ) {
        status = 'Reconnecting'
        sync = token()
        synchronise(data.peer, links.get(data.peer.id))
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
      if (expired(p)) retire(p, 'Connection expired.')
      else if (!p.joinBy && idle > 12000 && conn?.idle()) conn.send({ heartbeat: true })
    }
    if (tick(game, now()) || dirty) broadcast()
  }
  function command(type, value) {
    check(alive() && !leaving)
    if (host) {
      try {
        apply(game, 'host', action(game, type, value), now())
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
      data.pendingAt = now()
      links.get(data.peer.id).send({ action: data.pending })
      refresh()
    }
  }
  if (data.pending) data.pendingAt ??= now()
  persist()
  refresh()
  timer = setInterval(pulse, 250)
  if (host) {
    for (const p of Object.values(peers)) if (!p.closed) await link(p)
    if (
      game.phase === 'Lobby' &&
      game.players.some((p) => p.id !== 'host' && (!peers[p.id] || peers[p.id].closed))
    )
      broadcast()
    handshake()
  } else if (data.peer) await link(data.peer)
  else knock()
  return {
    command,
    close,
    async leave() {
      if (!alive() || leaving) return
      leaving = true
      clearInterval(timer)
      let timeout
      try {
        const deliveries = []
        if (host) {
          for (const [id, conn] of links)
            if (!peers[id].closed)
              deliveries.push(conn.finish({ closed: 'The host closed the room.' }))
        } else if (data.peer) {
          deliveries.push(
            links
              .get(data.peer.id)
              ?.finish({ action: action(data.view ?? { stage: 0, rev: 0 }, 'leave') }),
          )
        }
        await Promise.race([
          Promise.allSettled(deliveries),
          new Promise((resolve) => {
            timeout = setTimeout(resolve, 2500)
          }),
        ])
      } finally {
        clearTimeout(timeout)
        close()
      }
    },
  }
}
