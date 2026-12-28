import { picker, syncMode } from './mode.js'
import { game, home, role, scores } from './screens.js'
import {
  esc,
  icon,
  button as btn,
  symbol,
  submit,
  field,
  pretty,
  config,
  readConfig,
  help,
} from './components.js'
import { load, store, applyPrefs } from './settings.js'
import { defaults, clean } from '../game/room.js'
import { session, hostRoom, joinRoom } from '../net/session.js'
import { restore, save, clear } from '../net/recovery.js'

const $ = (sel) => document.querySelector(sel),
  dialog = $('dialog'),
  prefs = load()
let current, connection, toast, screen, sessionKey, release
applyPrefs(prefs)
$('header').innerHTML =
  `<div class="brand"><img src="./assets/mark.svg" alt="">UNDERHINT</div><nav>${btn('help', 'How to play', 'help', 'plain')}${symbol('settings', 'Settings', 'gear')}</nav>`
function notify(text) {
  const el = dialog.open ? $('#error') : $('#toast')
  el.textContent = text
  clearTimeout(toast)
  toast = setTimeout(() => {
    el.textContent = ''
  }, 4200)
}
function countdown() {
  if (!$('.timer')) return
  const left = Math.max(0, Math.ceil((current.view.deadline - Date.now() - current.offset) / 1000))
  $('.timer').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
  $('.timer').classList.toggle('late', left <= 5)
}
setInterval(countdown, 250)
function render(next) {
  const old = current
  current = next
  document.body.classList.toggle('home', !next)
  const main = $('main')
  const changed = next?.view?.stage !== old?.view?.stage || !!old !== !!next
  const focus = document.activeElement
  const control = focus.closest('main') ? focus : null
  const input = $('main input[type=text],main input:not([type]),main input:checked')
  const typed = input?.value
  if (changed && ['role', 'rules', 'scores'].includes(screen)) dialog.close()
  const html = next ? game(next) : home
  if (
    main.dataset.last !== String(next?.view?.rev) + '/' + next?.status + '/' + next?.pending ||
    !next ||
    changed
  ) {
    main.innerHTML = html
    main.dataset.last = String(next?.view?.rev) + '/' + next?.status + '/' + next?.pending
    if (!changed && input && !next?.pending) {
      const fresh =
        input.type === 'radio'
          ? [...main.querySelectorAll('input')].find((i) => i.value === typed)
          : $('main input')
      if (fresh) {
        if (input.type === 'radio') fresh.checked = true
        else fresh.value = typed
        if (control === input) {
          fresh.focus({ preventScroll: true })
          if (input.type !== 'radio')
            fresh.setSelectionRange(input.selectionStart, input.selectionEnd)
        }
      }
    }
    if ($('.log')) $('.log').scrollTop = $('.log').scrollHeight
    if (old?.pending && !next?.pending && !changed && $('#chat input'))
      $('#chat input').focus({ preventScroll: true })
    if (changed) window.scrollTo(0, 0)
  }
  $('footer').innerHTML =
    `<span>${icon(next ? 'users' : 'lock')}${next ? next.status : 'Private rooms'}</span>${btn('privacy', 'Privacy', 'shield', 'plain')}`
  countdown()
}
function modal(name, title, body) {
  screen = name
  dialog.innerHTML = `<div class="bar"><h2 id="modal-title">${title}</h2>${symbol('close', 'Close', 'close')}</div>${body}<div id="error" role="alert"></div>`
  const form = dialog.querySelector('form:has([name=variant])')
  if (form) {
    syncMode(form)
    form.addEventListener('change', () => syncMode(form))
  }
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  dialog.querySelector('input:not([type=checkbox])')?.focus()
}
function end(reason) {
  sessionKey = null
  release?.()
  connection?.close()
  connection = null
  clear()
  dialog.close()
  render(null)
  if (reason) notify(reason)
}
async function begin(data) {
  const key = data.host ? data.code : data.nonce
  if (navigator.locks) {
    const acquired = await new Promise((resolve) =>
      navigator.locks.request('uh-' + key, { ifAvailable: true }, (lock) => {
        resolve(!!lock)
        if (lock)
          return new Promise((done) => {
            release = done
          })
      }),
    )
    if (!acquired) {
      clear()
      throw Error('This seat is already open in another tab.')
    }
  }
  sessionKey = key
  dialog.close()
  connection = await session(data, {
    render: (state) => {
      if (key === sessionKey) render(state)
    },
    notify,
    save: (value) => {
      if (key === sessionKey) save(value)
    },
    exit: (msg) => {
      if (key === sessionKey) end(msg)
    },
  })
}
const nickname = () => field('name', 'Nickname', 18, 'Enter a nickname', prefs.name)
const toggle = (key, text) =>
  `<label class="choice"><input type="checkbox" name="${key}" ${prefs[key] ? 'checked' : ''}>${text}</label>`
document.addEventListener('click', async (e) => {
  const a = e.target.closest('button')?.dataset.do
  if (!a) return
  try {
    const v = current?.view
    switch (a) {
      case 'create':
        return modal(
          a,
          'Create room',
          `<form id="create">${nickname()}${picker()}<details><summary>Room settings</summary>${config(defaults)}</details>${submit('Create room', 'plus')}</form>`,
        )
      case 'join':
        return modal(
          a,
          'Join room',
          `<form id="join">${nickname()}${field('code', 'Room code', 24, 'XXXX XXXX XXXX')}${submit('Join room', 'enter')}</form>`,
        )
      case 'help':
        return modal(a, 'How to play', help + btn('close', 'Got it', '', 'primary'))
      case 'privacy':
        return modal(
          a,
          'Privacy',
          `<p>Only share your room code with people you trust. The host runs the game and can inspect roles, votes and messages.</p><p>Encrypted messages travel through ppng.io. The relay can see network addresses, timing and sizes. Service is best effort.</p><p>Room recovery lives in this tab. Leaving clears it. Preferences stay on your device. No analytics or microphone access.</p>`,
        )
      case 'settings':
        return modal(
          a,
          'Settings',
          `<form id="settings">${toggle('reduce', 'Reduce motion')}${toggle('large', 'Larger text')}${toggle('remember', 'Remember my nickname')}${submit('Save settings')}</form>`,
        )
      case 'rules':
        return modal(
          a,
          'Room settings',
          `<form id="rules">${picker(v.settings.variant)}${config(v.settings)}<small>Saving resets ready checks.</small>${submit('Save settings')}</form>`,
        )
      case 'close':
        return dialog.close()
      case 'leave':
        return modal(
          a,
          current.host ? 'Close room?' : 'Leave room?',
          `<p>${current.host ? 'This ends the game for everyone.' : 'Your seat cannot be recovered after leaving.'}</p>${btn('exit', current.host ? 'Close room' : 'Leave room', '', 'danger')}${btn('close', 'Cancel', '', 'plain')}`,
        )
      case 'exit':
        if (!sessionKey) return
        // Forget this seat immediately, including on a refresh during departure.
        sessionKey = null
        try {
          clear()
          await connection?.leave()
        } finally {
          end()
        }
        return
      case 'scores':
        return modal(a, 'Scoreboard', scores(v))
      case 'role':
        return modal(a, 'Private role', role(v))
      case 'copy':
        await navigator.clipboard.writeText(pretty(current.code))
        return notify('Room code copied')
      case 'ready':
        return connection.command(a, !v.players.find((p) => p.id === v.id).ready)
      case 'spoken':
        return connection.command('clue', true)
      case 'skip':
        return connection.command('clue', null)
      case 'pass':
        return connection.command('guess', null)
      default:
        if (a.startsWith('kick-')) return connection.command('kick', a.slice(5))
        connection.command(a)
    }
  } catch (err) {
    notify(a === 'copy' ? 'Select and copy the room code manually.' : err.message)
  }
})
document.addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = e.target,
    form = new FormData(f),
    id = f.id
  try {
    if (id === 'create' || id === 'join') {
      if (!crypto.subtle) throw Error('Open the game over HTTPS or localhost.')
      const name = clean(form.get('name'), 18)
      f.querySelector('button').disabled = true
      if (prefs.remember) {
        prefs.name = name
        store(prefs)
      }
      await begin(
        id === 'create' ? hostRoom(name, readConfig(form)) : await joinRoom(name, form.get('code')),
      )
    } else if (id === 'settings') {
      for (const k of ['reduce', 'large', 'remember']) prefs[k] = form.has(k)
      if (!prefs.remember) delete prefs.name
      store(prefs)
      applyPrefs(prefs)
      dialog.close()
    } else if (id === 'rules') {
      connection.command('settings', readConfig(form))
      dialog.close()
    } else {
      connection.command(id, form.get('text'))
      if (id === 'chat') {
        const el = $('#chat input')
        if (el) {
          el.value = ''
          el.focus()
        }
      }
    }
  } catch (err) {
    notify(err.message)
  } finally {
    if (f.querySelector('button')) f.querySelector('button').disabled = false
  }
})
render(null)
try {
  const data = restore()
  if (data) await begin(data)
} catch (err) {
  notify(err.message)
}
window.addEventListener('pagehide', () => {
  connection?.close()
  release?.()
})
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload()
})
