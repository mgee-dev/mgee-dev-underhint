// Explicit opt-in smoke check. No room code, keys or role data printed.
import { session, hostRoom, joinRoom } from '../net/session.js'
const host = hostRoom('Host')
const peers = [],
  renders = []
let success = false
const connect = async (data, i) => {
  peers.push(
    await session(data, { save() {}, render: (s) => (renders[i] = s), exit() {}, notify() {} }),
  )
}
try {
  await connect(host, 0)
  await Promise.all([1, 2].map(async (i) => connect(await joinRoom('Guest ' + i, host.code), i)))
  for (let i = 0; i < 90; i++) {
    await new Promise((done) => setTimeout(done, 500))
    if (
      renders.length === 3 &&
      renders.every((s) => s.view?.players.length === 3 && s.view.players.every((p) => p.online))
    ) {
      success = true
      break
    }
  }
  console.log(
    success ? 'Three public relay clients synchronised' : 'Public relay join incomplete',
    renders.map((s) => s.status),
  )
  if (!success) process.exitCode = 1
} finally {
  for (const p of peers) p.close()
}
