import { exclusions } from './filters.js'
import { modes } from '../game/modes.js'
import { options } from '../game/room.js'
export const esc = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
const paths = {
  phone: 'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM10 18h4',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  plus: 'M12 4v16M4 12h16',
  enter: 'M14 4h5q2 0 2 2v12q0 2-2 2h-5M3 12h12M10 7l5 5-5 5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 0-1 2M12 17h.01',
  gear: 'M10 2h4l.6 2.4 2 .9 2.3-1.1 2.6 3.6-1.8 1.9.4 2.3 2 1.7-1.5 4-2.7-.2-1.6 1.4-.3 2.6-4.3.7-1.3-2.3-2.1-.7-2.3 1.2-3-3.3 1.5-2.2-.4-2.3L2 11l1.1-4.2 2.7-.1L7.4 5 8 2.6ZM15.7 12a3.7 3.7 0 1 1-7.4 0 3.7 3.7 0 1 1 7.4 0',
  users:
    'M15 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1M12 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.5 3.5 0 0 1 0 7M18 14q4 1 4 6',
  time: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  chat: 'M6 4h12q3 0 3 3v8q0 3-3 3H9l-6 4V7q0-3 3-3ZM8 11h.1M12 11h.1M16 11h.1',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14q1 0 1 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 1-2M12 14v3',
  close: 'M5 5l14 14M5 19 19 5',
  back: 'M20 12H4m7-7-7 7 7 7',
  copy: 'M9 9h12v12H9zM15 5V3H3v12h2',
  trophy: 'M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7M18 5h4q0 7-5 7M12 15v5M8 21h8',
  eye: 'M2 12Q12-4 22 12 12 28 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  check: 'M4 12l5 5L20 6',
  send: 'M3 3l19 9-19 9 3-9zM6 12h16',
  shield: 'M12 2l9 4v6q0 6-9 10-9-4-9-10V6zM8 12l3 3 5-6',
}
export const icon = (i) =>
  i ? `<svg class="glyph" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[i]}"/></svg>` : ''
export const button = (a, label, i = '', cls = '', disabled = false) =>
  `<button type="button" data-do="${a}" class="${cls}" ${disabled ? 'disabled' : ''}>${icon(i)}${label}</button>`
export const symbol = (a, label, i) =>
  `<button type="button" data-do="${a}" aria-label="${esc(label)}" title="${esc(label)}" class="icon">${icon(i)}</button>`
export const submit = (label, i = '', disabled = false) =>
  `<button class="primary" ${disabled ? 'disabled' : ''}>${icon(i)}${label}</button>`
export const field = (name, label, max, placeholder = '', value = '') =>
  `<label>${label}<input name="${name}" required maxlength="${max}" autocomplete="off" placeholder="${esc(placeholder)}" value="${esc(value)}"></label>`
export const pretty = (code) => code.match(/.{4}/g).join(' ')
const labels = {
  undercover: 'Undercover players',
  capacity: 'Room capacity',
  imposters: 'Imposters',
  category: 'Category',
  pack: 'Content pack',
  prompt: 'Prompt difficulty',
  hint: 'Imposter hint',
  mode: 'Communication',
  system: 'Submission format',
  assignment: 'Role assignment',
  order: 'Clue order',
  control: 'Discussion control',
  decisionTime: 'Decision deadline',
  autoRounds: 'Clue rounds',
  anonymous: 'Anonymous clues',
  difficulty: 'Hint difficulty',
  quick: 'Quick spoken turns',
  tie: 'Tied votes',
  clueTime: 'Clue timer',
  discussion: 'Discussion',
  voting: 'Voting timer',
  final: 'Final guess',
}
export const config = (s) =>
  '<label>Gameplay preset<select name="preset"><option>Custom</option><option>Classic Party</option><option>Quick Play</option><option>Strategic</option><option>Competitive</option></select></label>' +
  [
    ['Players', ['capacity', 'imposters', 'undercover', 'assignment']],
    ['Prompts', ['pack', 'category', 'prompt', 'hint', 'difficulty']],
    ['Clues', ['mode', 'system', 'order', 'anonymous', 'quick']],
    ['Discussion & voting', ['control', 'autoRounds', 'tie', 'final']],
    ['Timers', ['clueTime', 'discussion', 'decisionTime', 'voting']],
  ]
    .map(
      ([title, keys]) =>
        `<fieldset class="group"><legend>${title}</legend><div class="grid">${keys
          .map(
            (key) =>
              `<label>${labels[key]}<select name="${key}">${options[key].map((v) => `<option value="${v}" ${s[key] === v ? 'selected' : ''}>${typeof v === 'boolean' ? (v ? 'Enabled' : 'Disabled') : ['discussion', 'voting', 'clueTime', 'decisionTime'].includes(key) ? (v ? v + ' sec' : 'Unlimited') : key === 'category' && v === 'Random' ? 'Mixed categories' : key === 'pack' && v === 'All' ? 'All content' : v === 'Randomised' ? 'Randomised · Recommended' : v}</option>`).join('')}</select></label>`,
          )
          .join('')}</div>${title === 'Prompts' ? exclusions(s) : ''}</fieldset>`,
    )
    .join('') +
  '<small class="flow-note"></small><small class="rule-note" aria-live="polite"></small>'
export const readConfig = (form) => ({
  ...Object.fromEntries(
    Object.entries(options).map(([key, values]) => [
      key,
      values.find((x) => String(x) === form.get(key)),
    ]),
  ),
  excluded: form.getAll('exclude'),
  ...modes[form.get('variant')].fixed,
})
export const help = `<ol>
<li><b>Gather 3–12 players</b><p>Create a room and share its code privately. Everyone joins with a nickname and marks ready.</p></li>
</ol><h3>Choose a mode</h3>
${Object.entries(modes)
  .map(([k, m]) => `<p><b>${k}</b> · ${m.description} ${m.win}</p>`)
  .join(
    '',
  )}<p>By default, elimination ties get one runoff. A repeated tie is settled by a random draw.</p><h3>Classic</h3><ol><li><b>Check your role</b><p>Ordinary players share a secret word. Imposters get a hint or nothing at all. Blend in without giving the word away.</p></li>
<li><b>Give clues</b><p>Give two rounds of clues. By default the host can add another round or start voting. Democratic uses a private majority with ties starting voting. Automatic opens voting after the chosen number of passes. The word and roles stay the same. For Penguin, try “Tuxedo”. Take turns or submit together. Type your clue, or confirm you spoke aloud when allowed. No microphone needed.</p></li>
<li><b>Discuss and vote</b><p>Compare clues in chat or in person. Vote privately for one other player. A unique top vote for any imposter catches their team. By default, ties, no votes and false accusations favor imposters. Check the lobby for alternative tie rules.</p></li>
<li><b>One last chance</b><p>If enabled, the caught imposter has 30 seconds to guess correctly and steal the win. Otherwise ordinary players win. Each winning teammate earns one win. Correct votes then steals break ranking ties.</p></li></ol>`
