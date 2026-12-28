import { restoreRounds } from '../game/engine.js'
import { version } from './wire.js'
const key = 'underhint:' + location.pathname
export const clear = () => sessionStorage.removeItem(key)
export function save(data) {
  sessionStorage.setItem(key, JSON.stringify({ ...data, version }))
}
export function restore() {
  const data = JSON.parse(sessionStorage.getItem(key) || 'null')
  if (data && data.version === version && Date.now() < data.expires) {
    if (data.host && data.game?.settings) restoreRounds(data.game)
    return data
  }
  if (data) clear()
  if (data?.pending) throw Error('Session unavailable. Your last action could not be confirmed.')
  if (data && data.version !== version)
    throw Error('This saved room uses an older version. Create or join a new room.')
  return null
}
