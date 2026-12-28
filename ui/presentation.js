// Compact, one-ink insignia. The palette follows the public game mode only.
const marks = {
  Classic:
    '<path d="M13 17 17 5l7 3 7-3 4 12q-11-3-22 0M2 23q22-10 44 0-22 6-44 0M12 26l9 2q-3 6-9-2m24 0-9 2q3 6 9-2M8 28l12 9-4 4-12-7zm32 0-12 9 4 4 12-7zM20 38l4 2 4-2-4 7z"/>',
  Undercover:
    '<path opacity=".52" d="M23 9q10 2 19-4l2 16-6 10-4 1 2-18-13 1z"/><path fill-rule="evenodd" d="M4 13q14 7 29 4l-2 17-12 10L7 34zm6 10q1 7 8 5zm17 2-7 4q7 2 7-4"/>',
  'Odd Question':
    '<path opacity=".5" d="M42 13h3v23h-4v8l-11-8H17v-3h23l2-2z"/><path fill-rule="evenodd" d="M4 5h34v24H19l-11 9v-9H4zm10 10h4q0-3 3-3 5 1 1 4l-3 2v3h4v-1l3-2q6-8-5-9-6 0-7 6m5 8v3h4v-3z"/>',
  'Double Deception':
    '<path opacity=".5" d="m28 3 17 16-9 24-11-5 10-14-13-14z"/><path fill-rule="evenodd" d="m3 19 13-12 15 17-14 19zm14-3-7 5 7 12 7-9z"/>',
  'Last Standing':
    '<path d="m4 13 11 8L24 6l9 15 11-8-6 21H10zm7 24h26v4H11Z"/><path opacity=".58" d="m4 9 4-5 4 5-4 5zm32 0 4-5 4 5-4 5z"/>',
  'The Insider':
    '<path fill-rule="evenodd" d="M1 24Q24-4 47 24 24 52 1 24m12 0a11 11 0 1 0 22 0 11 11 0 1 0-22 0m8 7 1-7a4 4 0 1 1 4 0l1 7z"/><path opacity=".58" d="M22 2h4l-1 6h-2zM10 5l4 5-2 1-5-4zm28 0-4 5 2 1 5-4z"/>',
}
export const badge = (mode) =>
  `<svg class="badge" aria-hidden="true" viewBox="0 0 48 48">${marks[mode]}</svg>`

const reduced = () =>
  document.body.classList.contains('reduce') ||
  matchMedia('(prefers-reduced-motion: reduce)').matches
export function skipMotion(root) {
  for (const a of root.getAnimations({ subtree: true })) a.finish()
}
function enter(el, delay = 0, card = false) {
  if (!el?.animate) return
  return el.animate(
    [
      {
        opacity: 0,
        transform: card ? 'perspective(750px) rotateX(-12deg) scale(.97)' : 'translateY(6px)',
      },
      { opacity: 1, transform: 'none' },
    ],
    { duration: card ? 320 : 205, easing: 'cubic-bezier(.2,.7,.2,1)', delay, fill: 'backwards' },
  )
}
// Only animate incoming DOM. No snapshots, exit frames or timers retaining a private card.
export function present(root, v, previous) {
  if (reduced() || !v || !root.animate) return
  const find = (sel) => root.querySelector(sel)
  const changed = v.stage !== previous?.stage || v.phase !== previous?.phase
  if (changed) {
    const card = find('.role')
    if (card) enter(card, 0, true)
    else enter(find('.turn, .controls h3, .bar h2, .local-panel > h2'))
  }
  if (v.phase === 'Results' && changed) {
    enter(find('.verdict'), 0, true)
    enter(find('.winner'), 145)
    enter(find('.answers'), 245)
    const rows = root.querySelectorAll('.tally .row')
    const skip = find('.skip-motion')
    if (skip && rows.length) {
      skip.classList.add('playing')
      rows.forEach((el, i) => {
        const motion = enter(el, 360 + i * 65)
        if (motion && i === rows.length - 1)
          motion.onfinish = () => skip.classList.remove('playing')
      })
    }
  }
  if (v.out?.length > (previous?.out?.length ?? 0))
    enter(find('.out-list > div:last-child'), 0, true)
  if (v.phase === 'Clues' && v.clues.at(-1).length > (previous?.clues?.[v.pass - 1]?.length ?? 0))
    enter(find('.latest'))
  if (previous?.wait?.includes(v.id) && !v.wait?.includes(v.id)) enter(find('.notice.confirmed'))
}
