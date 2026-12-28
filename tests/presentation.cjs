// Independent presentation checks with synthetic seats. No live room or recovery data.
const assert = require('node:assert/strict')
const { join } = require('node:path')

module.exports = async function presentation(browser, url) {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(6000)
  const shot = async (name) => {
    if (process.env.UNDERHINT_SHOTS) {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({
        path: join(process.env.UNDERHINT_SHOTS, name + '.png'),
        fullPage: true,
        animations: 'disabled',
      })
    }
  }
  const fits = async (label) =>
    assert.equal(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [
            ...document.querySelectorAll('dialog[open], main button, main input, main select'),
          ].every((el) => {
            const box = el.getBoundingClientRect()
            return !box.width || (box.left >= -1 && box.right <= innerWidth + 1)
          }),
      ),
      true,
      label,
    )
  try {
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [768, 1024],
      [1366, 900],
    ]) {
      await page.setViewportSize({ width, height })
      await page.goto(url)
      await fits('Home ' + width)
      if (width === 390 || width === 1366) await shot('home-' + width)
      await page.click('[data-mode="Undercover"]')
      await page.click('[data-do=choose]')
      assert.equal(await page.inputValue('input[name=variant]:checked'), 'Undercover')
      await page.locator('input[name=variant]:checked').press('ArrowRight')
      assert.equal(await page.inputValue('input[name=variant]:checked'), 'Odd Question')
      if (width === 390) await shot('picker')
      await page.click('summary')
      assert.ok(await page.isHidden('select[name=system]'))
      await page.keyboard.press('Escape')
      await page.click('[data-mode="Double Deception"]')
      await page.click('.preview a')
      assert.equal(await page.inputValue('input[name=variant]:checked'), 'Double Deception')
      assert.equal(await page.inputValue('select[name=count]'), '6')
      await page.selectOption('[name=source]', 'Custom')
      await fits('Setup ' + width)
      if (width === 768) await shot('setup')
      const variants = await page
        .locator('[name=variant]')
        .evaluateAll((nodes) => nodes.map((el) => el.value))
      assert.equal(variants.length, 6)
      for (const variant of variants) {
        await page.getByRole('radio', { name: variant, exact: true }).check()
        await fits('Local ' + variant + ' ' + width)
      }
      await page.goto(url)
      // Project real deals for each seat. A different private prompt must be
      // the only difference between neutral cards, even down to SVG / classes.
      await page.evaluate(async () => {
        const { room, add, defaults } = await import('./game/room.js')
        const { apply, action, project } = await import('./game/engine.js')
        const { modes } = await import('./game/modes.js')
        const { game, role } = await import('./ui/screens.js')
        const { present } = await import('./ui/presentation.js')
        const main = document.querySelector('main')
        document.body.classList.remove('home')
        document.querySelector('footer span').textContent = 'Connected'
        window.paint = (variant, phase) => {
          const s = room('Maya', { ...defaults, variant, ...modes[variant].fixed })
          for (const name of ['Elliot', 'Ravi', 'June', 'Sofia', 'Theo']) add(s, name, name)
          const send = (id, type, value) => apply(s, id, action(s, type, value))
          for (const p of s.players) p.ready = true
          const draw = (v) => {
            main.innerHTML = game({
              view: v,
              host: v.id === 'host',
              status: 'Connected',
              code: 'ABCD2345WXYZ',
            })
            const timer = main.querySelector('.timer')
            if (timer) timer.textContent = '0:24'
            present(main, v)
          }
          if (phase === 'Lobby') {
            s.players[3].ready = false
            s.players[4].online = false
            return draw(project(s, 'host'))
          }
          apply(
            s,
            'host',
            action(s, 'start'),
            Date.now(),
            variant === 'Odd Question'
              ? { word: 'Which animal is your favourite?', other: 'Which animal would you avoid?' }
              : {
                  word: 'Lantern',
                  other: modes[variant].pool === 'bank' ? undefined : 'Candle',
                  hint: 'Glow',
                  category: 'Custom',
                  id: 'lantern',
                },
          )
          const spy = s.spies[0]
          if (phase === 'Role') {
            const cards = s.players.map((p) => project(s, p.id))
            const neutral = cards.filter((c) => c.role.startsWith('Your '))
            if (neutral.length) {
              const styles = neutral.map((c) => role({ ...c, word: 'same' }))
              if (
                new Set(styles).size !== 1 ||
                neutral.length !== cards.length - (variant === 'Double Deception' ? 1 : 0)
              )
                throw Error('Distinct neutral cards')
            }
            return draw(project(s, spy))
          }
          for (const id of [...s.wait]) send(id, 'confirm')
          const clues = [
            'Glow',
            'Bright',
            'Oil',
            'Camping',
            'Flame',
            'Handle',
            'Warm',
            'Glass',
            'Light',
            'Evening',
            'Carry',
            'Hike',
          ]
          for (let i = 0; s.phase === 'Clues'; i++) {
            if (phase === 'Clues' && i === 2) return draw(project(s, s.wait[0]))
            send(s.wait[0], 'clue', clues[i])
          }
          send('host', 'end')
          if (phase === 'Voting') return draw(project(s, 'host'))
          for (const id of [...s.wait])
            send(id, 'vote', id === spy ? s.order.find((x) => x !== spy) : spy)
          if (s.phase === 'Final guess') send(spy, 'guess', null)
          draw(project(s, 'host'))
        }
      })
      for (const variant of variants) {
        await page.evaluate((mode) => window.paint(mode, 'Role'), variant)
        await fits('Online ' + variant + ' ' + width)
        assert.equal(
          await page.evaluate(() => document.querySelector('.role').getAnimations().length),
          0,
        )
        if (width === 390 && variant === 'The Insider') await shot('insider')
      }
      for (const phase of ['Lobby', 'Clues', 'Voting', 'Results']) {
        await page.evaluate((step) => window.paint('Classic', step), phase)
        await fits(phase + ' ' + width)
        if (phase === 'Lobby') {
          assert.ok(await page.isDisabled('[data-do=start]'))
          assert.match(await page.innerText('.bottom'), /Sofia .offline./)
        }
        if (phase === 'Voting') {
          assert.ok(await page.isDisabled('#vote button'))
          await page.getByLabel('Elliot', { exact: true }).check()
          assert.ok(await page.isEnabled('#vote button'))
          assert.equal(await page.locator('#vote :checked').count(), 1)
        }
        if (phase === 'Results') assert.equal(await page.locator('.tally .row').count(), 6)
        if (width === (phase === 'Voting' ? 390 : phase === 'Results' ? 768 : 1366))
          await shot(phase.toLowerCase())
      }
    }
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const count = await page.evaluate(() => {
      window.paint('Classic', 'Results')
      const main = document.querySelector('main')
      const active = () =>
        main.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length
      const before = active()
      main.querySelector('[data-do="skip-motion"]').click()
      const after = active()
      document.body.classList.add('reduce')
      window.paint('Classic', 'Results')
      return [before, after, active()]
    })
    assert.ok(count[0] > 0)
    assert.deepEqual(count.slice(1), [0, 0])
    assert.deepEqual(errors, [])
    console.log(
      'Presentation verified at 320, 390, 768 and 1366 px, including neutral cards and motion controls',
    )
  } finally {
    await page.close()
  }
}
