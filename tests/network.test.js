import { action, apply } from '../game/engine.js'
import { defaults } from '../game/room.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { channel, pair, exchange, code, token, parseCode, validCode } from '../net/crypto.js'
import { wire, initial, version } from '../net/wire.js'
import { pause, endpoint } from '../net/pipe.js'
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
test('room codes use 12 unambiguous symbols and accept complete legacy invitations', async () => {
  for (let i = 0; i < 64; i++) {
    const room = hostRoom('Host').code
    assert.match(room, /^[A-HJ-NP-Z2-9]{12}$/)
    assert.ok(validCode(room))
  }
  const short = 'ABCD2345WXYZ'
  assert.equal(parseCode(' abcd 2345-wxyz '), short)
  assert.equal((await joinRoom('Guest', 'abcd-2345-wxyz')).code, short)
  assert.equal((await joinRoom('Guest', 'abcd 2345 wxyz 6789')).code, short + '6789')
  for (const bad of [
    null,
    123456789123,
    '',
    'A'.repeat(11),
    short + 'A',
    short + 'AB',
    short + 'ABC',
    short + 'ABCDE',
    'ABCD2345WXß',
    'ABCD2345-WXY!',
  ]) {
    await assert.rejects(joinRoom('Guest', bad), /12-character/)
  }
  for (const ch of 'IO01') {
    assert.ok(!validCode(short.slice(1) + ch))
    assert.ok(!validCode(short + 'ABC' + ch))
  }
})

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

test('a sync request cannot replace an action queued behind an unreceipted frame', async () => {
  const { io } = memory(),
    key = await channel(token()),
    seen = []
  const guest = wire(
    io,
    key,
    false,
    initial(),
    callbacks(() => {}),
  )
  const action = { id: crypto.randomUUID(), type: 'clue', value: 'Winter' }
  guest.send({ sync: 'first' })
  guest.send({ action })
  guest.send({ sync: 'second' })
  const host = wire(
    io,
    key,
    true,
    initial(),
    callbacks((v) => seen.push(v)),
  )
  try {
    await until(() => guest.idle())
    assert.deepEqual(
      seen.filter((v) => v.action).map((v) => v.action),
      [action],
    )
    assert.equal(seen.at(-1).sync, 'second')
  } finally {
    guest.close()
    host.close()
  }
})

// Hold selected encrypted POSTs before pairing. Reloading cancels outstanding
// requests. The virtual clock advances host deadlines without long sleeps.
async function table(t) {
  const relay = memory(),
    held = new Map()
  const clients = [],
    records = [],
    views = [],
    exits = [],
    notices = []
  let time = Date.now()
  const now = () => time
  const io = async (path, body, signal) => {
    if (body && held.has(path)) {
      const gate = held.get(path)
      await Promise.race([
        gate.done,
        new Promise((_, reject) => {
          if (signal.aborted) reject(Error())
          else signal.addEventListener('abort', () => reject(Error()), { once: true })
        }),
      ])
    }
    return relay.io(path, body, signal)
  }
  function hold(path) {
    const gate = Promise.withResolvers()
    held.set(path, { done: gate.promise })
    return () => {
      held.delete(path)
      gate.resolve()
    }
  }
  async function connect(i, d) {
    records[i] = d
    clients[i] = await session(d, {
      io,
      now,
      save: (s) => (records[i] = structuredClone(s)),
      render: (v) => (views[i] = v),
      exit: (reason) => (exits[i] = reason),
      notify: (msg) => notices.push(msg),
    })
  }
  t.after(() => clients.forEach((c) => c.close()))
  const h = hostRoom('Host', { ...defaults, mode: 'Typed', system: 'Simultaneous', clueTime: 0 })
  await connect(0, h)
  await Promise.all([1, 2].map(async (i) => connect(i, await joinRoom('Guest ' + i, h.code))))
  await until(() =>
    [1, 2].every((i) => views[i]?.status === 'Connected' && views[i].view.players.length === 3),
  )
  const [id, other] = [1, 2].map((i) => views[i].view.id)
  const prefix = (await channel(h.peers[id].secret)).prefix
  const settled = () =>
    until(() =>
      [1, 2].every((i) => {
        const guest = records[i].peer.wire,
          host = records[0].peers[views[i].view.id].wire
        return (
          !guest.active &&
          !guest.next &&
          !host.active &&
          !host.next &&
          !views[i].pending &&
          views[i].view.rev === records[0].game.rev
        )
      }),
    )
  await settled()
  const play = (seat, type, value) => apply(h.game, seat, action(h.game, type, value), now())
  async function setup(phase) {
    play(id, 'ready', true)
    play(other, 'ready', true)
    play('host', 'start')
    h.game.spies = [id] // deterministic imposter, before any role projection
    play(other, 'confirm')
    if (phase !== 'Role') {
      play(id, 'confirm')
      play('host', 'confirm')
      for (let i = 0; i < 2; i++)
        for (const seat of h.game.order) play(seat, 'clue', 'Fixture')
      play('host', 'end')
      play(other, 'vote', id)
      if (phase === 'Final guess') play(id, 'vote', other)
      clients[0].command('vote', id)
    } else clients[0].command('confirm')
    await until(() => views[1].view.phase === phase)
    await settled()
  }
  async function reload(...indices) {
    for (const i of indices) clients[i].close()
    for (const i of indices) await connect(i, structuredClone(records[i]))
  }
  return {
    io,
    h,
    clients,
    records,
    views,
    exits,
    notices,
    id,
    other,
    prefix,
    relay,
    hold,
    setup,
    reload,
    advance: (ms) => (time += ms),
    settled,
  }
}

test('clue queued behind a lost confirmation receipt survives guest refresh', async (t) => {
  const { h, clients, records, views, id, prefix, hold, setup, reload } = await table(t)
  await setup('Role')
  const release = hold(prefix + 'up-ack')
  clients[1].command('confirm')
  await until(() => views[1].view.phase === 'Clues' && !views[1].pending)
  clients[1].command('clue', 'Winter')
  const original = records[1].pending.id
  assert.equal(records[1].peer.wire.next.action.id, original)
  await reload(1)
  release()
  await until(() => views[1].status === 'Connected' && !views[1].pending)
  assert.deepEqual(h.game.clues[0], [{ id, text: 'Winter' }])
  assert.equal(h.peers[id].reply.id, original)
})

test('vote committed before dropped receipt and lost snapshot survives both reloads', async (t) => {
  const { clients, records, views, id, other, prefix, hold, relay, setup, reload } = await table(t)
  await setup('Voting')
  const release = hold(prefix + 'down')
  relay.fail.add(prefix + 'up-ack')
  clients[1].command('vote', other)
  const original = records[1].pending.id
  await until(() => !relay.fail.has(prefix + 'up-ack') && records[0].game.phase === 'Final guess')
  await reload(0, 1)
  release()
  await until(() => views[1].status === 'Connected' && !views[1].pending)
  assert.equal(views[1].view.phase, 'Final guess')
  assert.equal(records[0].game.votes[id], other)
  assert.deepEqual(
    records[0].game.seen[id].filter((x) => x === original),
    [original],
  )
  assert.equal(records[0].peers[id].reply.error, undefined)
})

test('unresolved final guess restored without a wire entry settles before sync receipt', async (t) => {
  const { h, clients, records, views, id, prefix, hold, setup, reload } = await table(t)
  await setup('Final guess')
  const unblock = hold(prefix + 'up')
  clients[1].command('guess', h.game.entry.word)
  const original = records[1].pending.id
  clients[1].close()
  // A legacy checkpoint after sync had superseded the only queued command.
  const wireState = records[1].peer.wire
  wireState.active = null
  wireState.sent--
  unblock()
  const release = hold(prefix + 'up-ack')
  await reload(1)
  await until(() => views[1].status === 'Connected' && !views[1].pending)
  assert.equal(h.peers[id].reply.id, original)
  assert.equal(h.game.phase, 'Results')
  assert.equal(h.game.players.find((p) => p.id === id).steals, 1)
  assert.ok(records[1].peer.wire.active)
  release()
  await until(() => !records[1].peer.wire.active)
  assert.ok(h.game.players.every((p) => p.rounds === 1))
})

test('late vote is explicitly rejected after interruption and host deadline', async (t) => {
  const { clients, views, notices, prefix, hold, setup, advance, other } = await table(t)
  await setup('Voting')
  const release = hold(prefix + 'up')
  clients[1].command('vote', other)
  advance(46000)
  await until(() => views[0].view.phase === 'Final guess')
  release()
  await until(() => !views[1].pending)
  assert.match(notices.join(' '), /game moved on/i)
})

test('explicit guest leave frees a seat and host closure reaches remaining guest', async (t) => {
  const { clients, h, exits, id } = await table(t)
  await clients[1].leave()
  assert.ok(!h.game.players.some((p) => p.id === id))
  await clients[0].leave()
  assert.match(exits[2], /host closed/i)
  assert.throws(() => clients[0].command('start'))
})

test('abandoned handshake expires without occupying a full recovery window', async (t) => {
  const { io, h, hold, advance } = await table(t)
  const abandoned = await joinRoom('Abandoned', h.code)
  const channelKey = await channel(h.code)
  hold(channelKey.prefix + 'join-' + abandoned.nonce)
  // Use the same relay via a real guest while its bootstrap reply is blocked.
  const guest = await session(abandoned, { io, render() {}, save() {}, exit() {}, notify() {} })
  t.after(() => guest.close())
  await until(() => h.game.players.length === 4)
  guest.close()
  advance(91000)
  await until(() => h.game.players.length === 3)
})

test('offline seat cannot stall unlimited clues, voting, scoring or the next lobby', async (t) => {
  const { h, clients, views, id, other, setup, advance, settled } = await table(t)
  await setup('Role')
  clients[1].command('confirm')
  await until(() => views[2].view.phase === 'Clues')
  await settled()
  clients[1].close()
  const seat = h.game.players.find((p) => p.id === id)
  h.peers[id].last -= 31000
  await until(() => !seat.online)
  clients[0].command('clue', 'Sample A')
  clients[2].command('clue', 'Sample B')
  await until(() => h.game.clues[0].length === 2)
  seat.offlineSince -= 30001
  await until(() => views[2].view.pass === 2 && !views[2].pending)
  clients[0].command('clue', 'Second A')
  clients[2].command('clue', 'Second B')
  await until(() => views[2].view.phase === 'Discussion')
  for (const pass of h.game.clues) assert.equal(pass.find((c) => c.id === id).text, 'Skipped')
  h.peers[id].last -= 600000
  await until(() => h.peers[id].closed)
  h.peers[id].retired -= 60001
  await until(() => !h.peers[id])
  clients[0].command('end')
  await until(() => views[2].view.phase === 'Voting')
  clients[2].command('vote', 'host')
  clients[0].command('vote', other)
  await until(() => Object.keys(h.game.votes).length === 2)
  advance(45001)
  await until(() => views[2].view.phase === 'Results')
  assert.ok(h.game.players.every((p) => p.rounds === 1))
  clients[0].command('rematch')
  await until(() => views[2].view.phase === 'Lobby')
  assert.deepEqual(h.game.players.map((p) => p.id).sort(), ['host', other].sort())
})

test('mid-round explicit departure preserves results but frees the next lobby', async (t) => {
  const { h, clients, views, id, setup } = await table(t)
  await setup('Final guess')
  await clients[2].leave()
  assert.equal(h.game.players.length, 3)
  clients[1].command('guess', h.game.entry.word)
  await until(() => views[0].view.phase === 'Results')
  clients[0].command('rematch')
  assert.deepEqual(h.game.players.map((p) => p.id).sort(), ['host', id].sort())
})

test('host departure has a shared timeout even if one guest cannot receive it', async (t) => {
  const { clients, exits } = await table(t)
  clients[1].close()
  const start = Date.now()
  await clients[0].leave()
  assert.ok(Date.now() - start < 3500)
  assert.match(exits[2], /host closed/i)
  assert.throws(() => clients[0].command('start'))
})

test('guest can leave with a pending action and never resurrects its lobby seat', async (t) => {
  const { h, clients, records, id, hold, prefix } = await table(t)
  const release = hold(prefix + 'up')
  clients[1].command('ready', true)
  assert.ok(records[1].pending)
  const exiting = clients[1].leave()
  release()
  await exiting
  assert.ok(!h.game.players.some((p) => p.id === id))
  assert.throws(() => clients[1].command('ready', false))
})

test('one-way loss cannot extend an unresolved action forever', async (t) => {
  const { clients, views, exits, advance, prefix, hold } = await table(t)
  hold(prefix + 'up')
  clients[1].command('ready', true)
  advance(31000)
  await until(() => views[1].status === 'Reconnecting')
  advance(600000)
  await until(() => exits[1])
  assert.match(exits[1], /could not be confirmed/)
})

test('incompatible client gets an explicit rejection before seat allocation', async (t) => {
  const {io,h}=await table(t)
  const key=await channel(h.code)
  const life=new AbortController()
  t.after(()=>life.abort())
  const request=endpoint(io,key,life.signal)
  const nonce=token()
  const [reply]=await Promise.all([
    request('join-'+nonce,null,2000),
    request('join',{v:1,nonce,name:'Older'},2000),
  ])
  assert.match(reply.error,/Different versions/)
  assert.equal(h.game.players.length,3)
})

test('a lost party ballot receipt survives dual recovery and cannot vote twice',async t=>{
 const {clients,records,views,id,prefix,hold,relay,settled,reload}=await table(t)
 clients[0].command('selectMode',{method:'Democratic'})
 await until(()=>views[1].view.phase==='Mode vote')
 await settled()
 const release=hold(prefix+'down')
 relay.fail.add(prefix+'up-ack')
 clients[1].command('modeVote','Odd Question')
 const original=records[1].pending.id
 await until(()=>!relay.fail.has(prefix+'up-ack') && records[0].game.poll.ballots[id])
 await reload(0,1)
 release()
 await until(()=>views[1].status==='Connected' && !views[1].pending)
 assert.equal(views[1].view.poll.cast,1)
 assert.equal(views[1].view.poll.canVote,false)
 assert.equal(records[0].game.seen[id].filter(x=>x===original).length,1)
 clients[1].command('modeVote','Classic')
 await until(()=>!views[1].pending)
 assert.equal(records[0].game.poll.ballots[id],'Odd Question')
 clients[0].command('modeVote','Odd Question')
 clients[2].command('modeVote','Undercover')
 await until(()=>views.every(x=>x.view.phase==='Lobby'))
 await settled()
 assert.ok(views.every(x=>x.view.settings.variant==='Odd Question' && !x.view.poll))
})
test('abandoned mode ballot expires and frees the seat in the same lobby',async t=>{
 const {clients,views,advance,h,settled}=await table(t)
 clients[0].command('selectMode',{method:'Democratic'})
 await until(()=>views[2].view.phase==='Mode vote')
 await settled()
 clients[0].command('modeVote','Last Standing')
 await clients[1].leave()
 clients[2].command('modeVote','Last Standing')
 await until(()=>views[2].view.poll.cast===2)
 advance(45001)
 await until(()=>views[0].view.phase==='Lobby')
 assert.equal(h.game.settings.variant,'Last Standing')
 assert.equal(h.game.players.length,2)
})

test('new seats may join between games without inheriting prior scores under a reused name',async t=>{
 const {clients,views,setup,h,io,other}=await table(t)
 await setup('Final guess')
 clients[1].command('guess',h.game.entry.word)
 await until(()=>views[0].view.phase==='Results')
 clients[0].command('rematch')
 clients[0].command('kick',other)
 let state
 const guest=await session(await joinRoom('Guest 2',h.code),{
    io,save(){},notify(){},exit(){},render(v){state=v}
 })
 t.after(()=>guest.close())
 await until(()=>state?.status==='Connected')
 assert.equal(state.view.phase,'Lobby')
 assert.equal(state.code,h.code)
 assert.equal(state.view.party.records.length,1)
 assert.notEqual(state.view.id,other)
 const rows=state.view.party.standings
 assert.equal(rows.find(p=>p.id===state.view.id).total[0],0)
 assert.equal(rows.find(p=>p.id===other).total[0],1)
 assert.equal(rows.find(p=>p.id===other).left,true)
})

test('private decision survives dropped acknowledgement and dual recovery exactly once',async t=>{
 const {clients,h,records,views,id,prefix,hold,relay,settled,reload,setup}=await table(t)
 Object.assign(h.game.settings,{control:'Democratic',anonymous:true})
 await setup('Role')
 clients[1].command('confirm')
 for(const pass of [1,2]){
  await until(()=>views.every(x=>x.view.pass===pass))
  await settled()
  clients.forEach((c,i)=>c.command('clue','Sample '+i))
 }
 await until(()=>views.every(x=>x.view.phase==='Discussion'))
 await settled()
 const release=hold(prefix+'down')
 relay.fail.add(prefix+'up-ack')
 clients[1].command('decision','another')
 const original=records[1].pending.id
 await until(()=>!relay.fail.has(prefix+'up-ack')&&records[0].game.decisions[id])
 await reload(0,1)
 release()
 await until(()=>views[1].status==='Connected'&&!views[1].pending)
 assert.deepEqual(views[1].view.wait,[])
 assert.equal(records[0].game.seen[id].filter(x=>x===original).length,1)
 assert.ok(!('decisions' in views[2].view))
 clients[1].command('decision','vote')
 await until(()=>!views[1].pending)
 assert.equal(records[0].game.decisions[id],'another')
 clients[0].command('decision','vote')
 clients[2].command('decision','another')
 await until(()=>views.every(x=>x.view.pass===3))
 await settled()
 assert.ok(views.every(x=>x.view.clues[1].every(c=>!('id' in c))))
})
