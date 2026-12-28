const assert = require('node:assert/strict')
const variants = ['Undercover', 'Odd Question', 'Double Deception', 'Last Standing', 'The Insider']
const seats = (variant) =>
  variant === 'Double Deception' ? 6 : variant === 'Last Standing' ? 5 : 3
const fits = async (p) =>
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
module.exports = async function expansions(b, { url, rooms, pipe, click, phase, form, errors }) {
  const open = async (local, width) => {
    const p = await b.newPage({ viewport: { width, height: 860 }, hasTouch: true })
    p.setDefaultTimeout(22000)
    p.on('pageerror', (e) => errors.push(e.message))
    if (!local) await p.route('https://ppng.io/**', pipe)
    await p.goto(url + (local ? 'local.html' : ''))
    if (local) await p.context().setOffline(true)
    return p
  }
  for (const variant of variants) {
    const n = seats(variant),
      odd = variant === 'Odd Question'
    const p = await open(true, n === 6 ? 768 : 375)
    try {
      await p.getByRole('radio', { name: variant, exact: true }).check()
      await p.selectOption('[name=source]', 'Custom')
      await p.selectOption('[name=count]', String(n + 1))
      await p.selectOption('[name=firstMaster]', '0')
      await p.click('summary')
      assert.ok(await p.locator('[name=final]').isHidden())
      await fits(p)
      await form(p, 'setup')
      await click(p, 'reveal')
      await p.fill('[name=word]', odd ? 'Which animal is your favourite?' : 'Ocean')
      await p.fill(
        '[name=hint]',
        odd
          ? 'Which animal would you avoid?'
          : variant === 'Undercover' || n === 6
            ? 'Lake'
            : 'Water',
      )
      if (n === 6) await p.fill('[name=third]', 'Water')
      await form(p, 'custom-word')
      // Exercise the real form handlers for long elimination games.
      for (let step = 0; step < 120; step++) {
        if (await p.locator('[data-do=rematch]').count()) break
        await p.evaluate((i) => {
          const find = (s) => document.querySelector(s)
          const cover = find('[data-do=reveal]')
          if (cover) {
            if (document.body.innerText.trim() !== cover.textContent || find('main input'))
              throw Error('Uncovered handoff')
            cover.click()
          }
          if (find('[data-do=confirm]')) find('[data-do=confirm]').click()
          else if (find('#clue')) {
            find('#clue input').value = 'Sample ' + i
            find('#clue').requestSubmit()
          } else if (find('[data-do=vote]')) find('[data-do=vote]').click()
          else if (find('#vote')) {
            find('#vote input').click()
            find('#vote').requestSubmit()
          } else throw Error('Unexpected local phase')
        }, step)
      }
      assert.equal(await p.locator('tbody tr').count(), n + 1)
      for (const width of [375, 768, 1280]) {
        await p.setViewportSize({ width, height: 800 })
        await fits(p)
      }
      await click(p, 'rematch')
      assert.equal(await p.locator('[data-do=reveal]').textContent(), 'Player 2')
      await click(p, 'reveal')
      assert.equal(await p.inputValue('[name=word]'), '')
      console.log(variant, 'offline custom match and rotation')
    } finally {
      await p.close()
    }

    rooms.clear()
    const pages = await Promise.all(
      Array.from({ length: n }, (_, i) => open(false, i === 0 ? 1280 : i === 1 ? 768 : 375)),
    )
    const [host, ...guests] = pages
    const all = (fn) => Promise.all(pages.map(fn))
    try {
      await click(host, 'create')
      await host.fill('[name=name]', 'P0')
      await host.getByRole('radio', { name: variant, exact: true }).check()
      await host.click('summary')
      if (!odd) await host.selectOption('[name=system]', 'Simultaneous')
      await form(host, 'create')
      const code = await host.innerText('.code')
      await Promise.all(
        guests.map(async (g, i) => {
          await click(g, 'join')
          await g.fill('[name=name]', 'P' + (i + 1))
          await g.fill('[name=code]', code)
          await form(g, 'join')
          await click(g, 'ready')
        }),
      )
      await click(host, 'start')
      await all((p) => phase(p, 'Private role'))
      if (odd || variant === 'Undercover') {
        const headings = await all((p) => p.locator('.role h2').textContent())
        assert.equal(new Set(headings).size, 1)
      }
      await all(fits)
      await all((p) => click(p, 'confirm'))
      const alive = [...pages]
      let pass = 0
      while (alive.length >= 3) {
        const required = pass === 0 && !odd ? 2 : 1
        for (let i = 0; i < required; i++) {
          pass++
          await Promise.all(
            alive.map(async (p, j) => {
              if (!odd)
                await p
                  .locator('.clue-progress')
                  .filter({ hasText: 'Clue Round ' + pass + ' ·' })
                  .waitFor()
              await form(p, 'clue', 'Example ' + pass + ' ' + j)
            }),
          )
        }
        await all((p) => phase(p, 'Discussion'))
        if (odd) {
          assert.equal(await host.locator('[data-do=another]').count(), 0)
          await all((p) => p.getByText(/Majority question/).waitFor())
        }
        if (pass === 3) {
          rooms.clear()
          await all((p) => p.reload())
          await all((p) => phase(p, 'Discussion'))
          await pages[1].getByText('Spectating', { exact: true }).waitFor()
          assert.equal(await pages[1].locator('#chat').count(), 0)
        }
        await click(host, 'end')
        const target = alive[1]
        await Promise.all(
          alive.map(async (p) => {
            await phase(p, 'Voting')
            await p
              .getByLabel('P' + pages.indexOf(p === target ? host : target), { exact: true })
              .check()
            await form(p, 'vote')
          }),
        )
        alive.splice(1, 1)
        await host.locator('[data-do=rematch], #clue').first().waitFor()
        if (await host.locator('[data-do=rematch]').count()) break
      }
      await all((p) => phase(p, 'Results'))
      await all(fits)
      await click(host, 'rematch')
      await all((p) => phase(p, 'Room lobby'))
      console.log(variant, 'online match and rematch')
    } finally {
      await all((p) => p.close())
    }
  }
}
