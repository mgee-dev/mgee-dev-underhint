import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
const files = ['game', 'game/library', 'net', 'ui', 'tests', 'tools'].flatMap((dir) =>
  readdirSync(dir).map((f) => join(dir, f)),
)
const rows = files
  .filter((f) => /\.c?js$/.test(f))
  .sort()
  .map((f) => {
    const deps = [
      ...readFileSync(f, 'utf8').matchAll(/(?:from |require\()['"](\.[^'"]+)['"]/g),
    ].map((m) => join(dirname(f), m[1]))
    return '| [' + f + '](../' + f + ') | ' + deps.join(', ') + ' |'
  })
writeFileSync(
  'docs/map.md',
  ['# Static imports', '', '| Module | Imports |', '|---|---|', ...rows, ''].join('\n'),
)
