const limit = 65536
export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
export const backoff = (n) =>
  Math.min(6000, 300 * 2 ** Math.min(5, n)) * (0.75 + Math.random() * 0.5)
export async function piping(path, body, signal) {
  const res = await fetch('https://ppng.io/' + path, {
    method: body ? 'POST' : 'GET',
    body,
    signal,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
  })
  if (!res.ok) {
    await res.body?.cancel()
    throw Error('Relay unavailable')
  }
  // Piping streams status lines while waiting for a reader. Cancelling the
  // POST response early can tear down the transfer before the GET arrives.
  const reader = res.body.getReader(),
    out = new Uint8Array(limit)
  let size = 0
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return body ? undefined : out.slice(0, size)
    if (size + value.length > limit) {
      await reader.cancel()
      throw Error('Frame too large')
    }
    out.set(value, size)
    size += value.length
  }
}
export function endpoint(io, key, life) {
  return async (path, data, timeout = 26000, scope = life) => {
    const signal = AbortSignal.any([life, scope, AbortSignal.timeout(timeout)])
    const payload = data ? await key.seal(path, data) : undefined
    if (payload?.length > limit) throw Error('Frame too large')
    const response = await io(key.prefix + path, payload, signal)
    if (!data) return key.open(path, response)
  }
}
