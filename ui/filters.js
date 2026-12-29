import { categories } from '../game/words.js'
import { available, eligible, filterDefaults, fitContent } from '../game/filters.js'
import { modes } from '../game/modes.js'

// All labels are compile-time library metadata. No answers or hints in the DOM.
export function exclusions(s) {
  return `<details class="exclusions"><summary>Exclude categories</summary><div class="grid">${categories.map((c) => `<label class="choice"><input type="checkbox" name="exclude" value="${c}" ${s.excluded?.includes(c) ? 'checked' : ''}>${c}</label>`).join('')}</div></details>
 <small class="pool-size" aria-live="polite"></small>`
}

export function syncFilters(form, s, custom, target) {
  const mode = modes[s.variant],
    f = form.elements
  const panel = form.querySelector('.exclusions')
  const summary = form.querySelector('.pool-size')
  const checks = panel.querySelectorAll('input')
  if (target?.name === 'pack')
    Object.assign(s, { category: 'Random', excluded: [], prompt: 'Mixed' })
  if (s.category !== 'Random') s.excluded = []
  if (target?.name === 'exclude' && !available(mode, s)) {
    target.checked = false
    s.excluded = s.excluded.filter((c) => c !== target.value)
  }
  const settings = fitContent(mode, s, custom)
  for (const key of ['pack', 'category', 'prompt']) {
    const select = f[key]
    if (!custom) select.value = settings[key]
    select.closest('label').hidden =
      custom || (key === 'prompt' && settings.pack === 'Challenging Concepts')
    if (custom) continue
    for (const option of select.options) {
      const candidate =
        key === 'pack'
          ? { ...settings, ...filterDefaults, category: 'Random' }
          : key === 'category'
            ? { ...settings, prompt: 'Mixed', excluded: [] }
            : settings
      option.hidden = option.disabled = !available(mode, { ...candidate, [key]: option.value })
    }
  }
  panel.hidden = custom || settings.category !== 'Random'
  summary.hidden = custom
  if (!panel.hidden) {
    const all = eligible(mode, { ...settings, excluded: [] })
    const counts = new Map()
    for (const e of all) counts.set(e.category, (counts.get(e.category) ?? 0) + 1)
    for (const box of checks) {
      box.checked = settings.excluded.includes(box.value)
      box.closest('label').hidden = !counts.has(box.value) && !box.checked
      box.disabled =
        !box.checked &&
        !available(mode, { ...settings, excluded: [...settings.excluded, box.value] })
    }
    panel.querySelector('summary').textContent =
      'Exclude categories' + (settings.excluded.length ? ' (' + settings.excluded.length + ')' : '')
  } else if (!custom) for (const box of checks) box.checked = false
  if (!custom) {
    const count = eligible(mode, settings).length
    summary.textContent =
      count +
      (mode.pool === 'bank'
        ? ' words'
        : mode.pool === 'questions'
          ? ' question pairs'
          : ' related pairs') +
      ' · ' +
      (settings.pack === 'Challenging Concepts'
        ? 'This pack uses Hard prompts.'
        : 'Prompt difficulty reflects familiarity and how easy it is to give clues.')
  }
}
