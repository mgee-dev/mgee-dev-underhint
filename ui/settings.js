const key = 'underhint-prefs'
export function load() {
  try {
    return JSON.parse(localStorage.getItem(key)) || {}
  } catch {
    return {}
  }
}
export function store(prefs) {
  try {
    localStorage.setItem(key, JSON.stringify(prefs))
  } catch {}
}
export function applyPrefs(prefs) {
  document.body.classList.toggle('reduce', !!prefs.reduce)
  document.body.classList.toggle('large', !!prefs.large)
}
