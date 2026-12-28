import { version } from './wire.js'
const key = 'underhint:' + location.pathname
export const clear = () => sessionStorage.removeItem(key)
export function save(data) {
  sessionStorage.setItem(key, JSON.stringify({ ...data, version }))
}
export function restore() {
  const data = JSON.parse(sessionStorage.getItem(key) || 'null')
  if (data && data.version === version && Date.now() < data.expires) {
    // Upgrade pre-update host settings without invalidating in-flight frames.
    if (data.host && data.game?.settings?.passes === 1) {
      data.game.settings.passes = 2
      data.game.rev++
    }
    return data
  }
  if (data) clear()
  if (data?.pending) throw Error('Session unavailable. Your last action could not be confirmed.')
  return null
}
