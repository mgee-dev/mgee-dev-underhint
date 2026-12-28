const { chromium } = require('playwright')
const { spawn } = require('node:child_process')
const assert = require('node:assert/strict')
const real = process.env.PUBLIC_RELAY === '1'
const url = 'http://127.0.0.1:39127/'
const server = spawn('python3', ['-m', 'http.server', '39127', '--bind', '127.0.0.1'], {
  stdio: 'ignore',
})
const errors = []
const rooms = new Map()
async function pipe(route) {
  const req = route.request(),
    path = req.url(),
    post = req.method() === 'POST'
  const headers = { 'access-control-allow-origin': '*', 'content-type': 'application/octet-stream' }
  if (req.method() === 'OPTIONS') return route.fulfill({ headers })
  let queue = rooms.get(path) || []
  rooms.set(path, queue)
  const other = queue.find((x) => x.post !== post)
  if (!other) {
    const item = { route, post }
    queue.push(item)
    req
      .frame()
      .page()
      .once('close', () => {
        const i = queue.indexOf(item)
        if (i >= 0) queue.splice(i, 1)
      })
    return
  }
  queue.splice(queue.indexOf(other), 1)
  const [writer, reader] = post ? [route, other.route] : [other.route, route]
  await Promise.allSettled([
    reader.fulfill({ headers, body: writer.request().postDataBuffer() }),
    writer.fulfill({ headers, body: 'ok' }),
  ])
}
const click = (p, act) => p.locator('[data-do="' + act + '"]').click()
const form = async (p, id, text) => {
  if (text) await p.locator('#' + id + ' input[name=text]').fill(text)
  await p.locator('#' + id + ' button').click()
}
const phase = (p, title) => p.getByRole('heading', { name: title, exact: true }).first().waitFor()
async function departures(pages) {
  const [host, guest] = pages
  await click(guest, 'leave')
  await click(guest, 'exit')
  await guest.locator('[data-do="create"]').waitFor()
  await host.getByText('Agent 1', { exact: true }).waitFor({ state: 'detached' })
  assert.equal(await host.locator('.row').count(), pages.length - 1)
  await click(host, 'leave')
  await click(host, 'exit')
  await Promise.all(
    pages.map(async (p) => {
      await p.locator('[data-do="create"]').waitFor()
      assert.equal(
        await p.evaluate(() => sessionStorage.getItem('underhint:' + location.pathname)),
        null,
      )
    }),
  )
  console.log(pages.length, 'players verified leave, closure and cleanup')
}
async function run(b, n) {
  rooms.clear()
  const pages = await Promise.all(
    Array.from({ length: n }, async (_, i) => {
      const page = await b.newPage({
        viewport: i % 2 ? { width: 375, height: 812 } : { width: 1200, height: 780 },
      })
      page.setDefaultTimeout(real ? 55000 : 18000)
      page.on('pageerror', (e) => errors.push(e.message))
      if (!real) await page.route('https://ppng.io/**', pipe)
      else
        page.on('requestfailed', (r) => console.log('relay request failed', r.failure().errorText))
      await page.goto(url)
      return page
    }),
  )
  const [h, ...guests] = pages
  try {
    if (!real && n === 3) {
      await h.evaluate(() =>
        sessionStorage.setItem(
          'underhint:' + location.pathname,
          JSON.stringify({ version: 1, expires: 1, pending: { id: 'expired' } }),
        ),
      )
      await h.reload()
      await h.getByText(/last action could not be confirmed/).waitFor()
      assert.equal(
        await h.evaluate(() => sessionStorage.getItem('underhint:' + location.pathname)),
        null,
      )
    }
    await click(h, 'create')
    await h.fill('[name=name]', 'Host')
    await h.click('summary')
    await h.selectOption('[name=capacity]', String(n))
    await h.selectOption('[name=mode]', 'Typed')
    if (n > 3) await h.selectOption('[name=system]', 'Simultaneous')
    if (real) await h.selectOption('[name=clueTime]', '60')
    await form(h, 'create')
    const code = await h.innerText('.code')
    await Promise.all(
      guests.map(async (p, i) => {
        await click(p, 'join')
        await p.fill('[name=name]', 'Agent ' + (i + 1))
        await p.fill('[name=code]', code)
        await form(p, 'join')
        await click(p, 'ready')
      }),
    )
    await h.getByRole('button', { name: 'Start game' }).waitFor()
    console.log(n, 'players connected', real ? 'public' : 'simulated')
    if (real && process.env.FULL_ROUND !== '1') {
      await departures(pages)
      return
    }
    await click(h, 'start')
    await Promise.all(pages.map((p) => phase(p, 'Private role')))
    const roles = await Promise.all(pages.map((p) => p.innerText('.role h2')))
    const spy = roles.findIndex((r) => /imposter/i.test(r))
    assert.equal(roles.filter((r) => /imposter/i.test(r)).length, 1)
    const word = await pages[spy === 0 ? 1 : 0].innerText('.role strong')
    if (n === 3 && !real) {
      // Discard orphaned in-memory HTTP readers just as a socket close would.
      rooms.clear()
      await Promise.all(pages.map((p) => p.reload()))
      await Promise.all(pages.map((p) => phase(p, 'Private role')))
      assert.equal(await pages[spy === 0 ? 1 : 0].innerText('.role strong'), word)
    }
    const width = async (p) =>
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await Promise.all(pages.map(width))
    await Promise.all(pages.map((p) => click(p, 'confirm')))
    await Promise.all(pages.map((p, i) => form(p, 'clue', 'Clue ' + i)))
    await Promise.all(pages.map((p) => phase(p, 'Discussion')))
    await form(guests[0], 'chat', '<b>private test</b>')
    await h.getByText('<b>private test</b>').waitFor()
    await click(h, 'end')
    await Promise.all(
      pages.map(async (p, i) => {
        await phase(p, 'Voting')
        const name =
          spy === i ? (spy === 0 ? 'Agent 1' : 'Host') : spy === 0 ? 'Host' : 'Agent ' + spy
        await p.getByLabel(name, { exact: true }).check()
        await form(p, 'vote')
      }),
    )
    await form(pages[spy], 'guess', word)
    await Promise.all(
      pages.map(async (p) => {
        await phase(p, 'Results')
        await phase(p, 'Imposters win')
        await width(p)
      }),
    )
    await click(h, 'rematch')
    await Promise.all(pages.map((p) => phase(p, 'Room lobby')))
    console.log(n, 'players completed typed round and rematch')
    await departures(pages)
  } catch (e) {
    console.error(
      'Phases',
      await Promise.all(
        pages.map((p) =>
          p
            .locator('main h2')
            .first()
            .textContent({ timeout: 500 })
            .catch(() => '-'),
        ),
      ),
      errors,
    )
    throw e
  } finally {
    await Promise.all(pages.map((p) => p.close()))
  }
}
async function runLocal(b, final) {
  const viewport = final ? { width: 768, height: 1024 } : { width: 375, height: 812 }
  const p = await b.newPage({ viewport, isMobile: true, hasTouch: true })
  const requests = []
  const names = ['Alex & Jo', 'Player 2', 'Player 3']
  const player = () => p.locator('main h2').first().textContent()
  async function covered(expected) {
    const button = p.locator('[data-do=reveal]')
    await button.waitFor()
    const label = await button.textContent()
    assert.ok(names.includes(label))
    if (expected) assert.equal(label, expected)
    assert.equal((await p.locator('body').innerText()).trim(), label)
    assert.equal(await p.locator('main > *').count(), 1)
    assert.equal(await p.locator('main input, main .role, main .local-board').count(), 0)
    assert.equal(await p.locator('body').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(0, 0, 0)')
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    return label
  }
  async function reveal(expected) {
    const label = await covered(expected)
    await p.getByRole('button', { name: label, exact: true }).tap()
    assert.equal(await player(), label)
    return label
  }
  p.on('request', r => { if (r.url().startsWith('https://ppng.io/')) requests.push(r.url()) })
  p.on('pageerror', e => errors.push(e.message))
  try {
    await p.goto(url)
    await p.getByRole('link', { name: /Pass & Play/ }).click()
    await p.selectOption('[name=count]', '3')
    await p.fill('[name=p0]', names[0])
    await p.selectOption('[name=mode]', 'Typed')
    await p.selectOption('[name=final]', String(final))
    await form(p, 'setup')
    await covered(names[0])
    await p.touchscreen.tap(8, 8)
    let spy, word
    for (const name of names) {
      await reveal(name)
      if (name === names[0]) {
        await click(p, 'hide')
        await reveal(name)
        // Simulate lifecycle events explicitly since headless tabs stay visible.
        await p.evaluate(() => document.dispatchEvent(new Event('freeze')))
        await reveal(name)
        await p.evaluate(() => {
          Object.defineProperty(document, 'hidden', { value: true, configurable: true })
          document.dispatchEvent(new Event('visibilitychange'))
          delete document.hidden
        })
        await reveal(name)
      }
      if (await p.locator('.role h2').textContent() === 'Imposter') spy = name
      else word = await p.locator('.role strong').textContent()
      await click(p, 'confirm')
    }
    assert.ok(spy && word)
    for (let i = 0; i < 3; i++) {
      await reveal()
      await form(p, 'clue', 'Sample clue ' + i)
    }
    await phase(p, 'Discuss the clues')
    await click(p, 'vote')
    for (let i = 0; i < 3; i++) {
      const voter = await reveal()
      assert.equal(await p.locator('.role h2, input:checked').count(), 0)
      const target = voter === spy ? names.find(n=>n!==spy) : spy
      await p.getByLabel(target, { exact: true }).check()
      await form(p, 'vote')
    }
    if (final) {
      await reveal(spy)
      await form(p, 'guess', word)
    }
    await phase(p, final ? 'Imposters win' : 'Ordinary players win')
    await click(p, 'rematch')
    await covered(names[0])
    await p.reload()
    await phase(p, 'Pass & Play')
    assert.deepEqual(requests, [])
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    console.log('Local name-only handoffs, privacy, rematch and reload verified at', viewport.width)
  } finally {
    await p.close()
  }
}
async function runCustom(b) {
  const p = await b.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })
  const requests = []
  p.on('request', r => { if (r.url().startsWith('https://ppng.io/')) requests.push(r.url()) })
  p.on('pageerror', e => errors.push(e.message))
  try {
    await p.goto(url + 'local.html')
    await p.selectOption('[name=count]', '3')
    await p.selectOption('[name=source]', 'Custom')
    await p.fill('[name=setter]', 'Quizmaster')
    await p.selectOption('[name=mode]', 'Typed')
    await p.selectOption('[name=final]', 'false')
    await form(p, 'setup')
    await p.getByRole('button', { name: 'Quizmaster', exact: true }).tap()
    await p.fill('#custom-word [name=word]', 'Lantern')
    await p.fill('#custom-word [name=hint]', 'Light')
    await click(p, 'hide')
    assert.equal(await p.locator('main input').count(), 0)
    await click(p, 'reveal')
    assert.equal(await p.locator('#custom-word [name=word]').inputValue(), '')
    await p.fill('#custom-word [name=word]', 'Lantern')
    await p.fill('#custom-word [name=hint]', 'Light')
    await form(p, 'custom-word')
    let spy
    for (let i = 1; i <= 3; i++) {
      assert.equal(await p.locator('main').innerText(), 'Player ' + i)
      assert.equal(await p.locator('main input').count(), 0)
      await click(p, 'reveal')
      const imposter = await p.locator('.role h2').textContent() === 'Imposter'
      assert.equal(await p.locator('.role strong').textContent(), imposter ? 'Light' : 'Lantern')
      if (imposter) spy = 'Player ' + i
      await click(p, 'confirm')
    }
    assert.ok(spy)
    for (let i=0; i<3; i++) {
      await click(p, 'reveal')
      await form(p, 'clue', 'Clue ' + i)
    }
    await click(p, 'vote')
    for (let i=0; i<3; i++) {
      await click(p, 'reveal')
      const voter = await p.locator('main h2').first().textContent()
      assert.equal(await p.getByLabel('Quizmaster', {exact:true}).count(), 0)
      await p.getByLabel(voter === spy ? ['Player 1','Player 2','Player 3'].find(n=>n!==spy) : spy, {exact:true}).check()
      await form(p, 'vote')
    }
    await phase(p, 'Ordinary players win')
    assert.equal(await p.getByText('Quizmaster', {exact:true}).count(), 0)
    await click(p, 'rematch')
    await p.getByRole('button', {name:'Quizmaster', exact:true}).tap()
    assert.equal(await p.locator('#custom-word [name=word]').inputValue(), '')
    assert.equal(await p.locator('#custom-word [name=hint]').inputValue(), '')
    assert.deepEqual(requests, [])
  } finally {
    await p.close()
  }
}
;(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
  try {
    for (const size of real ? [process.env.PUBLIC_SIZE === '6' ? 6 : 3] : [3, 6, 12])
      await run(b, size)
    if (!real) {
      await runLocal(b, false)
      await runLocal(b, true)
      await runCustom(b)
    }
    assert.deepEqual(errors, [])
  } finally {
    await b.close()
  }
})()
  .catch((e) => {
    console.error(e.message.slice(0, 350))
    process.exitCode = 1
  })
  .finally(() => server.kill())
